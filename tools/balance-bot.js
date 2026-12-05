#!/usr/bin/env node
// ============================================================
//  Aura02 Coffee — бот-прогон баланса (этап 8)
//  Грузит настоящую игру (data.js + js/*.js) в Node без браузера, «играет» за типичного игрока и печатает таблицу.
//  Запуск:  node tools/balance-bot.js [--days 200] [--seeds 5] [--diff easy,normal,hard] [--csv файл] [--districts]
//  Воспроизводимо: случайность — по seed (1..N), одинаковые параметры дают одинаковый результат.
//  Бот: набор «Рекомендуемый» (RECOMMENDED), час пик пропускает, тапы не делает, на событиях берёт самый выгодный выбор,
//  тратит деньги по очереди улучшений при запасе кассы, открывает точки как только позволяют уровень и деньги.
// ============================================================
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i < 0 ? def : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const DAYS = +opt("days", 200);
const SEEDS = +opt("seeds", 5);
const DIFFS = String(opt("diff", "easy,normal,hard")).split(",");
const CHAR = opt("char", "barista");
const ROOT = path.join(__dirname, "..");

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Окружение без браузера ----------
function makeGame(seed, difficulty) {
  const noop = () => {};
  const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "style" || k === "classList" || k === "dataset" ? stub() : stub()), apply: () => stub(), set: () => true });
  const store = {};
  const ctx = {
    console, Math: Object.create(Math), Date, JSON, Intl, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
    requestAnimationFrame: noop, cancelAnimationFrame: noop,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    location: { search: "?test", href: "http://localhost/?test" },
    navigator: { clipboard: null, language: "ru" },
    document: { getElementById: () => stub(), addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], createElement: () => stub(), body: stub(), hidden: false },
    Image: function () {}, btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("binary"),
    escape, unescape, Audio: function () {},
  };
  ctx.window = ctx; ctx.self = ctx; ctx.window.scrollTo = noop; ctx.window.scrollY = 0;
  const R = mulberry(seed * 7919 + 13);
  ctx.Math.random = R;
  vm.createContext(ctx);
  const run = (code, name) => vm.runInContext(code, ctx, { filename: name });
  // заглушки того, что живёт в main.js / sound.js / scene.js
  run(`
    const Sound = new Proxy({}, { get: () => () => {} });
    const scene = new Proxy({}, { get: () => () => {} });
    let render = () => {};
    const keepScroll = (p) => go(p);
  `, "prelude");
  for (const f of ["data.js", "js/core.js", "js/level.js", "js/peak.js", "js/guests.js", "js/network.js", "js/quests.js", "js/sim.js", "js/ui.js", "js/netui.js", "js/questui.js", "js/franchise.js"]) {
    run(fs.readFileSync(path.join(ROOT, f), "utf8"), f);
  }
  return { run, ctx };
}

