// ============================================================
//  Aura02 Coffee — этап 21: понятные объяснения и честные деньги
//  «Почему так», доля месяца в итогах дня, «до платежа», точка безубыточности, «Верни гостей»,
//  выгодность напитков, выборы с плюсом и минусом. Тексты и числа — ADVICE в data.js.
//  Грузится после ops.js (index.html, tools/bot-lib.js).
// ============================================================

// ---------- Комиссия банка за деньги, заработанные по ходу дня (тапы, час пик) ----------
const FEE_ROW = "🏦 Комиссия банка за карты и QR";
function addDayFee(d, fee) {
  if (!(fee > 0)) return;
  d.ops = d.ops || [];
  const row = d.ops.find(([t]) => t === FEE_ROW);
  if (row) row[1] += fee; else d.ops.unshift([FEE_ROW, fee]);
}

// ---------- Платежи месяца ----------
const billsNeed = () => Math.round(monthlyBills().total + vatEstimate());
// Доля платежей месяца, приходящаяся на один день (аренда, зарплаты, взносы, коммуналка, долги)
const dayShareOfBills = (day = state.dayNum) => Math.round(monthlyBills(day).total / CONFIG.monthDays);

// Сколько денег принесут дни до платежа: средний дневной остаток за неделю (после сырья, комиссий и списаний, вместе с филиалами)
function expectedIncome(days) {
  const h = (state.history || []).slice(-7);
  if (!h.length) return 0;
  const avg = h.reduce((a, x) => a + x.profit + (x.br || 0), 0) / h.length;
  return Math.max(0, Math.round(avg * (state.history.length < 5 ? ADVICE.forecastEarly : 1) * days / 1000) * 1000);
}
// Хватит ли к дню платежа: нужно, есть, придёт, не хватит
function cashForecast() {
  const need = billsNeed(), have = Math.max(0, state.cash), dm = daysToMonthEnd();
  const income = expectedIncome(dm);
  return { need, have, dm, income, short: Math.max(0, need - have - income) };
}
const cashGap = () => (state.dayNum >= GAP.fromDay ? cashForecast().short : 0);

// Одна карточка про деньги на главном: «до платежа», каникулы и — только если правда не хватит — кассовый разрыв с кнопкой «что делать»
function payStrip() {
  if (!(state.dayNum >= 1)) return "";
  const f = cashForecast();
  const gap = cashGap();
  const pct = f.need ? clamp(f.have / f.need * 100, 0, 100) : 100;
  const pct2 = f.need ? clamp((f.have + f.income) / f.need * 100, 0, 100) : 100;
  const status = gap ? `не хватит ${moneyShort(gap)}` : f.have >= f.need ? "хватает ✓" : f.short ? "копим" : "по темпу хватит ✓";
  const grace = state.graceUntil && state.dayNum < state.graceUntil
    ? `<small class="pay-grace">🎁 Аренда за полцены до дня ${state.graceUntil}. Потом платежи ≈ ${money(Math.round(monthlyBills(state.graceUntil + 1).total + vatEstimate()))} в месяц.</small>` : "";
  const label = `До платежа ${daysWord(f.dm)}: нужно ${money(f.need)}, накоплено ${money(f.have)}`;
  return `
    <div class="pay-card ${gap ? "short" : ""}">
      <button class="pay-strip" data-action="open-finance" aria-label="${label}">
        <span class="pay-top"><span>До платежа ${daysWord(f.dm)}</span><b>${status}</b></span>
        <span class="meter thin">${f.income ? `<i class="soon" style="width:${pct2}%"></i>` : ""}<i style="width:${pct}%"></i></span>
        <small>нужно ${money(f.need)} · накоплено ${money(f.have)}${f.have < f.need && f.income ? ` · ещё придёт ≈ ${moneyShort(f.income)}` : ""}</small>
        ${grace}
      </button>
      ${gap ? `<details class="pay-help" data-fold="gap" ${UI_OPEN.gap ? "open" : ""}><summary>⚠️ ${GAP.title}: что делать</summary>
        <p class="muted">${GAP.hint}</p>
        <div class="row wrap"><button class="btn small ghost" data-action="open-menu-price">Цены и меню</button><button class="btn small ghost" data-action="open-loans">🏦 Кредит или отсрочка</button></div></details>` : ""}
    </div>`;
}

