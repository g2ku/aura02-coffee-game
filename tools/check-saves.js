#!/usr/bin/env node
// ============================================================
//  Автопроверка музея сохранений: каждое tools/saves/*.json грузится ТЕКУЩИМ кодом игры так же, как при запуске
//  (state = {...freshState(), ...сохранение}; миграции; netCheck; checkDaily; questSync), рисуются экраны главного меню,
//  затем проходит несколько дней ботом. Ошибка = исключение, NaN в деньгах, банкротство без спасения, «бесконечный минус».
//  Запуск:  node tools/check-saves.js [--days 30] [--long 120]
//  --long — сколько дней играть сохранениям с филиалами (проверка, что аренда центра/ТРЦ ×2,3 не уводит в вечный минус).
// ============================================================
const fs = require("fs");
const path = require("path");
const { makeGame, BOT } = require("./bot-lib");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
const DAYS = +opt("days", 30), LONG = +opt("long", 120);
const dir = path.join(__dirname, "saves");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
let bad = 0;

// id гостей уникальны (все гости — обычные, городские, событийные, сезонные — лежат в REGULARS), а ссылки на них ведут к своему гостю
{
  const { run } = makeGame(1, "normal");
  const issues = run(`[
    ...REGULARS.map((r) => r.id).filter((id, i, a) => a.indexOf(id) !== i).map((id) => "повтор id гостя " + id),
    ...Object.entries(PASS_THEMES).filter(([k, t]) => regById(t.guest)?.ev !== "pass_" + k).map(([k, t]) => "сезон " + k + ": чужой гость " + t.guest),
    ...EVENTS_SEASONAL.filter((e) => e.guest && regById(e.guest)?.ev !== e.id).map((e) => "событие " + e.id + ": чужой гость " + e.guest),
  ]`);
  // перенос прогресса со старого общего id
  const move = (extra) => run(`state = { ...freshState(), dayNum: 40, regs: { gulnara: { fr: 2, m: 0, n: 2, last: 30 } }, ${extra} }; migrateRegIds(); JSON.stringify([state.regs.gulnara?.fr ?? null, state.regs.gulnara_winter?.fr ?? null])`);
  const shym = `fr: { ...freshState().fr, sold: { shymkent: 1 } }`;
  for (const [name, got, want] of [
    ["в Шымкенте не играл", move(""), "[null,2]"],
    ["играл в Шымкенте", move(shym), "[2,null]"],
    ["играл в Шымкенте, зимние ступени пройдены", move(shym + ", cosm: { sf_winter: true }"), "[2,0]"],
    ["уже перенесено", move("regIdVer: 1"), "[2,null]"],
  ]) if (got !== want) issues.push(`перенос гостя, ${name}: ${got} вместо ${want}`);
  if (issues.length) bad++;
  console.log(`${issues.length ? "✗" : "✓"} id гостей и перенос прогресса`);
  issues.forEach((p) => console.log(`    ${p}`));
}