// ---------- Игрок-бот ----------
const BOT = `
(function () {
  const out = {};
  // Покупки улучшений главной точки, по порядку важности
  const UP_ORDER = ["hire_barista", "smm", "machine_up", "owner_skill", "loyalty", "seasonal", "pastry_up", "grinder_up", "helper", "train_staff"];
  const buffer = () => monthlyBills().total * 1.0 + 300000;
  const spend = () => {
    let bought = true, guard = 0;
    while (bought && guard++ < 40) {
      bought = false;
      // филиалы: открываем при первой возможности
      if (!openBlock(bestDist())) {
        const d = bestDist(), cost = openCost(d);
        if (d && state.cash - cost >= buffer()) {
          state.openSel = { d, spec: defaultSpecFor(d), mi: 1 };
          if (openPoint()) { out.opened.push({ day: state.dayNum, d, lvl: curLevel(), cost }); bought = true; continue; }
        }
      }
      // копим на точку, если по уровню её уже можно открыть: улучшения главной берём только из «излишков»
      const saveFor = !openBlock(bestDist()) ? openCost(bestDist()) : 0;
      for (const id of UP_ORDER) {
        const u = UPGRADES.find((x) => x.id === id);
        const lvl = upLevel(id);
        if (!u || lvl >= u.levels.length || upgradeBlocked(u) || !isUnlocked("upgrade", id)) continue;
        const price = u.levels[lvl];
        if (state.cash - price < buffer() + saveFor) continue;
        state.cash -= price; state.upgrades = { ...state.upgrades, [id]: lvl + 1 };
        state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + price };
        bought = true; break;
      }
      if (bought) continue;
      for (const b of branchList()) {
        for (const u of BRANCH_UPS) {
          const lvl = b.ups?.[u.id] || 0, price = u.levels[lvl];
          if (price == null || state.cash - price < buffer() + price + saveFor) continue;
          if (buyBranchUp(b, u.id)) { bought = true; break; }
        }
        if (bought) break;
      }
    }
  };
  // Район для новой точки: самый выгодный по сроку окупаемости из тех, что по карману
  const bestDist = () => {
    let best = null, bp = 1e9;
    for (const d of DISTRICTS) {
      if (openBlock(d.id)) continue;
      const p = paybackOf(d.id).days;
      if (openCost(d.id) + buffer() > state.cash) continue;
      if (p < bp) { bp = p; best = d.id; }
    }
    if (!best) { // чтобы знать район даже если денег пока нет — самый окупаемый
      for (const d of DISTRICTS) { if (openBlock(d.id)) continue; const p = paybackOf(d.id).days; if (p < bp) { bp = p; best = d.id; } }
    }
    return best;
  };
  // Окупаемость района: открыть точку в «выжатом» состоянии (поток вышел на потолок) и прогнать автодни
  const pbCache = {};
  function paybackOf(distId, opts = {}) {
    const key = distId + "|" + (opts.idx ?? branchList().length) + "|" + Math.floor(state.dayNum / 25);
    if (!opts.fresh && pbCache[key]) return pbCache[key];
    const r = paybackRaw(distId, opts);
    return opts.fresh ? r : (pbCache[key] = r);
  }
  function paybackRaw(distId, opts = {}) {
    const spec = defaultSpecFor(distId);
    const cost = openCost(distId, opts.idx ?? branchList().length);
    const fake = { id: "probe", locId: distId, spec, mgr: mgrCandidates("probe")[1], ups: {}, ratings: [], rating: 0, rate: 0, hires: 0, pop: 30, opened: 1 };
    const saveB = state.branches, saveAt = state.at;
    state.branches = [...branchList(), fake];
    let revSum = 0, profit = 0, n = 0, pop = 30, curPopSeries = [];
    const w = { traffic: 0 };
    for (let d = 1; d <= 480; d++) { // 120 дней разгона + полный год (360 дней), чтобы сезоны усреднились
      const r = autoDay("probe", state.dayNum + d, w);
      fake.pop = r.pop; // поток растёт сам
      if (d > 120) { profit += r.profit; revSum += r.revenue; n++; }
      curPopSeries.push(r.guests);
    }
    const bills = branchCosts(fake).total / CONFIG.monthDays;
    state.branches = saveB; state.at = saveAt;
    const daily = profit / n - bills;
    // средний рост: ~ половина рампы (45 дней) без прибыли + потом daily
    const ramp = BRANCH.rampDays * 0.5;
    return { cost, daily, rev: Math.round(revSum / n), days: daily > 0 ? Math.round(cost / daily + ramp) : 9999, guests: Math.round(curPopSeries[curPopSeries.length - 1]) };
  }
  out.paybackOf = paybackOf;
  out.opened = [];
  out.rows = [];
  out.rescues = 0;

  const pickChoice = (choices, cashOf) => {
    let bi = 0, bs = -1e12;
    choices.forEach((c, i) => {
      const cost = (c.cost || 0) + (c.rentDeposit ? monthlyBills().rent * c.rentDeposit : 0);
      if (cost > state.cash * 0.5) return;
      const s = (c.cash || 0) - cost + (c.effects || []).reduce((a, e) => a + (e.kind === "cash" ? e.value : e.kind === "traffic" ? e.value * e.days * 3000 : e.kind === "pop" ? e.value * 40000 : 0), 0);
      if (s > bs) { bs = s; bi = i; }
    });
    return bi;
  };

  out.playDay = function () {
    if (state.screen === "hub" || state.screen === "victory") { if (state.screen === "victory") state.screen = "hub"; }
    spend();
    startDay();
    // ситуация во время дня
    const d = state.day;
    if (d.decision && !d.decision.result) applyDecision(pickChoice(DAY_DECISIONS.find((x) => x.id === d.decision.id).choices));
    finishDayXp();
    // аккуратный игрок откладывает налог каждый день (копилка в «Финансах»)
    { const need = Math.max(0, state.taxOwed - state.taxReserve), put = Math.min(need, Math.max(0, state.cash)); state.cash -= put; state.taxReserve += put; }
    state.screen = "results";
    state.queue = afterDayQueue();
    proceed();
    let guard = 0;
    while (guard++ < 12) {
      const s = state.screen;
      if (s === "hub") break;
      if (s === "victory") { out.victoryDay = out.victoryDay || state.dayNum; state.screen = "hub"; state.won = true; break; }
      if (s === "event") { const e = currentEvent(); applyChoice(e, pickChoice(e.choices)); proceed(); continue; }
      if (s === "rescue") {
        out.rescues++;
        let ok = false;
        for (const id of ["brother", "bank", "micro"]) {
          const L = LOANS.find((x) => x.id === id);
          if (loanBlocked(L)) continue;
          const need = -state.cash;
          const amt = loanAmounts(L, need)[0];
          takeLoan(id, Math.min(amt, L.max));
          if (state.cash >= 0) { ok = true; break; }
        }
        if (!ok && state.cash < 0) { out.bankrupt = state.dayNum; return false; }
        proceed(); continue;
      }
      if (s === "report" || s === "taxpaid") { proceed(); continue; }
      proceed();
    }
    if (state.screen === "bankrupt") { out.bankrupt = state.dayNum; return false; }
    return true;
  };

  out.snap = function () {
    const net = netMonthRevenue();
    out.rows.push({ day: state.dayNum, cash: Math.round(state.cash), lvl: curLevel(), pts: pointCount(), rating: +(state.ratings[state.ratings.length - 1] || 0), pop: Math.round(state.pop), net: Math.round(net) });
  };
  return out;
})()
`;