// ---------- Точка безубыточности ----------
// Сколько чашек в день нужно продавать главной кофейне, чтобы покрыть платежи месяца при нынешних ценах.
// bills — платежи, за которые считаем (в отчёте месяца это платежи именно того месяца)
function breakEven(bills = monthlyBills()) {
  const s = withAt("main", shopStats);
  const tax = CONFIG.taxRate + feeRate();
  const price = s.price * s.checkMul;
  const margin = price * (1 - tax) - s.cupCost
    + s.pastry.rate * (s.pastry.price * (1 - tax) - s.pastry.cost);
  let fixed;
  if (!(bills.branches > 0)) fixed = bills.total;
  else if (bills.mainTotal != null) fixed = bills.mainTotal;
  else if (bills.branchRent == null) fixed = bills.total - bills.branches; // старые сохранения до этапа 16
  else {
    const nBr = bills.branchMaint ? Math.round(bills.branchMaint / COSTS.wear.branchMonthly) : 0;
    const brUtil = nBr * COSTS.branchUtilities * (1 - bonus("economy") / 100) * (1 - frFx("billsPct") / 100);
    fixed = bills.total - bills.branches - (bills.branches - bills.branchRent) * COSTS.payrollTax - (bills.branchMaint || 0) - brUtil;
  }
  fixed = Math.max(0, fixed);
  if (!(margin > 0)) return null;
  return { cups: Math.ceil(fixed / CONFIG.monthDays / margin), margin: Math.round(margin), fixed: Math.round(fixed) };
}
// r — отчёт месяца: тогда считаем по его платежам (та же аренда, что и в статьях) и отдельно — по полной аренде
function breakEvenLine(r) {
  const bills = r?.bills || monthlyBills();
  const b = breakEven(bills);
  if (!b) return `<p class="note bad">${ADVICE.breakEvenNever}</p>`;
  const avg = avgServed();
  const full = bills.graceOff > 0 ? breakEven({ ...bills, total: bills.total + bills.graceOff, mainTotal: bills.mainTotal != null ? bills.mainTotal + bills.graceOff : undefined }) : null;
  return `<p class="breakeven">${ADVICE.breakEven.replace("{n}", `<b>${b.cups}</b>`).replace("{cups}", plural(b.cups, "чашку", "чашки", "чашек"))}
    <small class="muted block">С чашки остаётся ≈ ${money(b.margin)}, платежи ${money(b.fixed)} в месяц${bills.branches > 0 ? " (только главная точка)" : ""}.${avg ? ` Сейчас продаёшь ≈ ${Math.round(avg)} в день.` : ""}</small>
    ${full ? `<small class="block warn-text">${ADVICE.breakEvenFull.replace("{n}", full.cups).replace("{cups}", plural(full.cups, "чашка", "чашки", "чашек"))}</small>` : ""}</p>`;
}
const avgServed = () => { const h = (state.history || []).slice(-7); return h.length ? h.reduce((a, x) => a + x.served, 0) / h.length : 0; };

