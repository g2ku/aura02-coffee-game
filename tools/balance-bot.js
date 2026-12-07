#!/usr/bin/env node
// ============================================================
//  Aura02 Coffee — бот-прогон баланса (этап 8)
//  Грузит настоящую игру (data.js + js/*.js) в Node без браузера, «играет» за типичного игрока и печатает таблицу.
//  Запуск:  node tools/balance-bot.js [--weak] [--idle] [--days 200] [--seeds 5] [--diff easy,normal,hard] [--char barista|all|id,id] [--smart [--acc 0.55 --tap 1500]] [--csv файл] [--districts] [--report]
//  Режимы: без флагов — «обычный» (покупает, час пик пропускает); --smart — «активный» (покупает и играет часы пик); --idle — «ничего не покупаю»; --weak — слабый.
//  Воспроизводимо: случайность — по seed (1..N), одинаковые параметры дают одинаковый результат.
//  Бот: набор «Рекомендуемый» (RECOMMENDED), час пик пропускает, тапы не делает, на событиях берёт самый выгодный выбор,
//  тратит деньги по очереди улучшений при запасе кассы, открывает точки как только позволяют уровень и деньги.
// ============================================================
const fs = require("fs");

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i < 0 ? def : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const DAYS = +opt("days", 200);
const SEEDS = +opt("seeds", 5);
const DIFFS = String(opt("diff", "easy,normal,hard")).split(",");
const CHAR_ARG = String(opt("char", "barista"));      // barista | all | id1,id2 (характеры бота: все из CHARACTERS + custom)
const SMART = !!opt("smart", false);                   // «умный» режим: час пик играется (по умолчанию на ~70%)
const ACC = +opt("acc", 0.55);                         // точность тапов в умном режиме (подобрана так, чтобы доля довольных в часе пик ≈ 70%)
let CHAR = "barista";

const { makeGame, BOT, ROOT } = require("./bot-lib");

// «Слабый игрок» (этап 17): цены не по качеству, без мастера по графику, на налог копит лишь половину; в боте — оставляет только полмесяца платежей и берёт случайный выбор на событиях
const WEAK_SETUP = `state.choices = { ...state.choices, furniture: "eco", price: "p1600", pastry: "showcase" };`;
function runOne(seed, difficulty, cityId = "almaty", days = DAYS, smart = SMART) {
  const { run } = makeGame(seed, difficulty, { tap: +opt("tap", 1500), buf: +opt("buf", 1.0), weak: !!opt("weak", false), idle: !!opt("idle", false), choice: opt("choice", "") });
  // быстрая «настройка»: рекомендуемый набор из data.js (RECOMMENDED) и открытие дверей
  run(`
    state = { ...freshState(), screen: "setup", fr: { ...freshState().fr, city: ${JSON.stringify(cityId)} }, characterId: ${JSON.stringify(CHAR)}, difficulty: ${JSON.stringify(difficulty)}, name: "Bot" };
    syncCity();
    state.choices = { ...RECOMMENDED.choices };
    ${opt("weak", false) ? WEAK_SETUP : ""}
    openDoors();
    ${opt("weak", false) ? "state.autoTo = false; state.taxAuto = 0.5;" : ""}
  `, "setup");
  const bot = run(BOT, "bot");
  bot.smart = smart; bot.acc = ACC;
  const rows = bot.rows;
  bot.errors = [];
  for (let i = 0; i < days; i++) {
    let alive;
    try { alive = bot.playDay(); bot.snap(); }
    catch (e) { bot.errors.push(`день ${i + 1}: ${e && e.message}`); break; }
    if (!alive) break;
    if (!Number.isFinite(run("state.cash"))) { bot.errors.push(`день ${i + 1}: деньги не число`); break; }
  }
  return { bot, rows, run };
}