function runOne(seed, difficulty, cityId = "almaty", days = DAYS) {
  const { run } = makeGame(seed, difficulty);
  // быстрая «настройка»: рекомендуемый набор из data.js (RECOMMENDED) и открытие дверей
  run(`
    state = { ...freshState(), screen: "setup", fr: { ...freshState().fr, city: ${JSON.stringify(cityId)} }, characterId: ${JSON.stringify(CHAR)}, difficulty: ${JSON.stringify(difficulty)}, name: "Bot" };
    syncCity();
    state.choices = { ...RECOMMENDED.choices };
    ${typeof opt("noop", false) === "never" ? "" : ""}
    openDoors();
  `, "setup");
  const bot = run(BOT, "bot");
  const rows = bot.rows;
  for (let i = 0; i < days; i++) {
    const alive = bot.playDay();
    bot.snap();
    if (!alive) break;
  }
  return { bot, rows, run };
}

// ---------- Отчёт ----------
function run0(expr) { return makeGame(1, "normal").run(expr); }
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const M = (n) => (n == null ? "—" : (n / 1e6).toFixed(1) + "М");
const checkpoints = [30, 60, 100, 200].filter((d) => d <= DAYS);
const results = {};
const BRANCH_LVL = run0("BRANCH.levels[0]");
for (const diff of DIFFS) {
  results[diff] = [];
  for (let s = 1; s <= SEEDS; s++) results[diff].push(runOne(s, diff, opt("city", "almaty")));
}