// ---------- «Почему так» ----------
// Самый «дорогой для гостей» напиток из меню (во сколько раз дороже ожиданий)
function priciest() {
  const menu = menuOf();
  let best = null;
  for (const it of MENU_ITEMS) {
    if (!menu[it.id]?.on || drinkOff(it)) continue;
    const r = menu[it.id].price / itemExpected(it);
    if (!best || r > best.r) best = { it, r };
  }
  return best;
}
// Стойка забита: гости уходят из очереди или почти не остаётся запаса — дешевле продавать не нужно
const queueFull = (d) => d.totals.lost >= 5 && d.totals.lost > d.totals.guests * ADVICE.fullLost;
// Снимок причин на момент дня (вызывается из startDay): потом цены и склад могут измениться
function dayFacts(day, s) {
  const p = priciest();
  return {
    priceGap: s.priceGap, priceName: p && p.r > 1.12 ? p.it.name : "", quality: s.quality,
    rival: rivalActive() && !curBranch() ? state.rival.name : "", season: day.dayNum >= 3 ? seasonOf(day.dayNum).traffic : 0,
    hype: !curBranch() && !!OPEN_DECAY[day.dayNum] && !!state.openCups,
    full: queueFull(day),
    planTraffic: (DAY_PLANS.find((x) => x.id === day.plan) || {}).traffic || 0,
  };
}
// Все причины дня: { text, fix?, label?, bad, w — важность }
function dayReasons(d) {
  const f = d.facts || {}, t = d.totals, out = [];
  const add = (w, bad, text, fix, label) => out.push({ w, bad, text, fix, label });
  if (d.use?.out?.beans) add(98, true, "Закончилось зерно — гости ушли без кофе!", "open-supply", "Закупить зерно");
  if (d.use?.out?.milk) add(90, true, "Кончилось молоко — часть гостей с латте и капучино ушла.", "open-supply", "Закупить на складе");
  if (d.use?.out?.pastry) add(55, true, "Витрина еды опустела — недопродали к кофе.", "open-supply", "Закупить на складе");
  if (f.priceGap > 0.08 && !f.full) add(80 + f.priceGap * 50, true, `${f.priceName ? `${f.priceName} дороже ожиданий` : "Цены выше ожиданий"} — гости берут реже и ставят оценки ниже.`, "open-menu-price", "Проверить цены");
  if (t.lost > t.guests * 0.1 && t.lost >= 5) add(70, true, `Очередь: ${t.lost} ${plural(t.lost, "гость ушёл", "гостя ушли", "гостей ушли")}.`, "open-upgrades", "Ускорить стойку");
  if (f.quality < 55) add(65, true, `Качество кофе ${f.quality}/100 — гости реже возвращаются.`, "open-upgrades", "Поднять качество");
  const w = d.weather?.traffic || 0;
  if (w) add(40 + Math.abs(w), w < 0, `${d.weather.icon} ${d.weather.name}: ${w > 0 ? "+" : "−"}${Math.abs(w)}% гостей.`);
  if (f.hype) add(75, false, "Ажиотаж открытия спадает — теперь важны постоянные гости.");
  for (const e of d.effectsToday || []) {
    if (e.kind === "traffic" && Math.abs(e.value) >= 5) add(45 + Math.abs(e.value), e.value < 0, `${e.icon} ${e.title}: ${e.value > 0 ? "+" : "−"}${Math.abs(e.value)}% гостей.`);
    if (e.kind === "capacity" && e.value <= -10) add(60, true, `${e.icon} ${e.title}: работаем медленнее.`);
  }
  if (d.weekendPct) add(30, d.weekendPct < 0, `Выходной: ${d.weekendPct > 0 ? "+" : "−"}${Math.abs(d.weekendPct)}% гостей в этом районе.`);
  if (Math.abs(f.season || 0) >= 5) add(20, f.season < 0, `${seasonOf(d.dayNum).icon} ${seasonOf(d.dayNum).name}: ${f.season > 0 ? "+" : "−"}${Math.abs(f.season)}% гостей.`);
  if (f.rival) add(25, true, `«${f.rival}» через дорогу забирает часть гостей.`, "open-menu-price", "Цены и меню");
  if (f.planTraffic > 0) add(15, false, `План дня привёл больше людей (+${f.planTraffic}%).`);
  if (d.morningPick) {
    const mp = d.morningPick, waste = Math.round(d.stockWaste || 0);
    const outAny = !!(d.use?.out?.milk || d.use?.out?.beans || d.use?.out?.pastry);
    const lbl = { less: "Меньше", norm: "Как обычно", more: "Больше" }[mp.mode] || "Как обычно";
    if (mp.mode === "less" && outAny) add(76, true, `Утренний заказ «${lbl}» оказался маловат — к вечеру склад опустел.`, "open-supply", "Проверить склад");
    else if (mp.mode === "more" && waste > 8_000) add(66, true, `Утром заказали «${lbl}», но поток не выбрал запас — списано на ${money(waste)}.`, "open-supply", "Проверить склад");
    else if (!outAny && waste < 3_000) add(22, false, `Утренний заказ «${lbl}» попал в точку: всего хватило и почти без списаний.`);
  }
  return out.sort((a, b) => b.w - a.w);
}
// onResults: из итогов дня сначала проходим отчёт и события («day-fix»), потом открываем нужный экран
const whyItem = (r, onResults) => `<div class="why-row ${r.bad ? "bad" : ""}"><span>${r.text}</span>${r.fix ? `<button class="btn small ghost" data-action="${onResults ? "day-fix" : r.fix}" data-to="${r.fix}">${r.label}</button>` : ""}</div>`;
// Блок в итогах дня: 1–2 причины, почему гостей больше или меньше обычного
function whyPanel(d) {
  const prev = (state.history || []).slice(-8, -1);
  const avg = prev.length ? prev.reduce((a, x) => a + x.served, 0) / prev.length : 0;
  const diffPct = avg ? Math.round((d.totals.served / avg - 1) * 100) : 0;
  const all = dayReasons(d);
  const down = diffPct <= -7, up = diffPct >= 7;
  // сначала то, что совпадает по знаку с изменением и что можно исправить
  const list = all.filter((r) => (up ? !r.bad : down ? r.bad || r.w >= 70 : true));
  const pick = (list.length ? list : all).slice(0, 2);
  if (!pick.length) return "";
  const head = up ? `Почему гостей больше обычного (+${diffPct}%)` : down ? `Почему гостей меньше обычного (−${Math.abs(diffPct)}%)` : "Что повлияло на день";
  return `<div class="panel why"><h3>🔎 ${head}</h3>${pick.map((r) => whyItem(r, true)).join("")}</div>`;
}
// Карточка на главном: только то, что до сих пор не исправлено
function whyCard() {
  const d = state.day;
  if (!d || d.dayNum !== state.dayNum || !d.facts || d.at !== (state.at || "main")) return "";
  const s = shopStats();
  const open = dayReasons(d).filter((r) => r.bad && r.fix).filter((r) =>
    r.fix === "open-menu-price" ? s.priceGap > 0.08 :
    r.fix === "open-supply" ? (d.use?.out?.beans && stockSum(state.stock?.beans) < dailyEst().beans) || (d.use?.out?.milk && stockSum(state.stock?.milk) < dailyEst().milk) || (d.use?.out?.pastry && totalFoodQty() < 1) :
    r.label === "Поднять качество" ? s.quality < 55 : true);
  if (!open.length) return "";
  return `<div class="panel why"><h3>🔎 Вчера пошло не так</h3>${open.slice(0, 2).map((r) => whyItem(r)).join("")}</div>`;
}

