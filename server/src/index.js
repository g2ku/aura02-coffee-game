// ============================================================
//  Aura02 Coffee — сервер (Cloudflare Workers + D1): общий рейтинг, рекорды друзей, напоминания, приглашения.
//  Игрок определяется только по подписанному initData: id из тела запроса не принимается.
// ============================================================
import { verifyInitData, safeEqual } from "./auth.js";
import { REMINDERS, STOP_HINT, BOT_TEXT } from "./texts.js";

export const LIMITS = {
  refLevel: 3,           // уровень друга, после которого награда
  refNewMaxLevel: 2,     // приглашённым считается только тот, кто ещё не играл
  refPerDay: 5,          // новых приглашённых на одного пригласившего за сутки
  refTotal: 30,          // и всего
  refMinAge: 180,        // сек: раньше чем через 3 минуты после перехода награда не выдаётся
  idle: 20 * 3600,       // напоминаем, если не заходил 20 часов
  every: 24 * 3600,      // и не чаще раза в сутки
  maxUnanswered: 5,      // после 5 напоминаний без захода молчим
  hourFrom: 10, hourTo: 21, // местное время для сообщений
  batch: 40,             // за один запуск (лимит подзапросов бесплатного тарифа — 50)
};

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...CORS } });
const int = (v, max, def = 0) => (Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.floor(+v))) : def);
const nowSec = (env) => (env.NOW ? env.NOW() : Math.floor(Date.now() / 1000)); // env.NOW — только в тестах
const q = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
const player = (env, id) => q(env, "SELECT * FROM players WHERE tg_id = ?", id).first();
const remindState = (p) => ({ on: !!p.can_write && p.remind !== 0, canWrite: !!p.can_write });

