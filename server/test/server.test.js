// Проверка сервера без Telegram и Cloudflare: поддельные initData, подписанные ТЕСТОВЫМ токеном.  node --test
import test from "node:test";
import assert from "node:assert/strict";
import worker, { sendReminders, cleanName, LIMITS } from "../src/index.js";
import { signInitData } from "../src/auth.js";
import { makeD1 } from "./d1.js";

const TOKEN = "123456:TEST-TOKEN-not-real";
const NOON = Date.UTC(2026, 11, 5, 7, 0, 0) / 1000; // 12:00 при UTC+5

function setup() {
  const sent = [];
  const clock = { t: NOON };
  const env = {
    DB: makeD1(), BOT_TOKEN: TOKEN, WEBHOOK_SECRET: "hook", APP_LINK: "https://t.me/test_bot/play", GAME_URL: "https://example.test/",
    NOW: () => clock.t, status: 200,
    FETCH: async (url, o) => { sent.push({ url, ...JSON.parse(o.body) }); return { status: env.status }; },
  };
  return { env, sent, clock };
}
async function init(env, id, { chat, start, write = true, token = TOKEN, date = env.NOW(), name = "P" + id } = {}) {
  const f = { auth_date: String(date), user: JSON.stringify({ id, first_name: name, allows_write_to_pm: write }) };
  if (chat) f.chat_instance = chat;
  if (start) f.start_param = start;
  return new URLSearchParams({ ...f, hash: await signInitData(f, token) }).toString();
}
async function call(env, path, body, headers = {}) {
  const res = await worker.fetch(new Request("http://x" + path, { method: "POST", body: JSON.stringify(body), headers }), env);
  return { status: res.status, ...(await res.json()) };
}
const sync = async (env, id, o = {}, body = {}) => call(env, "/sync", { initData: await init(env, id, o), level: 1, tz: 300, ...body });

test("подпись: чужой токен, подмена и протухшие данные отклоняются", async () => {
  const { env } = setup();
  assert.equal((await sync(env, 1)).status, 200);
  assert.equal((await sync(env, 1, { token: "999:other" })).status, 401);
  const good = await init(env, 1);
  assert.equal((await call(env, "/sync", { initData: good.replace("P1", "P2") })).status, 401);
  assert.equal((await sync(env, 1, { date: env.NOW() - 90000 })).status, 401);
  assert.equal((await call(env, "/sync", { initData: "" })).status, 401);
});

test("два аккаунта в одном чате видят друг друга, чужой чат — нет", async () => {
  const { env } = setup();
  await sync(env, 1, { chat: "A", name: "Аня" }, { share: true, score: { stars: 5, day: 900000, combo: 12 } });
  await sync(env, 2, { chat: "A", name: "Борис" }, { share: true, score: { stars: 9, day: 500000, combo: 30 } });
  await sync(env, 3, { chat: "B" }, { share: true, score: { stars: 100 } });
  await sync(env, 4, { chat: "A" }); // не согласился участвовать
  const t = await call(env, "/top", { initData: await init(env, 1, { chat: "A" }), by: "stars" });
  assert.deepEqual(t.list.map((r) => [r.name, r.v, r.me]), [["Борис", 9, false], ["Аня", 5, true]]);
  assert.equal(t.me.rank, 2);
  const d = await call(env, "/top", { initData: await init(env, 2, { chat: "A" }), by: "day" });
  assert.deepEqual(d.list.map((r) => r.name), ["Аня", "Борис"]);
  // открыл не из чата — последний известный чат
  assert.equal((await call(env, "/top", { initData: await init(env, 1) })).list.length, 2);
  // id из тела не принимается, а кто не участвует — таблицу не видит
  assert.equal((await call(env, "/top", { initData: await init(env, 4, { chat: "A" }), tg_id: 1 })).joined, false);
  // отказ от участия убирает из таблицы
  await sync(env, 2, { chat: "A" }, { share: false });
  assert.equal((await call(env, "/top", { initData: await init(env, 1, { chat: "A" }) })).list.length, 1);
});