// ---------- Верни гостей (после открытия) ----------
const winbackGoal = () => Math.round((state.openCups || 0) * ADVICE.winback.share / 5) * 5;
const winbackOn = () => atMain() && state.openCups > 0 && !state.winback?.done && state.dayNum >= 2 && state.dayNum <= ADVICE.winback.until;
function winbackCard() {
  if (!winbackOn()) return "";
  const W = ADVICE.winback, goal = winbackGoal();
  const last = state.history[state.history.length - 1];
  const flyers = DAY_PLANS.find((p) => p.id === "flyers");
  const flyOpen = isUnlocked("plan", "flyers");
  return `<div class="panel winback"><h3>${W.title}</h3>
    <p class="muted">${W.text.replace("{n}", goal).replace("{day}", W.until)}${last ? ` Вчера — ${last.served}.` : ""} ${W.ways}</p>
    <div class="meter thin"><i style="width:${clamp((last?.served || 0) / Math.max(1, goal) * 100, 0, 100)}%"></i></div>
    <div class="wb-ways">
      <button class="btn small ${state.dayPlan === "flyers" ? "primary" : "ghost"}" data-action="set-plan" data-id="flyers" ${flyOpen && flyers.cost <= state.cash ? "" : "disabled"}>${state.dayPlan === "flyers" ? "✓ " : ""}Листовки сегодня · ${money(flyers.cost)}</button>
      <button class="btn small ghost" data-action="open-menu-price">Проверить цены в меню</button>
      <button class="btn small ghost" data-action="open-upgrades">Улучшить сервис и вкус</button>
    </div>
    <p class="muted">Награда: +${W.beans} ✨ и +${W.xp} XP.</p></div>`;
}
function checkWinback() {
  if (!state.openCups || state.winback?.done || state.dayNum < 3 || state.dayNum > ADVICE.winback.until) return [];
  const last = state.history[state.history.length - 1];
  if (!last || last.day !== state.dayNum || state.dayNum <= 5 || last.served < winbackGoal()) return [];
  state.winback = { done: true };
  addBeans(ADVICE.winback.beans);
  addXp(ADVICE.winback.xp, { nosave: true });
  return [`${ADVICE.winback.done} +${ADVICE.winback.beans} ✨`];
}

