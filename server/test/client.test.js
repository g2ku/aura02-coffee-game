// Настоящий клиент игры (data.js + js/*.js в Node, как у бота) против настоящего обработчика сервера: два аккаунта в одном чате.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import worker, { sendReminders } from "../src/index.js";
import { signInitData } from "../src/auth.js";
import { makeD1 } from "./d1.js";

const { makeGame } = createRequire(import.meta.url)("../../tools/bot-lib.js");
const TOKEN = "123456:TEST-TOKEN-not-real";

test("клиент и сервер: таблица, приглашение с наградой, напоминание и его отключение", async () => {
  let now = Date.UTC(2026, 11, 5, 7) / 1000;
  const sent = [];
  const env = { DB: makeD1(), BOT_TOKEN: TOKEN, APP_LINK: "https://t.me/test_bot/play", GAME_URL: "https://example.test/", NOW: () => now,
    FETCH: async (_u, o) => { sent.push(JSON.parse(o.body)); return { status: 200 }; } };

  // initData живёт сутки, поэтому после «прыжка» во времени игрок «открывает игру заново»
  async function reopen(g, id, name, start) {
    const f = { auth_date: String(now), chat_instance: "A", user: JSON.stringify({ id, first_name: name, allows_write_to_pm: true }), ...(start ? { start_param: start } : {}) };
    const init = new URLSearchParams({ ...f, hash: await signInitData(f, TOKEN) }).toString();
    g.ctx.location = { hostname: "localhost", search: `?test&server=http://localhost:8787&init=${encodeURIComponent(init)}` };
  }
  async function player(id, name, start) {
    const g = makeGame(id, "normal");
    Object.assign(g.ctx, { URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: (url, o) => worker.fetch(new Request(url, o), env) });
    await reopen(g, id, name, start);
    g.run(`state.screen = "hub"; state.xpVer = 1; state.level = 1; migrateSoc();`);
    return g;
  }
  const a = await player(1, "Аня");
  a.run(`state.soc.share = true; state.fr.total = 7;`);
  await a.run("socSync()");
  assert.equal(a.run("Soc.online"), true);
  assert.equal(a.run("socInviteLink()"), "https://t.me/test_bot/play?startapp=ref_1");

  const b = await player(2, "Борис", "ref_1");
  b.run(`state.soc.share = true; state.fr.total = 3;`);
  await b.run("socSync()");
  for (const g of [a, b]) {
    for (const scope of ["all", "chat"]) {
      await g.run(`state.screen = "friends"; socLoadTop("stars", "${scope}")`);
      const html = g.run("socScreens.friends()");
      assert.match(html, /Аня/);
      assert.match(html, /Борис/);
      assert.doesNotMatch(html, /undefined|NaN/);
    }
  }
  // карточка на главной: место среди всех игроков или приглашение участвовать
  for (const g of [a, b]) {
    await g.run(`state.screen = "hub"; socLoadMini()`);
    const html = g.run("socHubStrip()");
    assert.match(html, /open-friends/);
    assert.doesNotMatch(html, /undefined|NaN|Участвовать/);
    assert.equal(g.run("Soc.mini.joined"), true);
  }
  assert.match(a.run(`state.soc.share = null; const strip0 = socHubStrip(); state.soc.share = true; strip0`), /Участвовать/);

  now += 600;
  b.run(`state.screen = "hub"; state.level = 3;`);
  await b.run("socSync()");
  await a.run(`state.screen = "hub"; socSync()`);
  for (const g of [a, b]) {
    const before = g.run("state.cash"), beans = g.run("state.beans");
    g.run("socClaim()");
    assert.equal(g.run("state.cash") - before, 50000);
    assert.equal(g.run("state.beans") - beans, 40);
    await new Promise((r) => setImmediate(r));
    await g.run("socSync()");
    g.run("socClaim()");
    assert.equal(g.run("state.cash") - before, 50000, "награда один раз");
  }

  assert.match(a.run("socSettingsRow()"), /switch on/);
  now += 24 * 3600;
  assert.equal(await sendReminders(env), 2);
  await reopen(a, 1, "Аня");
  a.run(`state.screen = "settings"`);
  await a.run("socSetRemind(false)");
  assert.doesNotMatch(a.run("socSettingsRow()").split("</div>")[0], /switch on/);
  now += 24 * 3600;
  sent.length = 0;
  await sendReminders(env);
  assert.deepEqual(sent.map((m) => m.chat_id), [2]);
});

test("без адреса сервера клиент ничего не отправляет и кнопок не показывает", async () => {
  const g = makeGame(1, "normal");
  let calls = 0;
  g.ctx.fetch = () => { calls++; };
  g.run("migrateSoc()");
  await g.run("socSync()");
  assert.equal(calls, 0);
  assert.equal(g.run("socButton() + socSettingsRow()"), "");
});

test("престиж из игры попадает в общий рейтинг, а тестовое сохранение — нет", async () => {
  const g = makeGame(1, "normal");
  g.run(`migrateSoc(); state.history = [{ day: 1, served: 1000, profit: 0, rating: 4 }]; state.ratings = [4.2];`);
  assert.equal(g.run("socScore().prestige"), g.run("cityScore()"));
  assert.ok(g.run("socScore().prestige") >= 140);
  g.ctx.location = { hostname: "g2ku.github.io", search: "?test" };
  g.run(`SOCIAL.server = "https://real.example"`);
  assert.equal(g.run("TEST_MODE ? socUrl() : ''"), "");
});