// VIP-заказ: рецепты собираются, ошибка и опоздание не приносят полных чаевых
{
  const { run } = makeGame(1, "normal");
  const issues = JSON.parse(run(`(() => {
    const bad = [];
    for (const o of CRAFT_ORDERS) {
      for (const [g] of CRAFT_GROUPS) if (!craftPart(g, o.want[g])) bad.push(o.id + ": нет ингредиента " + g + "=" + o.want[g]);
      const play = (pick, left, late) => {
        state = { ...freshState(), screen: "day", dayNum: 5, cash: 0, dayShown: 5 };
        state.day = { dayNum: 5, rating: 4, hours: [{ events: [] }], craft: { id: o.id, hour: 0, started: true, left, pick, done: false, result: null } };
        craftCardHtml(state.day); const ok = submitCraftOrder(late); craftCardHtml(state.day);
        return { ok, cash: state.cash, rating: state.day.rating, r: state.day.craft.result };
      };
      const slow = play(o.want, 1), fast = play(o.want, craftTime()), wrong = CRAFT_PARTS.size.find((x) => x.id !== o.want.size).id;
      const near = play({ ...o.want, size: wrong }, 5), late = play({ ...o.want }, 0, true), part = play({ size: "s" }, 5);
      if (!craftIsPerfect(slow.r) || slow.cash !== CRAFT_CFG.tip.perfect || !(fast.cash > slow.cash)) bad.push(o.id + ": чаевые за идеальный заказ");
      if (near.cash !== CRAFT_CFG.tip.near || craftIsPerfect(near.r)) bad.push(o.id + ": одна ошибка");
      if (late.cash !== 0 || !(late.rating < 4) || craftIsPerfect(late.r)) bad.push(o.id + ": опоздание");
      if (part.ok) bad.push(o.id + ": подан недособранный заказ");
    }
    return JSON.stringify(bad);
  })()`));
  if (issues.length) bad++;
  console.log(`${issues.length ? "✗" : "✓"} VIP-заказы`);
  issues.forEach((p) => console.log(`    ${p}`));
}

// смена поставщика: дешёвый остаток нельзя бесплатно превратить в дорогой сорт
{
  const { run } = makeGame(1, "normal");
  const issues = JSON.parse(run(`(() => {
    const bad = [], near = (a, b) => Math.abs(a - b) <= 2;
    for (const [kind, cheap, dear] of [["beans", "market", "specialty"], ["milk", "regular", "farm_alt"]]) {
      const q = 10;
      state = { ...freshState(), screen: "hub", dayNum: 5, cash: 5_000_000, choices: { ...RECOMMENDED.choices, [kind]: cheap } };
      const gap = (supUnitCost(kind, dear) - supUnitCost(kind, cheap)) * buyCostMul() * offerMulFor(kind) * q;
      ensureStockShape()[kind] = [{ q, exp: 9, cost: supUnitCost(kind, cheap) }]; // партия из старого сохранения, без sup
      const step = (id) => { const c = state.cash; const r = switchSupplier(kind, id); return r ? c - state.cash : null; };
      const up = step(dear);
      if (!(gap > 0) || !near(up, gap)) bad.push(kind + ": доплата " + up + " вместо " + gap);
      if (!near(step(cheap), 0)) bad.push(kind + ": переход на дешёвый сорт должен быть бесплатным и без возврата");
      if (!near(step(dear), 0)) bad.push(kind + ": за уже оплаченный сорт взяли второй раз");
      step(cheap);
      const size = COSTS.stock[kind + "Steps"][1];
      buyStock(kind, size);
      if (!near(step(dear), gap / q * size)) bad.push(kind + ": докупленный дешёвый остаток не доплачен");
      step(cheap); buyStock(kind, size); state.cash = 1;
      if (step(dear) !== null || state.choices[kind] !== cheap) bad.push(kind + ": сменил сорт без денег на доплату");
    }
    return JSON.stringify(bad);
  })()`));
  if (issues.length) bad++;
  console.log(`${issues.length ? "✗" : "✓"} доплата при смене поставщика`);
  issues.forEach((p) => console.log(`    ${p}`));
}