// ---------- Выгодность напитков ----------
function drinkProfits() {
  const m = menuStats(), menu = menuOf(), cups = avgServed();
  if (!cups) return [];
  const tax = CONFIG.taxRate + feeRate();
  return m.mix.map((x) => {
    const it = MENU_ITEMS.find((i) => i.id === x.id);
    const n = x.share * cups * CONFIG.monthDays;
    return { it, n: Math.round(n), v: Math.round(n * (menu[it.id].price * (1 - tax) - itemCost(it)) / 1000) * 1000 };
  }).sort((a, b) => b.v - a.v);
}
function profitPanel() {
  const list = drinkProfits();
  if (list.length < 2) return "";
  const worst = list[list.length - 1];
  const keep = state.menu;
  state.menu = { ...state.menu, [worst.it.id]: { ...menuOf()[worst.it.id], on: false } };
  const factorWithout = menuStats().factor;
  state.menu = keep;
  const factorNow = menuStats().factor;
  const advice = factorWithout >= factorNow - 0.005
    ? `«${worst.it.name}» приносит меньше всех — можно убрать, гости почти не заметят.`
    : `«${worst.it.name}» приносит меньше всех, но убирать не стоит: когда выбора мало, гости уходят.`;
  const row = (x, i) => `<div class="kv"><span>${i}. ${drinkIco(x.it)} ${x.it.name} <small class="muted">≈ ${x.n} шт</small></span><b class="${x.v > 0 ? "pos" : "neg"}">${signMoney(x.v)}</b></div>`;
  return `<details class="panel fold" data-fold="profit" ${UI_OPEN.profit ? "open" : ""}>
    <summary>💰 Что приносит больше всего за месяц</summary>
    <div class="fold-in">
      ${list.slice(0, 3).map((x, i) => row(x, i + 1)).join("")}
      ${list.length > 3 ? row(worst, list.length) : ""}
      <p class="muted">${advice}</p>
      <p class="muted">Оценка по продажам за неделю: цена минус сырьё, налог и комиссия. Без аренды и зарплат.</p>
    </div></details>`;
}