// Юнит-экономика (этап 15): доля себестоимости и структура расходов месяца (медиана по прогонам) + сверка отчётов с кассой
function econLines(rs) {
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const all = rs.map((r) => r.run(`state.reports.map((x) => { const s = statement(x); return { m: x.month, rest: s.rest, check: s.delta != null, p: [s.cogs, ...["waste", "rent", "salaries", "payroll", "utilities", "acquiring", "maintenance", "loans", "unexpected", "team", "style", "vat", "tax", "investor"].map((id) => s.rows.find((y) => y.id === id).v), s.net].map((v) => (s.revenue ? v / s.revenue * 100 : 0)) }; })`));
  const names = ["себест.", "списания", "аренда", "зарплаты", "взносы", "коммун.", "эквайр.", "техника", "долги", "неожид.", "команда", "стиль", "НДС", "налог", "инвестор", "чистые"];
  const out = ["структура расходов, % выручки (медиана по прогонам):", "мес | " + names.join(" | ")];
  for (const m of [1, 2, 3, 6, 9, 12]) {
    const ms = all.map((a) => a.find((x) => x.m === m)).filter(Boolean);
    if (ms.length) out.push(`${m} | ` + names.map((_, i) => med(ms.map((x) => x.p[i])).toFixed(1)).join(" | "));
  }
  const checked = all.flat().filter((x) => x.check);
  out.push(`сверка с кассой: ${checked.length} отчётов, наибольшее расхождение ${Math.max(0, ...checked.map((x) => Math.abs(x.rest)))} ₸`);
  const cups = rs[0].run(`MENU_ITEMS.filter((it) => !it.my).map((it) => it.id + " " + Math.round(itemCost(it)) + "/" + it.base + "=" + Math.round(itemCost(it) / it.base * 100) + "%").join("; ")`);
  out.push("себестоимость чашки: " + cups);
  return out.join("\n");
}

// ---------- Отчёт ----------
function run0(expr) { return makeGame(1, "normal").run(expr); }
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const M = (n) => (n == null ? "—" : (n / 1e6).toFixed(1) + "М");
const checkpoints = [30, 60, 100, 200].filter((d) => d <= DAYS);
const results = {};
const BRANCH_LVL = run0("BRANCH.levels[0]");
const ALL_CHARS = run0("CHARACTERS.map((c) => c.id)");
const CHARS = CHAR_ARG === "all" ? [...ALL_CHARS] : CHAR_ARG.split(",");
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

if (CHARS.length > 1) {
  // Сводка по всем характерам: ошибок быть не должно, банкротств мало, вторая точка в разумных пределах
  console.log(`# Баланс-прогон по характерам: ${DAYS} дней, ${SEEDS} прогонов, режим ${SMART ? "умный (час пик, точность тапа " + ACC + ")" : "обычный (час пик пропускается)"}\n`);
  console.log("характер | сложность | 2-я точка (мед.) | 6 точек (мед.) | день 100: деньги/точек | день 200: деньги/точек | банкротств | спасений | ошибок");
  let totalErr = 0;
  for (const ch of CHARS) for (const diff of DIFFS) {
    CHAR = ch;
    const rs = [];
    for (let sd = 1; sd <= SEEDS; sd++) rs.push(runOne(sd, diff, opt("city", "almaty")));
    const at = (d) => rs.map((r) => r.rows.find((x) => x.day === d) || r.rows[r.rows.length - 1]);
    const errs = rs.reduce((a, r) => a + r.bot.errors.length, 0); totalErr += errs;
    const second = median(rs.map((r) => r.bot.opened[0]?.day).filter((x) => x)), six = median(rs.map((r) => r.rows.find((x) => x.pts >= 6)?.day).filter((x) => x));
    const bk = rs.filter((r) => r.bot.bankrupt).length, resc = avg(rs.map((r) => r.bot.rescues));
    console.log([ch, diff, second ?? "—", six ?? "—", `${M(median(at(100).map((x) => x.cash)))}/${median(at(100).map((x) => x.pts))}`, `${M(median(at(200).map((x) => x.cash)))}/${median(at(200).map((x) => x.pts))}`, `${bk}/${SEEDS}`, resc.toFixed(1), errs].join(" | "));
    if (errs) rs.forEach((r, k) => r.bot.errors.forEach((e) => console.log(`   ошибка (прогон ${k + 1}): ${e}`)));
  }
  console.log(`\nИтого ошибок: ${totalErr}`);
  process.exit(totalErr ? 1 : 0);
}
CHAR = CHARS[0];
for (const diff of DIFFS) {
  results[diff] = [];
  for (let s = 1; s <= SEEDS; s++) results[diff].push(runOne(s, diff, opt("city", "almaty")));
}