test("таблица: не больше 20 строк, рекорд не уменьшается, мусор обрезается", async () => {
  const { env } = setup();
  for (let i = 1; i <= 25; i++) await sync(env, i, { chat: "A" }, { share: true, score: { stars: i } });
  const t = await call(env, "/top", { initData: await init(env, 1, { chat: "A" }), by: "stars" });
  assert.equal(t.list.length, 20);
  assert.equal(t.total, 25);
  assert.equal(t.me.rank, 25);
  await sync(env, 25, { chat: "A" }, { share: true, score: { stars: 1, combo: 1e12, day: -5 } });
  const row = env.DB.raw.prepare("SELECT stars, best_combo, best_day FROM players WHERE tg_id = 25").get();
  assert.deepEqual({ ...row }, { stars: 25, best_combo: 500, best_day: 0 });
});

test("напоминание приходит не чаще раза в день и отключается", async () => {
  const { env, sent, clock } = setup();
  await sync(env, 1, {}, { branches: 2 });
  await sync(env, 2, { write: false }); // писать нельзя
  assert.equal(await sendReminders(env), 0, "только что играл");
  clock.t += 24 * 3600; // следующий день, снова полдень
  assert.equal(await sendReminders(env), 1);
  assert.equal(sent[0].chat_id, 1);
  assert.match(sent[0].text, /выручк|сеть/i);
  assert.match(sent[0].text, /\/stop/);
  clock.t += 3600;
  assert.equal(await sendReminders(env), 0, "второе в тот же день не шлём");
  clock.t += 23 * 3600;
  assert.equal(await sendReminders(env), 1, "на следующий день — снова");

  // выключил в настройках игры
  const off = await call(env, "/remind", { initData: await init(env, 1), on: false });
  assert.equal(off.remind.on, false);
  clock.t += 48 * 3600;
  assert.equal(await sendReminders(env), 0);
  // обычный заход не включает обратно
  assert.equal((await sync(env, 1)).remind.on, false);

  // включил, потом /stop боту
  await call(env, "/remind", { initData: await init(env, 1), on: true });
  const hook = { "x-telegram-bot-api-secret-token": "hook" };
  assert.equal((await call(env, "/telegram", { message: { chat: { type: "private" }, from: { id: 1 }, text: "/stop" } }, hook)).status, 200);
  assert.equal((await call(env, "/telegram", { message: {} })).status, 403, "без секрета вебхук закрыт");
  clock.t += 48 * 3600;
  assert.equal(await sendReminders(env), 0);

  // разрешил писать из игры (requestWriteAccess)
  const on = await call(env, "/remind", { initData: await init(env, 2, { write: false }), on: true, granted: true });
  assert.equal(on.remind.on, true);
});

test("напоминания: ночью молчим, 403 снимает разрешение, после 5 без ответа — тишина", async () => {
  const { env, sent, clock } = setup();
  await sync(env, 1);
  clock.t += 36 * 3600; // полночь по UTC+5
  assert.equal(await sendReminders(env), 0);
  clock.t += 12 * 3600;
  for (let i = 0; i < 8; i++) { await sendReminders(env); clock.t += 24 * 3600; }
  assert.equal(sent.length, LIMITS.maxUnanswered);
  await sync(env, 2);
  env.status = 403;
  clock.t += 24 * 3600;
  assert.equal(await sendReminders(env), 0);
  assert.equal(env.DB.raw.prepare("SELECT can_write FROM players WHERE tg_id = 2").get().can_write, 0);
});

test("приглашение: награда обоим после 3-го уровня и только один раз", async () => {
  const { env, clock } = setup();
  const a = await sync(env, 1, { name: "Аня" });
  assert.equal(a.link, "https://t.me/test_bot/play?startapp=ref_1");
  await sync(env, 2, { start: "ref_1" });
  assert.equal((await sync(env, 2, {}, { level: 3 })).rewards.length, 0, "слишком быстро после перехода");
  clock.t += LIMITS.refMinAge;
  const b = await sync(env, 2, {}, { level: 3 });
  assert.deepEqual(b.rewards, [{ id: 2, role: "invitee", name: "Аня" }]);
  const a2 = await sync(env, 1);
  assert.deepEqual(a2.rewards, [{ id: 2, role: "inviter", name: "P2" }]);
  assert.deepEqual(a2.invited, { total: 1, done: 1 });
  // посторонний не может «забрать» чужую награду
  await call(env, "/ack", { initData: await init(env, 3), ids: [2] });
  assert.equal((await sync(env, 1)).rewards.length, 1);
  await call(env, "/ack", { initData: await init(env, 1), ids: [2] });
  await call(env, "/ack", { initData: await init(env, 2), ids: [2] });
  assert.equal((await sync(env, 1)).rewards.length, 0);
  assert.equal((await sync(env, 2, { start: "ref_1" }, { level: 9 })).rewards.length, 0);
});