// ---------- Склад человеческим языком ----------
function stockWords(kind) {
  const S = ensureStockShape(), have = stockSum(S[kind]), avg = dailyEst()[kind];
  if (have <= 0.01) return kind === "beans" ? ADVICE.stock.emptyBeans : ADVICE.stock.emptyMilk;
  const days = avg > 0 ? Math.floor(have / avg) : 0;
  const e = minExp(S[kind]);
  const expLeft = e != null ? Math.max(1, e - state.dayNum) : 99;
  const lasts = days >= 1 ? `Хватит примерно на ${daysWord(days)}` : "Меньше, чем на один день работы";
  const warn = expLeft === 1 && days > 1 ? ` · ⚠️ часть испортится завтра, лучше не перебарщивать.` : ".";
  return `${lasts} (на складе ${qtyText(kind, have)})${warn}`;
}

// ---------- Выборы: плюс и минус ----------
// Порядок вариантов перемешан, но не меняется при перерисовке (зависит от дня и события)
function choiceOrder(key, n) {
  let h = 2166136261;
  for (const ch of `${key}|${state.dayNum}|${state.name || ""}|${state.characterId || ""}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    const j = (h >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
const popWord = (n) => `${n} ${plural(n, "постоянный гость", "постоянных гостя", "постоянных гостей")}`;
// Крупный заказ (этап 23): настоящая цена (капучино из меню со скидкой за объём), сырьё и налог
function orderNumbers(e) {
  const it = MENU_ITEMS.find((x) => x.id === "cappuccino");
  const price = Math.round((menuOf().cappuccino?.price || it.base) * (1 - e.off / 100) / 50) * 50;
  const revenue = price * e.cups, cogs = Math.round(itemCost(it) * e.cups), tax = Math.round(revenue * CONFIG.taxRate);
  return { cups: e.cups, price, revenue, cogs, tax, profit: revenue - cogs - tax };
}
// На сколько вырастут платежи месяца, если взять это улучшение (зарплата со взносами)
function upMonthlyAdd(id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u?.monthly || upLevel(id) >= u.levels.length) return 0;
  const keep = state.upgrades, before = monthlyBills().total;
  state.upgrades = { ...keep, [id]: upLevel(id) + 1 };
  const after = monthlyBills().total;
  state.upgrades = keep;
  return Math.round((after - before) / 1000) * 1000;
}
// Что даёт и чего стоит эффект: [это плюс?, текст]
function fxFact(e) {
  const sign = e.value > 0 ? "+" : "−", v = Math.abs(e.value);
  const days = e.days ? ` на ${daysWord(e.days)}` : "";
  switch (e.kind) {
    case "cash": return [e.value > 0, `${sign}${money(v)}`];
    case "pop": return [e.value > 0, `${sign}${popWord(v)} в день`];
    case "order": { const o = orderNumbers(e); return [o.profit > 0, `${o.cups} стаканов по ${money(o.price)}: выручка ${money(o.revenue)}, сырьё и налог ≈ ${money(o.revenue - o.profit)}`]; }
    case "rentPct": return [e.value < 0, `аренда ${sign}${v}% навсегда`];
    case "traffic": return [e.value > 0, `${sign}${v}% гостей${days}`];
    case "capacity": return [e.value > 0, `${sign}${v}% скорость${days}`];
    case "quality": return [e.value > 0, `${sign}${v} к качеству${days}`];
    case "cupCost": return [e.value < 0, `${sign}${v}% к закупкам${days}`];
    case "breakdown": return [e.value < 0, `${sign}${v}% риск поломки${days}`];
    default: return [e.value > 0, `${sign}${v}${days}`];
  }
}
// Итог решения во время дня: { cash, rating, pop, effect, effect2 }
function outFacts(o) {
  const out = [];
  if (o.cash) out.push([o.cash > 0, signMoney(o.cash)]);
  if (o.rating) out.push([o.rating > 0, `${o.rating > 0 ? "+" : "−"}${dec(Math.abs(o.rating), 2).replace(/0$/, "")} к оценке дня`]);
  if (o.pop) out.push([o.pop > 0, `${o.pop > 0 ? "+" : "−"}${popWord(Math.abs(o.pop))}`]);
  for (const e of [o.effect, o.effect2].filter(Boolean)) out.push(fxFact(e));
  return out;
}
function choiceFacts(c) {
  const facts = [];
  const cost = choiceCost(c);
  if (cost) facts.push([false, `−${money(cost)}`]);
  if (c.cash || c.rating || c.pop || c.effect) facts.push(...outFacts(c)); // решение во время дня
  const effects = (c.effects || []).map(fxFact);
  const line = (list) => list.map((x) => x[1]).join(", ");
  if (c.roll) {
    const p = rollChance(c.roll);
    const okList = c.ok ? outFacts(c.ok) : effects;
    const failList = c.fail ? (Array.isArray(c.fail) ? c.fail.map(fxFact) : outFacts(c.fail)) : effects;
    facts.push([true, okList.length ? `${p}% — повезёт: ${line(okList)}` : `${p}% — обойдётся без потерь`], [false, failList.length ? `${100 - p}% — не повезёт: ${line(failList)}` : `${100 - p}% — без выгоды`]);
  } else facts.push(...effects);
  if (c.next) facts.push([true, `история продолжится через ${daysWord(c.next.inDays)}`]);
  if (c.staffMood) facts.push([true, "бариста остаётся и доволен"]);
  if (c.staffReplace) facts.push([false, "уйдёт опытный человек, придёт новичок"]);
  if (c.rivalScout) facts.push([true, "узнаешь цены и качество конкурента"]);
  if (c.rivalCounter) facts.push([true, `конкурент забирает меньше гостей ${daysWord(RIVAL.counterDays)}`]);
  if (c.repayBrother) facts.push([true, "долг брату станет меньше"]);
  if (c.grantUpgrade) {
    const add = upMonthlyAdd(c.grantUpgrade);
    facts.push([true, "сразу получишь улучшение"]);
    if (add) facts.push([false, `платежи +${money(add)} каждый месяц (зарплата и взносы)`]);
  }
  if (c.raise === "full") facts.push([true, "настроение вверх, мастерство растёт"], [false, `зарплата +${COSTS.raise.full}% навсегда`]);
  if (c.raise === "half") facts.push([true, "дешевле, чем полная прибавка"], [false, `зарплата +${COSTS.raise.half}%, восторга не будет`]);
  if (c.raise === "no") facts.push([true, "расходы не растут"], [false, "настроение падает, бариста может уйти"]);
  if (c.rent === "talk") facts.push([true, `${bargainChance()}% — повышение вдвое меньше`], [false, `${100 - bargainChance()}% — не уступят, повышение полное`]);
  if (c.rent === "accept") facts.push([true, "без споров и переездов"], [false, `аренда +${state.rentOffer || 0}%`]);
  if (c.rent === "move") facts.push([true, "можно найти помещение дешевле"], [false, "переезд стоит денег и части постоянных гостей"]);
  const plus = facts.filter((x) => x[0]).map((x) => x[1]), minus = facts.filter((x) => !x[0]).map((x) => x[1]);
  if (c.pro) plus.push(c.pro);
  if (c.con) minus.push(c.con);
  if (!plus.length) plus.push(cost ? "проблема решена" : "без трат");
  if (!minus.length) minus.push("без дополнительной выгоды");
  return { plus, minus };
}
// Строки «плюс / минус» под названием варианта. single — выбора нет (один вариант): показываем только то, что изменится
function choiceInfo(c, single = false) {
  const f = choiceFacts(c);
  if (single) {
    const all = [...(c.cost ? [[false, `−${money(c.cost)}`]] : []), ...(c.effects || []).map(fxFact)];
    return all.length ? `<span class="muted">${all.map((x) => x[1]).join(" · ")}</span>` : "";
  }
  return `<span class="pros">Плюс: ${f.plus.join(", ")}</span><span class="cons">Минус: ${f.minus.join(", ")}</span>`;
}
// Название варианта без суммы в скобках: цена видна в строке «минус»
const choiceLabel = (c) => c.label.replace(/\s*\([^()]*₸[^()]*\)/, "");