console.log(`# Баланс-прогон: ${DAYS} дней, ${SEEDS} прогонов на сложность, характер «${CHAR}»\n`);
for (const diff of DIFFS) {
  const rs = results[diff];
  const second = rs.map((r) => r.bot.opened[0]?.day ?? null);
  const l10 = rs.map((r) => r.rows.find((x) => x.lvl >= BRANCH_LVL)?.day ?? null);
  const six = rs.map((r) => r.rows.find((x) => x.pts >= 6)?.day ?? null);
  const bankrupt = rs.filter((r) => r.bot.bankrupt).length;
  const bkDays = rs.filter((r) => r.bot.bankrupt).map((r) => r.bot.bankrupt);
  const lines = [`## ${diff}  (банкротств: ${bankrupt}/${SEEDS}${bkDays.length ? " на днях " + bkDays.join(",") : ""}, спасений в среднем: ${(rs.reduce((a, r) => a + r.bot.rescues, 0) / SEEDS).toFixed(1)})`];
  lines.push(`уровень ${BRANCH_LVL} (день, медиана): ${median(l10.filter((x) => x))}`);
  lines.push(`открытия точек (прогон 1): ${rs[0].bot.opened.map((o) => o.day + ":" + o.d).join(" ")}`);
  lines.push(`2-я точка (день, медиана): ${median(second.filter((x) => x))} [${second.map((x) => x ?? "—").join(", ")}]   6 точек: ${median(six.filter((x) => x)) ?? "—"} [${six.map((x) => x ?? "—").join(", ")}]`);
  lines.push("день | деньги | уровень | точек");
  for (const cp of checkpoints) {
    const at = rs.map((r) => r.rows.find((x) => x.day === cp) || r.rows[r.rows.length - 1]);
    lines.push(`${String(cp).padStart(4)} | ${M(median(at.map((x) => x.cash)))} | ${median(at.map((x) => x.lvl))} | ${median(at.map((x) => x.pts))}`);
  }
  console.log(lines.join("\n") + "\n");
}
const csvPath = opt("csv", null);
if (csvPath && csvPath !== true) {
  const out = ["diff,seed,day,cash,level,points,rating,pop,netMonth"];
  for (const diff of DIFFS) results[diff].forEach((r, i) => r.rows.forEach((x) => out.push([diff, i + 1, x.day, x.cash, x.lvl, x.pts, x.rating, x.pop, x.net].join(","))));
  fs.writeFileSync(csvPath, out.join("\n"));
  console.log("CSV:", csvPath);
}
if (opt("districts", false)) {
  // Окупаемость каждого района в каждом городе: игра в нормальном режиме доходит до 40-го дня, дальше считаем «пробную» точку
  console.log("## Окупаемость районов: вложение / прибыль в день на потолке потока / дней до окупаемости (с учётом разгона)");
  for (const cityId of String(opt("cities", "almaty,astana,shymkent,dubai")).split(",")) {
    const g = runOne(1, "normal", cityId, +opt("dd", 100));
    const ids = g.run("DISTRICTS.map((d) => d.id)");
    const rows = ids.map((id) => ({ id, ...g.bot.paybackOf(id, { idx: 0, fresh: true }) }));
    const avg = rows.reduce((a, x) => a + x.days, 0) / rows.length;
    const cheap = rows.filter((x) => !["center", "mall"].includes(x.id));
    const avgCheap = cheap.reduce((a, x) => a + x.days, 0) / cheap.length;
    console.log(`\n### ${cityId}  (среднее по району ${Math.round(avg)} дн., без центра и ТРЦ ${Math.round(avgCheap)} дн.)`);
    for (const x of rows.sort((a, b) => a.days - b.days)) console.log(`${x.id.padEnd(8)} вложение ${M(x.cost).padStart(6)}  выручка/день ${String(x.rev).padStart(7)} прибыль/день ${String(Math.round(x.daily)).padStart(7)}  окупаемость ${String(x.days).padStart(4)} дн.  (${(x.days / avgCheap).toFixed(2)}× от дешёвых)`);
  }
}
if (opt("months", false)) {
  console.log("## Месячные отчёты (прогон №1)");
  for (const diff of DIFFS) {
    const g = results[diff][0];
    const reps = g.run("state.reports.map((r) => ({ m: r.month, rev: Math.round(r.revenue + r.branchRevenue), cogs: Math.round(r.cogs + r.branchCogs), bills: Math.round(r.bills.total), tax: Math.round(r.taxAccrued), upg: Math.round(r.upgrades), unexp: Math.round(r.unexpected + r.events), net: Math.round(r.net), cashEnd: Math.round(r.cashEnd), served: r.served, rating: +r.avgRating.toFixed(2) }))");
    console.log(`\n### ${diff}`);
    console.log("мес | выручка | закупки | платежи | налог | улучшения | неожид. | чистыми | касса | чашек | оценка");
    for (const r of reps.slice(0, 8)) console.log([r.m, M(r.rev), M(r.cogs), M(r.bills), M(r.tax), M(r.upg), M(r.unexp), M(r.net), M(r.cashEnd), r.served, r.rating].join(" | "));
  }
}