console.log(`# Баланс-прогон: ${DAYS} дней, ${SEEDS} прогонов на сложность, характер «${CHAR}», режим ${SMART ? "умный (час пик играется, точность тапа " + ACC + ")" : "обычный (час пик пропускается)"}\n`);
for (const diff of DIFFS) {
  const rs = results[diff];
  const second = rs.map((r) => r.bot.opened[0]?.day ?? null);
  const l10 = rs.map((r) => r.rows.find((x) => x.lvl >= BRANCH_LVL)?.day ?? null);
  const six = rs.map((r) => r.rows.find((x) => x.pts >= 6)?.day ?? null);
  const bankrupt = rs.filter((r) => r.bot.bankrupt).length;
  const bkDays = rs.filter((r) => r.bot.bankrupt).map((r) => r.bot.bankrupt);
  const lines = [`## ${diff}  (банкротств: ${bankrupt}/${SEEDS}${bkDays.length ? " на днях " + bkDays.join(",") : ""}, спасений в среднем: ${(rs.reduce((a, r) => a + r.bot.rescues, 0) / SEEDS).toFixed(1)})`];
  if (SMART) { const q = rs.flatMap((r) => r.bot.peakQ); lines.push(`час пик: сыграно ${q.length}, средняя доля довольных ${(avg(q) * 100).toFixed(0)}%`); }
  const errs = rs.flatMap((r) => r.bot.errors); if (errs.length) lines.push(`ОШИБКИ: ${errs.join("; ")}`);
  lines.push(`уровень ${BRANCH_LVL} (день, медиана): ${median(l10.filter((x) => x))}`);
  lines.push(`открытия точек (прогон 1): ${rs[0].bot.opened.map((o) => o.day + ":" + o.d).join(" ")}`);
  lines.push(`2-я точка (день, медиана): ${median(second.filter((x) => x))} [${second.map((x) => x ?? "—").join(", ")}]   6 точек: ${median(six.filter((x) => x)) ?? "—"} [${six.map((x) => x ?? "—").join(", ")}]`);
  // этап 11: паузы. «Новое» = покупка, точка или цель (bot.ev). Окно — с 1-го дня до конца прогона.
  const gapOf = (r, from, to) => { const ds = [from, ...r.bot.ev.map((e) => e.day).filter((d) => d > from && d < to), to]; let g = 0; for (let i = 1; i < ds.length; i++) g = Math.max(g, ds[i] - ds[i - 1]); return g; };
  const pause = rs.map((r) => (r.bot.opened[1] && r.bot.opened[0] ? r.bot.opened[1].day - r.bot.opened[0].day : null));
  const goalPause = rs.map((r) => { const o = r.bot.opened; if (!(o[0] && o[1])) return null; return gapOf({ bot: { ev: r.bot.ev.filter((e) => e.k === "goal" || e.k === "open" || e.k === "mgr" || e.k === "bup") } }, o[0].day, o[1].day); });
  const maxGap = rs.map((r) => gapOf(r, 0, r.rows.length));
  const idle = rs.map((r) => r.rows.filter((x) => x.cash > 8e6).length), idle2 = rs.map((r) => r.rows.filter((x) => x.cash - 1.5 * x.bills > 8e6).length);
  lines.push(`пауза 2→3 точка (дней): медиана ${median(pause.filter((x) => x != null)) ?? "—"} [${pause.map((x) => x ?? "—").join(", ")}]; без цели/точки/управляющего/улучшения филиала: макс ${Math.max(...goalPause.map((x) => x ?? 0))} [${goalPause.map((x) => x ?? "—").join(", ")}]`);
  lines.push(`самый длинный участок без покупки/цели/точки (дней): макс ${Math.max(...maxGap)} [${maxGap.join(", ")}]; дней с кассой >8М: [${idle.join(", ")}], с излишком >8М сверх 1,5 мес. платежей: [${idle2.join(", ")}]; макс. касса ${M(Math.max(...rs.map((r) => Math.max(...r.rows.map((x) => x.cash)))))}`);
  lines.push(`вложено в траты позднего этапа (медиана): ${M(median(rs.map((r) => r.run("state.late.spent"))))}; целей филиалов закрыто (медиана): ${median(rs.map((r) => r.run("branchList().reduce((s, b) => s + (b.goals || []).length, 0)")))}`);
  lines.push("день | деньги | уровень | точек");
  for (const cp of checkpoints) {
    const at = rs.map((r) => r.rows.find((x) => x.day === cp) || r.rows[r.rows.length - 1]);
    lines.push(`${String(cp).padStart(4)} | ${M(median(at.map((x) => x.cash)))} | ${median(at.map((x) => x.lvl))} | ${median(at.map((x) => x.pts))}`);
  }
  const pays = rs.flatMap((r) => Object.values(r.bot.pay));
  if (pays.length) lines.push(`окупаемость филиалов по факту (дней, медиана): ${median(pays.map((x) => x.back).filter((x) => x)) ?? "—"}; окупились ${pays.filter((x) => x.back).length} из ${pays.length}; 1-й филиал: ${median(rs.map((r) => Object.values(r.bot.pay)[0]?.back).filter((x) => x)) ?? "—"}`);
  for (const m of [1, 2]) {
    const st = rs.map((r) => r.run(`(() => { const x = state.reports.find((y) => y.month === ${m}); if (!x) return null; const s = statement(x); return { rev: s.revenue, net: s.net, p: s.revenue ? s.net / s.revenue * 100 : 0 }; })()`)).filter(Boolean);
    if (st.length) lines.push(`ИТОГ месяца ${m}: выручка ${M(median(st.map((x) => x.rev)))}, чистая прибыль ${M(median(st.map((x) => x.net)))} (${median(st.map((x) => x.p)).toFixed(1)}%), разброс ${Math.min(...st.map((x) => x.p)).toFixed(0)}…${Math.max(...st.map((x) => x.p)).toFixed(0)}%`);
  }
  lines.push(econLines(rs));
  console.log(lines.join("\n") + "\n");
}
if (opt("report", false)) {
  // Отчёт журнала (js/log.js) бота после всех дней: такой же текст получит владелец от плейтестера. Время — виртуальное: день бота ≈ 2 минуты.
  for (const diff of DIFFS) {
    const g = results[diff][0];
    console.log(`## Отчёт журнала, ${diff}, прогон 1\n`);
    console.log(g.run("logReport()"));
    const size = g.run("JSON.stringify(state.log).length"), n = g.run("state.log.length"), an = g.run("JSON.stringify(state.an).length");
    console.log(`\n(журнал: ${n} записей, ${(size / 1024).toFixed(1)} КБ; итоги an: ${(an / 1024).toFixed(1)} КБ)\n`);
  }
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
    for (const x of rows.sort((a, b) => a.days - b.days)) console.log(`${x.id.padEnd(8)} вложение ${M(x.cost).padStart(6)}  выручка/день ${String(x.rev).padStart(7)} прибыль/день ${String(Math.round(x.daily)).padStart(7)}  чистые ${String(x.netPct).padStart(5)}%  окупаемость ${String(x.days).padStart(4)} дн.  (${(x.days / avgCheap).toFixed(2)}× от дешёвых)`);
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