// Имя видят все игроки: убираем управляющие символы, ссылки и @адреса
export function cleanName(raw) {
  const s = String(raw || "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/(https?:\/\/|www\.|t\.me\/)\S*|@\w+|\S+\.(com|ru|kz|org|net|me|io|shop|xyz)\b\S*/giu, " ").replace(/\s+/g, " ").trim();
  return [...s].slice(0, 24).join("") || "Игрок";
}

// ---------- /sync: вход в игру, прогресс, рекорды, приглашения ----------
async function sync(env, auth, body) {
  const now = nowSec(env), id = auth.user.id;
  const name = cleanName(auth.user.first_name);
  const level = int(body.level, 30, 1), branches = int(body.branches, 8);
  const tz = Number.isFinite(+body.tz) ? Math.max(-720, Math.min(840, Math.round(+body.tz))) : 300;
  await q(env, "INSERT OR IGNORE INTO players (tg_id) VALUES (?)", id).run();
  const before = await player(env, id);
  const canWrite = auth.user.allows_write_to_pm ? 1 : before.can_write;
  await q(env, "UPDATE players SET name = ?, first_sync = COALESCE(first_sync, ?), last_seen = ?, level = MAX(level, ?), branches = ?, tz = ?, can_write = ?, unanswered = 0 WHERE tg_id = ?",
    name, now, now, level, branches, tz, canWrite, id).run();

  // Приглашение засчитывается только при самом первом заходе нового игрока
  const m = /^ref_(\d{1,15})$/.exec(auth.startParam);
  if (m && before.first_sync == null && level <= LIMITS.refNewMaxLevel) await addReferral(env, +m[1], id, now);

  // Друг дошёл до нужного уровня — открываем награду обоим
  if (level >= LIMITS.refLevel) {
    await q(env, "UPDATE referrals SET done_at = ? WHERE invitee = ? AND done_at IS NULL AND created_at <= ?", now, id, now - LIMITS.refMinAge).run();
  }

  // Рекорды: только с согласия игрока; отказ убирает его из всех таблиц
  if (body.share === false) {
    await q(env, "UPDATE players SET share = 0, prestige = 0, stars = 0, best_day = 0, best_combo = 0 WHERE tg_id = ?", id).run();
    await q(env, "DELETE FROM members WHERE tg_id = ?", id).run();
  } else if (body.share === true) {
    const s = body.score || {};
    await q(env, "UPDATE players SET share = 1, prestige = MAX(prestige, ?), stars = MAX(stars, ?), best_day = MAX(best_day, ?), best_combo = MAX(best_combo, ?) WHERE tg_id = ?",
      int(s.prestige, 1_000_000), int(s.stars, 100000), int(s.day, 2_000_000_000), int(s.combo, 500), id).run();
    if (auth.chat) {
      await q(env, "INSERT INTO members (chat, tg_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (chat, tg_id) DO UPDATE SET seen_at = excluded.seen_at", auth.chat, id, now).run();
    }
  }

  const p = await player(env, id);
  const rewards = (await q(env,
    `SELECT r.invitee, r.inviter, p.name FROM referrals r LEFT JOIN players p ON p.tg_id = CASE WHEN r.invitee = ?1 THEN r.inviter ELSE r.invitee END
     WHERE r.done_at IS NOT NULL AND ((r.invitee = ?1 AND r.got_invitee = 0) OR (r.inviter = ?1 AND r.got_inviter = 0)) LIMIT 10`, id).all()).results
    .map((r) => ({ id: r.invitee, role: r.invitee === id ? "invitee" : "inviter", name: r.name || "" }));
  const inv = await q(env, "SELECT COUNT(*) AS total, COUNT(done_at) AS done FROM referrals WHERE inviter = ?", id).first();
  const link = env.APP_LINK ? `${env.APP_LINK}?startapp=ref_${id}` : "";
  return json({ ok: true, remind: remindState(p), share: !!p.share, rewards, invited: { total: inv.total, done: inv.done }, link });
}

async function addReferral(env, inviter, invitee, now) {
  if (inviter === invitee) return;
  // Одним запросом: пригласивший существует и играл, лимиты не превышены, этот аккаунт ещё никем не приглашён
  await q(env,
    `INSERT OR IGNORE INTO referrals (invitee, inviter, created_at)
     SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM players WHERE tg_id = ?2 AND first_sync IS NOT NULL)
       AND (SELECT COUNT(*) FROM referrals WHERE inviter = ?2 AND created_at > ?3 - 86400) < ?4
       AND (SELECT COUNT(*) FROM referrals WHERE inviter = ?2) < ?5`,
    invitee, inviter, now, LIMITS.refPerDay, LIMITS.refTotal).run();
}

// Игра подтверждает, что награду начислила
async function ack(env, auth, body) {
  const id = auth.user.id;
  for (const x of (Array.isArray(body.ids) ? body.ids : []).slice(0, 10)) {
    await q(env, "UPDATE referrals SET got_invitee = 1 WHERE invitee = ? AND invitee = ? AND done_at IS NOT NULL", int(x, 1e15), id).run();
    await q(env, "UPDATE referrals SET got_inviter = 1 WHERE invitee = ? AND inviter = ? AND done_at IS NOT NULL", int(x, 1e15), id).run();
  }
  return json({ ok: true });
}

// ---------- /remind: переключатель в настройках игры ----------
async function remind(env, auth, body) {
  const id = auth.user.id;
  if (!(await player(env, id))) return json({ error: "sync_first" }, 409);
  const on = body.on === true;
  // granted — игрок только что разрешил боту писать (requestWriteAccess); если это не так, отправка вернёт 403 и флаг снимется
  const granted = on && (body.granted === true || auth.user.allows_write_to_pm) ? 1 : 0;
  await q(env, "UPDATE players SET remind = ?, can_write = MAX(can_write, ?), unanswered = 0 WHERE tg_id = ?", on ? 1 : 0, granted, id).run();
  return json({ ok: true, remind: remindState(await player(env, id)) });
}

// ---------- /top: топ-20 всех игроков (scope: "all") или чата ----------
const COLUMNS = { prestige: "prestige", stars: "stars", day: "best_day", combo: "best_combo" };
async function top(env, auth, body) {
  const id = auth.user.id, col = COLUMNS[body.by] || COLUMNS.stars;
  const me = await player(env, id);
  if (!me?.share) return json({ ok: true, joined: false, list: [] });
  if (body.scope === "all") return topList(env, me, col, "FROM players p WHERE p.share = 1 AND p.hidden = 0", []);
  // Игру открыли не из чата — показываем последний чат, где игрока видели
  const chat = auth.chat || (await q(env, "SELECT chat FROM members WHERE tg_id = ? ORDER BY seen_at DESC LIMIT 1", id).first())?.chat;
  if (!chat) return json({ ok: true, joined: true, chat: false, list: [] });
  return topList(env, me, col, "FROM members m JOIN players p ON p.tg_id = m.tg_id WHERE m.chat = ? AND p.share = 1 AND p.hidden = 0", [chat]);
}
// from — готовый кусок SQL из кода выше (не из запроса), args — его параметры
async function topList(env, me, col, from, args) {
  const id = me.tg_id;
  const rows = (await q(env, `SELECT p.tg_id, p.name, p.level, p.${col} AS v ${from} AND p.${col} > 0 ORDER BY p.${col} DESC, p.tg_id LIMIT 20`, ...args).all()).results;
  const rank = await q(env, `SELECT COUNT(*) + 1 AS n ${from} AND (p.${col} > ? OR (p.${col} = ? AND p.tg_id < ?))`, ...args, me[col], me[col], id).first();
  const total = await q(env, `SELECT COUNT(*) AS n ${from} AND p.${col} > 0`, ...args).first();
  return json({
    ok: true, joined: true, chat: true, total: total.n,
    list: rows.map((r) => ({ name: r.name, level: r.level, v: r.v, me: r.tg_id === id })),
    me: { rank: me[col] > 0 && !me.hidden ? rank.n : 0, v: me[col] }, // 0 — рекорда ещё нет
  });
}

// ---------- Бот ----------
async function tgApi(env, method, payload) {
  const send = env.FETCH || fetch; // env.FETCH — только в тестах
  const res = await send(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  return res.status;
}
const playButton = (env) => ({ inline_keyboard: [[{ text: BOT_TEXT.button, web_app: { url: env.GAME_URL } }]] });

async function webhook(env, request) {
  const secret = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!env.WEBHOOK_SECRET || !safeEqual(secret, env.WEBHOOK_SECRET)) return json({ error: "forbidden" }, 403);
  const msg = (await request.json().catch(() => ({}))).message;
  if (msg?.chat?.type !== "private" || !msg.from?.id) return json({ ok: true });
  const cmd = String(msg.text || "").split(/[\s@]/)[0];
  if (cmd !== "/start" && cmd !== "/stop") return json({ ok: true });
  const id = msg.from.id;
  await q(env, "INSERT OR IGNORE INTO players (tg_id) VALUES (?)", id).run();
  if (cmd === "/start") await q(env, "UPDATE players SET can_write = 1, remind = NULL, unanswered = 0 WHERE tg_id = ?", id).run();
  else await q(env, "UPDATE players SET remind = 0 WHERE tg_id = ?", id).run();
  await tgApi(env, "sendMessage", cmd === "/start"
    ? { chat_id: id, text: BOT_TEXT.start, reply_markup: playButton(env) }
    : { chat_id: id, text: BOT_TEXT.stop });
  return json({ ok: true });
}

// ---------- Cron: напоминания ----------
export async function sendReminders(env) {
  const now = nowSec(env);
  // Сначала помечаем, потом отправляем: повторный запуск не пришлёт второе сообщение
  const due = (await q(env,
    `UPDATE players SET last_reminded = ?1, unanswered = unanswered + 1 WHERE tg_id IN (
       SELECT tg_id FROM players
       WHERE can_write = 1 AND COALESCE(remind, 1) = 1 AND first_sync IS NOT NULL
         AND last_seen <= ?1 - ?2 AND last_reminded <= ?1 - ?3 AND unanswered < ?4
         AND ((?1 / 60 + tz + 1440) % 1440) >= ?5 AND ((?1 / 60 + tz + 1440) % 1440) < ?6
       ORDER BY last_reminded LIMIT ?7)
     RETURNING tg_id, branches, unanswered`,
    now, LIMITS.idle, LIMITS.every, LIMITS.maxUnanswered, LIMITS.hourFrom * 60, LIMITS.hourTo * 60, LIMITS.batch).all()).results;
  let sent = 0;
  for (const p of due) {
    const list = p.branches > 0 ? REMINDERS.branches : REMINDERS.guest;
    try {
      const status = await tgApi(env, "sendMessage", { chat_id: p.tg_id, text: list[(p.unanswered - 1) % list.length] + STOP_HINT, reply_markup: playButton(env) });
      if (status === 200) sent++;
      else if (status === 403) await q(env, "UPDATE players SET can_write = 0 WHERE tg_id = ?", p.tg_id).run(); // заблокировал бота или не разрешал писать
    } catch (_) {}
  }
  return sent;
}

const ROUTES = { "/sync": sync, "/ack": ack, "/remind": remind, "/top": top };

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    try {
      if (request.method === "GET" && pathname === "/") return json({ ok: true });
      if (request.method !== "POST") return json({ error: "not_found" }, 404);
      if (pathname === "/telegram") return await webhook(env, request);
      const route = ROUTES[pathname];
      if (!route) return json({ error: "not_found" }, 404);
      const text = await request.text();
      if (text.length > 10000) return json({ error: "too_big" }, 413);
      let body;
      try { body = JSON.parse(text); } catch (_) { return json({ error: "bad_json" }, 400); }
      const auth = await verifyInitData(body?.initData, env.BOT_TOKEN, nowSec(env));
      if (!auth) return json({ error: "bad_init_data" }, 401);
      return await route(env, auth, body);
    } catch (e) {
      console.error(e);
      return json({ error: "server" }, 500);
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(sendReminders(env));
  },
};