test("накрутка: сам себя, старый игрок, второй пригласивший, несуществующий, лимит в день", async () => {
  const { env, clock } = setup();
  const refs = () => env.DB.raw.prepare("SELECT COUNT(*) AS n FROM referrals").get().n;
  await sync(env, 1); await sync(env, 2);
  await sync(env, 3, { start: "ref_3" });
  await sync(env, 2, { start: "ref_1" });                  // уже играл
  await sync(env, 4, { start: "ref_1" }, { level: 12 });   // прогресс больше новичка
  await sync(env, 5, { start: "ref_777" });                // такого нет
  assert.equal(refs(), 0);
  await sync(env, 6, { start: "ref_1" });
  await sync(env, 6, { start: "ref_2" });
  assert.equal(refs(), 1);
  for (let id = 10; id < 20; id++) await sync(env, id, { start: "ref_1" });
  assert.equal(refs(), LIMITS.refPerDay);
  clock.t += 25 * 3600;
  await sync(env, 30, { start: "ref_1" });
  assert.equal(refs(), LIMITS.refPerDay + 1);
});

test("/start боту не лишает нового игрока приглашения", async () => {
  const { env } = setup();
  await sync(env, 1);
  await call(env, "/telegram", { message: { chat: { type: "private" }, from: { id: 2 }, text: "/start" } }, { "x-telegram-bot-api-secret-token": "hook" });
  await sync(env, 2, { start: "ref_1" });
  assert.equal(env.DB.raw.prepare("SELECT inviter FROM referrals WHERE invitee = 2").get().inviter, 1);
});

test("общий рейтинг: игроки из разных чатов и без чата, место, скрытые и отказавшиеся", async () => {
  const { env } = setup();
  const score = (prestige) => ({ share: true, score: { prestige } });
  await sync(env, 1, { chat: "A", name: "Аня" }, score(500));
  await sync(env, 2, { chat: "B", name: "Борис" }, score(900));
  await sync(env, 3, { name: "Вика" }, score(700));          // чата нет
  await sync(env, 4, { name: "Гена" });                       // не участвует
  await sync(env, 5, { name: "Даша" }, score(0));             // ещё без рекорда
  const top = async (id, by = "prestige") => call(env, "/top", { initData: await init(env, id), by, scope: "all" });
  const t = await top(1);
  assert.deepEqual(t.list.map((r) => [r.name, r.v, r.me]), [["Борис", 900, false], ["Вика", 700, false], ["Аня", 500, true]]);
  assert.deepEqual([t.me.rank, t.total], [3, 3]);
  assert.equal(t.list.some((r) => "tg_id" in r || "id" in r), false, "id игроков наружу не отдаём");
  assert.equal((await top(5)).me.rank, 0);
  assert.equal((await top(4)).joined, false);
  // чат по-прежнему показывает только своих
  assert.equal((await call(env, "/top", { initData: await init(env, 1, { chat: "A" }), by: "prestige", scope: "chat" })).list.length, 1);
  // начал игру заново — рекорд остался
  await sync(env, 2, {}, score(10));
  assert.equal((await top(2)).me.v, 900);
  // владелец скрыл накрутчика
  env.DB.raw.exec("UPDATE players SET hidden = 1 WHERE tg_id = 2");
  assert.deepEqual((await top(1)).list.map((r) => r.name), ["Вика", "Аня"]);
  assert.equal((await top(2)).me.rank, 0);
  // отказ стирает рекорд
  await sync(env, 3, {}, { share: false });
  assert.equal((await top(1)).list.length, 1);
  assert.equal(env.DB.raw.prepare("SELECT prestige FROM players WHERE tg_id = 3").get().prestige, 0);
});

test("имя в общем рейтинге: без ссылок, невидимых символов и простыней", () => {
  assert.equal(cleanName("Аня"), "Аня");
  assert.equal(cleanName("Казино https://x.io/a @spam"), "Казино");
  assert.equal(cleanName("t.me/spam"), "Игрок");
  assert.equal(cleanName("\u202Eabc\n"), "abc");
  assert.equal([...cleanName("☕".repeat(50))].length, 24);
});