for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  const raw = JSON.parse(text);
  const problems = [], notes = [];
  const errors = [];
  const { run, ctx } = makeGame(3, "normal");
  const origErr = ctx.console.error;
  ctx.console = { ...console, error: (...a) => errors.push(a.join(" ")), warn: () => {} };
  try {
    // как при запуске игры: core.js делает state = {...freshState(), ...load()}, потом boot()
    run(`localStorage.setItem(SAVE_KEY, ${JSON.stringify(text)}); state = { ...freshState(), ...load() };
         migrateEcon(); migrateOps(); migrateReal(); migrateReal24(); migrateStage25(); migrateXp(); migrateNet(); migrateQuests(); migrateFr(); migrateLate(); migrateSoc(); migratePass(); if (typeof migrateContent === "function") migrateContent(); migrateStyle(); logMigrate(); netCheck(); checkDaily(); questSync();`, "boot");
    // экраны, доступные с главного меню: шаблоны не должны падать
    const keys = run("Object.keys(screens)");
    const skip = new Set(["intro", "story", "name", "choose", "setup", "summary", "day", "results", "report", "taxpaid", "event", "rescue", "bankrupt", "victory", "loan", "loans"]);
    let shown = 0;
    for (const k of keys) {
      if (skip.has(k)) continue;
      try { run(`state.screen = ${JSON.stringify(k)}; (screens[${JSON.stringify(k)}]()).length`, "screen"); shown++; }
      catch (e) { problems.push(`экран «${k}»: ${e.message}`); }
    }
    // этап 19а: вкладки, «Ещё», отчёт прошлого месяца — шаблоны не падают и без NaN
    if (run("typeof navScreens") === "object") {
      const nav = run(`state.screen = "more"; navScreens.more() + tabBar() + moneyNav("finance") + (state.reports.length ? (state.mrSel = state.reports[state.reports.length - 1].month, screens.mreport()) : "")`, "nav");
      if (/NaN|undefined|\[object/.test(nav)) problems.push("в экранах этапа 19а (вкладки, «Ещё», отчёт месяца) NaN/undefined");
    } else problems.push("нет js/nav.js");
    run(`state.screen = "hub"`, "hub");
    notes.push(`экранов ${shown}`);
    // этап 14: свой напиток и достижения
    if (run("typeof contentScreens") === "object") {
      const html = run("contentScreens.mydrink() + contentScreens.ach() + contentButtons()", "content");
      if (/NaN|undefined|\[object/.test(html)) problems.push("в экранах этапа 14 NaN/undefined");
      if (run("(state.myDrinks || []).some((d) => !MENU_ITEMS.some((i) => i.id === d.id) || !state.menu[d.id])")) problems.push("свой напиток пропал из меню");
      notes.push(`напитков ${run("state.myDrinks.length")}, достижений ${run("Object.keys(state.ach).length")}`);
    } else problems.push("нет js/content.js");
    // сезон (этап 13): старое сохранение получает его при первом questSync, экран и рамка рисуются без NaN
    const season = run(`isUnlocked("feature", "quests") ? passScreens.pass() + passMini() + passFramePick() : ""`, "season");
    if (/NaN|undefined|\[object/.test(season)) problems.push("в экране сезона NaN/undefined");
    if (run(`isUnlocked("feature", "quests") && !state.pass`)) problems.push("нет state.pass");
    if (season) notes.push(`сезон ${run("state.pass.step")}/30`);
    // этап 15: цены в новых ценах, старая касса не ушла в минус, отчёты по статьям сходятся
    const econ = run(`({ v: state.econVer, capp: state.menu.cappuccino.price, cash: state.cash, card: cupCard(MENU_ITEMS.find((x) => x.id === "cappuccino"), state.menu.cappuccino.price), reps: state.reports.map((r) => statementPanels(r)).join("") })`);
    if (econ.v !== 1) problems.push("цены не переведены (econVer)");
    if (raw.cash >= 0 && econ.cash < raw.cash) problems.push("после миграции денег стало меньше");
    if (/NaN|undefined|\[object/.test(econ.card + econ.reps)) problems.push("в разборе чашки или отчётах NaN/undefined");
    if (!raw.econVer) notes.push(`капучино ${raw.menu?.cappuccino?.price ?? "—"}→${econ.capp}, касса ${(raw.cash / 1e6).toFixed(1)}→${(econ.cash / 1e6).toFixed(1)}М`);
    const branches = run("(state.branches || []).length");
    const days = branches ? LONG : DAYS;
    const bot = run(BOT, "bot");
    bot.smart = true; bot.acc = 0.55;
    const startCash = run("state.cash"), startDay = run("state.dayNum");
    let minCash = startCash, resc = 0;
    for (let i = 0; i < days; i++) {
      const alive = bot.playDay();
      const cash = run("state.cash");
      if (!Number.isFinite(cash)) { problems.push(`день ${startDay + i + 1}: деньги не число`); break; }
      minCash = Math.min(minCash, cash);
      if (!alive) { if (f.includes("weak")) { notes.push(`банкротство на дне ${run("state.dayNum")}`); try { run("screens.bankrupt().length", "bankrupt-screen"); } catch (e) { problems.push("экран банкротства: " + e.message); } } else problems.push(`банкротство на дне ${run("state.dayNum")} (спасений ${bot.rescues})`); break; }
    }
    // журнал (этап 10): старое сохранение без state.log получает пустой журнал и отметки «до журнала»; отчёт строится, размер в норме
    if (run("typeof logReport") === "function") {
      try {
        const rep = run("logReport()"), L = run("({ n: state.log.length, kb: JSON.stringify(state.log).length / 1024, an: JSON.stringify(state.an).length, ok: state.log.every((r) => Array.isArray(r) && typeof r[0] === 'string' && r.every((x) => x === null || typeof x !== 'number' || Number.isFinite(x))) })");
        if (!L.ok) problems.push("в журнале есть NaN/мусор");
        if (L.n > 500) problems.push(`журнал длиннее 500 (${L.n})`);
        if (/NaN|undefined|\[object/.test(rep)) problems.push("в отчёте журнала NaN/undefined");
        if (run("Array.isArray(state.log) && state.an && typeof state.an === 'object'") !== true) problems.push("нет state.log/state.an");
        notes.push(`журнал ${L.n} зап., ${L.kb.toFixed(1)} КБ`);
      } catch (e) { problems.push("журнал: " + e.message); }
    } else problems.push("нет js/log.js");
    const end = run(`({ cash: Math.round(state.cash), day: state.dayNum, lvl: curLevel(), pts: pointCount(), loans: (state.loans || []).length, net: Math.round(netMonthRevenue()), rating: +(state.ratings[state.ratings.length - 1] || 0) })`);
    // «Бесконечный минус»: к концу долгого прогона касса не должна быть ниже минимума и должна расти / быть положительной
    const weak = f.includes("weak"); // «слабый» игрок: банкротство допустимо, важно только чтобы игра не ломалась и экран банкротства рисовался
    if (weak) {
      notes.push("сценарий «слабый игрок»: проверяем только что игра не ломается");
      if (run("state.screen") === "bankrupt") run("screens.bankrupt().length", "bankrupt-screen");
    } else if (branches && end.cash < -2e6) problems.push(`касса ${(end.cash / 1e6).toFixed(1)}М через ${days} дней — уходит в минус`);
    notes.push(`сыграно ${days} дн. (день ${startDay}→${end.day}), касса ${(startCash / 1e6).toFixed(1)}→${(end.cash / 1e6).toFixed(1)}М (мин ${(minCash / 1e6).toFixed(1)}М), ур. ${end.lvl}, точек ${end.pts}, спасений ${bot.rescues}, долгов ${end.loans}`);
    if (branches) {
      const prem = run(`branchList().map((b) => b.locId + ":" + (b.rate ?? 0))`);
      notes.push(`филиалы ${prem.join(", ")}`);
    }
  } catch (e) {
    problems.push(`исключение: ${e.stack.split("\n").slice(0, 3).join(" | ")}`);
  }
  if (errors.length) problems.push(`console.error ×${errors.length}: ${errors[0]}`);
  if (problems.length) bad++;
  console.log(`${problems.length ? "✗" : "✓"} ${f}  ${notes.join(" · ")}`);
  problems.forEach((p) => console.log(`    ${p}`));
}
console.log(`\n${bad ? `Проблем: ${bad}` : `${files.length}/${files.length} сохранений в порядке`}`);
process.exit(bad ? 1 : 0);
