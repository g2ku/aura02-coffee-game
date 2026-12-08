// ============================================================
//  Aura02 Coffee — сеть кофеен: точки, управляющие, расчёт точек-«автоматов», офлайн-выручка (этап 4)
//  Грузится после guests.js. Интерфейс сети — в netui.js. Баланс и тексты — BRANCH, DISTRICTS, SPECS, MGR_*, BRANCH_UPS, NET_BONUSES в data.js.
//
//  Как это устроено:
//   • Точка = главная кофейня ("main") или филиал (state.branches[i]). state.at — точка, на которой игрок играет день.
//   • shopStats() и всё, что от неё зависит, считается «для точки state.at»: pFx(ключ) берёт улучшения главной (upFx) или филиала (branchFx).
//     Оборудование, зерно, меню и цены — общие для сети; бонусы сети (netFx), уровни и друзья-гости — тоже.
//   • Остальные точки за день считает autoDay() (упрощённая версия simulateDay). Её результат — в day.net.
// ============================================================

// ---------- Точки ----------
const branchList = () => state.branches || [];
const pointCount = () => 1 + branchList().length;
const curBranch = () => (state.at && state.at !== "main" ? branchList().find((b) => b.id === state.at) : null) || null;
const atMain = () => !curBranch();
function withAt(id, fn) {
  const prev = state.at;
  state.at = id;
  try { return fn(); } finally { state.at = prev; }
}
const distById = (id) => DISTRICTS.find((d) => d.id === id);
const distLoc = (id) => { const d = distById(id); return (d?.base ? locOption(d.base) : d) || locOption(id); }; // upfront, monthly, fx
const mainDistId = () => state.choices?.location;
const curDistId = () => curBranch()?.locId || mainDistId();
function locFx() {
  const b = curBranch();
  if (!b) return chosen("location")?.fx || {};
  const fx = distLoc(b.locId)?.fx || {}, t = distById(b.locId)?.premium?.traffic;
  return t ? { ...fx, traffic: Math.round(fx.traffic * t), maxDaily: Math.round(fx.maxDaily * t) } : fx; // premium.traffic — «потолок» дорогих районов у филиала (этап 8)
}
const curPop = () => (curBranch() ? curBranch().pop : state.pop);
const specOf = (b) => SPECS.find((x) => x.id === b?.spec) || null;
const traitOf = (m) => MGR_TRAITS.find((x) => x.id === m?.t) || null;

// Все точки для показа: { id, icon, name, short, main, b, dist }
function points() {
  const md = distById(mainDistId());
  const list = [{ id: "main", icon: "☕", name: md?.name || "Главная", short: "Главная", main: true, dist: md, b: null }];
  for (const b of branchList()) {
    const d = distById(b.locId);
    list.push({ id: b.id, icon: d?.icon || "🏪", name: d?.name || b.locId, short: d?.short || d?.name || "Точка", main: false, dist: d, b });
  }
  return list;
}
const pointById = (id) => points().find((p) => p.id === id) || points()[0];
const curPoint = () => pointById(curBranch()?.id || "main");
// Тема стен на сцене: у главной — выбранная игроком, у филиала — по специализации
const ptTheme = () => (curBranch() ? THEMES.find((t) => t.id === specOf(curBranch())?.theme) : null) || themeOf();

// ---------- Эффекты точки ----------
function branchFx(key, b = curBranch()) {
  if (!b) return 0;
  let s = 0;
  for (const u of BRANCH_UPS) s += (u.fx[key] || 0) * (b.ups?.[u.id] || 0);
  s += specOf(b)?.fx[key] || 0;
  s += traitOf(b.mgr)?.fx[key] || 0;
  if (b.mgr && key === "quality") s += (b.mgr.sk - 3) * MGR.skillQ;
  if (b.mgr && key === "trafficPct") s += b.mgr.sk * MGR.skillPct;
  if (key === "trafficPct" && typeof premiseOf === "function") s += premiseOf(b.prem).trafficPct || 0;
  s += (b.train || 0) * (LATE.train.fx[key] || 0); // обучение управляющего (этап 11)
  if (b.hood) s += LATE.hood.fx[key] || 0;         // вклад в район
  if (b.buff && (b.buff.untilDay || 0) >= (state.dayNum || 0)) s += b.buff[key] || 0;
  if (key === "trafficPct" && b.issue && (state.dayNum || 0) - (b.issue.day || 0) >= 2) s -= 3;
  return s;
}
const pFx = (key) => (atMain() ? upFx(key) + flagFx(key) + projFx(key) + (state.late?.hood?.main ? LATE.hood.fx[key] || 0 : 0) : branchFx(key));
const netFx = (key) => NET_BONUSES.reduce((s, n) => s + (pointCount() >= n.n ? n.fx[key] || 0 : 0), 0) + lateNetFx(key);

// Конкурент района, соседи и сезон: % к потоку гостей филиала (отрицательный — забирают)
function rivalDistPct(b, quality) {
  const rv = distById(b.locId)?.rival?.pct || 0;
  return Math.round(rv * clamp(1.3 - (quality - 50) / 60, 0.3, 1.3));
}
function ptExtraPct(b, d, quality) {
  const dist = distById(b.locId);
  if (!dist) return 0;
  let p = dist.fit?.[b.spec] || 0;
  p -= rivalDistPct(b, quality) * (diff().rival || 1);
  p -= Math.max(0, pointCount() - 2) * BRANCH.cannibal * 100;
  p += dist.season?.[seasonKey(d)] || 0;
  return p;
}

// ---------- Деньги ----------
const mgrPay = (m, spec) => m ? Math.round((MGR.base + MGR.perSkill * m.sk) * (1 + (traitOf(m)?.fx.salaryPct || 0) / 100) * (1 + (SPECS.find((x) => x.id === spec)?.fx.salaryPct || 0) / 100) / 1000) * 1000 : 0;
function branchCosts(b) {
  const econ = (1 - bonus("economy") / 100) * (1 - frFx("billsPct") / 100);
  const sal = 1 + (specOf(b)?.fx.salaryPct || 0) / 100;
  const premRent = typeof premiseOf === "function" ? premiseOf(b.prem).rentMul || 1 : 1;
  const rent = (distLoc(b.locId)?.monthly || 0) * (distById(b.locId)?.premium?.monthly || 1) * premRent * (1 + (b.rentPct || 0) / 100) * econ * (diff().rent || 1); // premium — наценка «дорогих» районов (центр, ТРЦ)
  // загруженной точке нужны сменные бариста: часть выручки сверх порога уходит им (b.revDay — сглаженная выручка в день)
  const busy = Math.max(0, (b.revDay || 0) * CONFIG.monthDays - BRANCH.busyFrom) * BRANCH.busyShare;
  const staff = (BRANCH.staffMonthly * sal + busy) * econ;
  const mgr = mgrPay(b.mgr, b.spec) * econ;
  return { rent, staff, mgr, total: rent + staff + mgr };
}
const branchBills = () => branchList().reduce((s, b) => s + branchCosts(b).total, 0);
// Все расходы филиала за месяц, кроме тех, что зависят от выручки: аренда, команда, управляющий, взносы, коммуналка, техника
function branchFixed(b, day = state.dayNum + 1) {
  const c = branchCosts(b);
  const payroll = (c.staff + c.mgr) * COSTS.payrollTax;
  const utilities = COSTS.branchUtilities * (1 - bonus("economy") / 100) * (1 - frFx("billsPct") / 100) * utilityMul(day).mul;
  const maint = COSTS.wear.branchMonthly;
  return { ...c, payroll, utilities, maint, total: c.rent + c.staff + c.mgr + payroll + utilities + maint };
}
// Прибыль филиала за месяц по тем же статьям, что и у главной. rev, cogs — за месяц
function branchPnl(b, rev, cogs, vat = !!state.vatDay && !diff().noVat) {
  const f = branchFixed({ ...b, revDay: rev / CONFIG.monthDays });
  const waste = cogs * COSTS.stock.autoWaste, fees = rev * feeRate(), tax = rev * CONFIG.taxRate;
  const vatSum = vat ? COSTS.vat.rate / (1 + COSTS.vat.rate) * Math.max(0, rev - cogs) : 0;
  return { ...f, rev, cogs, waste, fees, tax, vat: vatSum, net: rev - cogs - f.total - waste - fees - tax - vatSum };
}

// Стоимость открытия точки в районе (растёт с каждой новой точкой)
function openCost(distId, idx = branchList().length, premId = state.openSel?.d === distId ? state.openSel.prem : "std") {
  const L = distLoc(distId);
  const premUp = typeof premiseOf === "function" ? premiseOf(premId).upfrontMul || 1 : 1;
  return Math.round((((L?.upfront || 0) * premUp * (distById(distId)?.premium?.upfront || 1) + BRANCH.fitout * (curCity().rent || 1)) * (BRANCH.costMul[idx] ?? BRANCH.costMul[BRANCH.costMul.length - 1]) * (1 - frFx("openPct") / 100)) / 50_000) * 50_000;
}
// Почему нельзя открыть точку в этом районе (пустая строка — можно)
function openBlock(distId) {
  const idx = branchList().length;
  if (distId === mainDistId()) return "Здесь твоя главная точка";
  if (branchList().some((b) => b.locId === distId)) return "Здесь уже есть Aura02";
  if (idx >= BRANCH.max) return "Все районы города заняты";
  if (curLevel() < BRANCH.levels[idx]) return `Следующая точка откроется на ${BRANCH.levels[idx]} уровне`;
  return "";
}
const netAvailable = () => branchList().length > 0 || curLevel() >= BRANCH.levels[0];

// ---------- Управляющие ----------
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// Три кандидата: «скромный», «крепкий», «звезда». Один и тот же ключ даёт тех же людей (список не обновить перезаходом).
function mgrCandidates(key) {
  const R = mulberry(hashStr(key));
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const names = shuffle(MGR_NAMES), traits = shuffle(MGR_TRAITS), icons = { f: shuffle(MGR_ICONS_BY.f), m: shuffle(MGR_ICONS_BY.m) };
  const skills = [2 + Math.floor(R() * 2), 3 + Math.floor(R() * 2), 4 + Math.floor(R() * 2)];
  return skills.map((sk, i) => ({ n: names[i], ic: icons[MGR_FEMALE.includes(names[i]) ? "f" : "m"][i], t: traits[i].id, sk }));
}
const mgrStars = (sk) => "★".repeat(sk) + "☆".repeat(5 - sk);
const defaultSpecFor = (distId) => {
  const fit = distById(distId)?.fit || {};
  return Object.keys(fit).sort((a, b) => fit[b] - fit[a])[0] || SPECS[0].id;
};

// ---------- Расчёт дня для точек, на которых игрок не играет ----------
const AUTO_PEAK_SHARE = Math.max(...HOUR_WEIGHTS) / HOUR_WEIGHTS.reduce((a, b) => a + b, 0);

// Рост постоянного потока точки за день (одна формула для сыгранного и автоматического дня)
function nextPop(pop, rating, s, demand) {
  const b = curBranch();
  const cap = s.maxDaily * (b ? BRANCH.share : 1) * (1 + s.attract / 200) * clamp(demand, 0.45, 1.1);
  let growth = (rating - 3.4) * (b ? 2.5 : 1.6) + s.attract / (b ? 30 : 35) + pFx("popGrowth") + levelFx("popGrowth") + regFx("popGrowth") + netFx("popGrowth") + rand(-2, 2.5);
  if (b) growth = Math.min(growth, (cap / BRANCH.rampDays) * (1.6 + (b.mgr?.sk || 3) * MGR.skillRamp * 2)); // филиал растёт постепенно
  let next = Math.max(15, pop + Math.min(growth, Math.max(0, cap - pop)));
  if (next > cap) next = Math.max(cap, next - 5, 15);
  return next;
}

function autoDay(id, d, weather) {
  return withAt(id, () => {
    const s = shopStats(), b = curBranch();
    const gap = s.priceGap;
    const demand = clamp(1 - 0.9 * gap + (s.quality - 60) / 120, 0.25, 1.4);
    const wk = isWeekend(d) ? (locFx().weekend || 0) + (b ? branchFx("weekendPct") : regFx("weekendPct")) : 0;
    const extra = b ? ptExtraPct(b, d, s.quality) : rivalActive() ? -rivalPct(s, d) : 0;
    const pct = s.trafficPct + wk + seasonOf(d).traffic + extra;
    let guests = curPop() * s.menuFactor * (1 + pct / 100) * (1 + weather.traffic / 100) * clamp(demand, 0.6, 1.15) * rand(0.9, 1.1) * diff().traffic;
    if (!b) guests *= BRANCH.absentee; // главная без хозяина
    guests = Math.max(0, Math.round(guests));
    const peak = guests * AUTO_PEAK_SHARE * 1.15;
    const lost = peak > s.capacity ? Math.round(guests * clamp((peak / s.capacity - 1) * 0.35, 0, 0.5)) : 0;
    const served = guests - lost;
    const pastrySold = Math.round(served * s.pastry.rate);
    const revenue = served * s.price * s.checkMul + pastrySold * s.pastry.price;
    let cogs = served * s.cupCost + pastrySold * s.pastry.cost;
    const lostShare = guests ? lost / guests : 0;
    const rating = Math.round(clamp(3 + (s.quality - 60) / 25 - Math.max(0, gap) * 1.5 + Math.max(0, -gap) * 0.5 + bonus("reputation") / 100 - lostShare * 1.5 + s.ratingAdd + regFx("ratingAdd"), 1, 5) * 10) / 10;
    const pop = nextPop(curPop(), rating, s, demand);
    return { id, guests, served, lost, revenue, cogs, profit: revenue - cogs, rating, pop };
  });
}

// После дня: записываем итоги точки (рейтинг, скользящая прибыль для офлайна, накопленная чистая прибыль)
function noteBranchDay(b, r) {
  const ratings = [...(b.ratings || []), r.rating].slice(-14);
  const rate = b.rate ? b.rate * 0.8 + r.profit * 0.2 : r.profit;
  const revDay = b.revDay ? b.revDay * 0.8 + r.revenue * 0.2 : r.revenue;
  const dayNet = branchPnl(b, (r.revenue || 0) * CONFIG.monthDays, (r.cogs || 0) * CONFIG.monthDays).net / CONFIG.monthDays;
  const earned = (b.earned || 0) + Math.round(dayNet);
  const buff = b.buff && (b.buff.untilDay || 0) >= (state.dayNum || 0) + 1 ? b.buff : null;
  return { ...b, revDay, pop: r.pop, ratings, rating: ratings.reduce((a, x) => a + x, 0) / ratings.length, rate, earned, buff, lastGuests: r.guests, lastRevenue: r.revenue, lastCogs: r.cogs, lastProfit: r.profit };
}
const netMonthRevenue = () => Math.max(state.ledger.revenue + (state.ledger.branchRevenue || 0), ...(state.reports || []).map((r) => r.revenue + (r.branchRevenue || 0)), 0);

// ---------- Миграция: старые филиалы переезжают на карту ----------
function migrateNet() {
  if (state.netVer === 1 || !PLAYING.includes(state.screen)) return;
  state.at = "main";
  const old = branchList();
  state.branches = old.map((b) => ({
    spec: null, ups: {}, ratings: [], rating: 0, rate: b.lastProfit || 0, hires: 0,
    mgr: { n: "Игорь", ic: "🧑‍💼", t: "strict", sk: 3 },
    ...b,
  }));
  state.netVer = 1;
  state.netWelcome = old.length > 0;
}

// ---------- Открытие точки, управляющий, специализация, улучшения ----------
function openPoint() {
  const sel = state.openSel;
  if (!sel || openBlock(sel.d)) return false;
  const cands = mgrCandidates(`${sel.d}|${Math.floor(state.dayNum / 10)}`);
  const mgr = cands[sel.mi];
  const cost = openCost(sel.d);
  if (!mgr || !sel.spec || cost > state.cash) return false;
  const before = pointCount();
  const prem = sel.prem || "std";
  const b = { id: `${sel.d}-${state.dayNum}`, locId: sel.d, opened: state.dayNum + 1, pop: BRANCH.startPop, spec: sel.spec, prem, mgr, ups: {}, ratings: [], rating: 0, rate: 0, hires: 0, lastGuests: null, lastProfit: null, paid: cost, goals: [], plusRun: 0, train: 0, hood: 0 };
  state.branches = [...branchList(), b];
  state.cash -= cost;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + cost };
  state.netSel = ""; state.openSel = null;
  logBranch(b.locId);
  const bonuses = NET_BONUSES.filter((n) => before < n.n && pointCount() >= n.n);
  state.toast = `🏙️ Открыли Aura02 — ${distById(sel.d).name}! Управляющий ${mgr.n}, «${SPECS.find((x) => x.id === sel.spec).name}». Работает с завтрашнего дня.` + bonuses.map((n) => `<br/>${n.icon} Бонус сети: «${n.name}» — ${n.desc}`).join("");
  addXp(BRANCH.xpOpen, { nosave: true });
  frNotePoints();
  return true;
}
function buyBranchUp(b, id) {
  const u = BRANCH_UPS.find((x) => x.id === id);
  const lvl = b.ups?.[id] || 0, price = u?.levels[lvl];
  if (price == null || price > state.cash) return false;
  state.cash -= price;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + price };
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, ups: { ...x.ups, [id]: lvl + 1 } } : x));
  return true;
}
function setSpec(b, id) {
  if (b.spec === id) return false;
  const cost = b.spec ? BRANCH.specChange : 0;
  if (cost > state.cash) return false;
  state.cash -= cost;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + cost };
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, spec: id, pop: b.spec ? x.pop * 0.7 : x.pop } : x));
  return true;
}
const hireCandidates = (b) => mgrCandidates(`${b.id}|${b.hires || 0}`);
function hireManager(b, idx) {
  const m = hireCandidates(b)[idx];
  if (!m || BRANCH.mgrChange > state.cash) return false;
  state.cash -= BRANCH.mgrChange;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + BRANCH.mgrChange };
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, mgr: m, hires: (x.hires || 0) + 1 } : x));
  return true;
}

// ---------- Офлайн-выручка ----------
// Чистая прибыль филиала в день по вчерашним выручке и себестоимости — её показываем игроку
const branchNetDay = (b) => (b.lastProfit == null ? null : branchPnl(b, (b.lastRevenue || 0) * CONFIG.monthDays, (b.lastCogs || 0) * CONFIG.monthDays).net / CONFIG.monthDays);
// b.rate — валовая прибыль в день; из неё вычитаем дневную долю постоянных расходов точки и сборы, чтобы сундук не был подарком
const offlineRate = (b) => Math.max(0, (b.rate || 0) * 0.9 - branchFixed(b).total / CONFIG.monthDays) * (1 + branchFx("offlinePct", b) / 100);
function chestParts(hours) {
  return branchList().map((b) => ({ id: b.id, amount: Math.round((offlineRate(b) * BRANCH.offline.dayPerHour * hours) / 1000) * 1000 })).filter((x) => x.amount > 0);
}
// Вызывается при запуске и при возвращении в игру: сколько накопили филиалы с момента последнего сохранения
function netCheck() {
  if (!branchList().length || state.netVer !== 1 || !PLAYING.includes(state.screen)) return;
  const el = (Date.now() - (state.savedAt || Date.now())) / 3.6e6;
  if (!(el >= BRANCH.offline.minHours)) return;
  const hours = Math.min(BRANCH.offline.capHours, (state.chest?.hours || 0) + el);
  const parts = chestParts(hours);
  const amount = parts.reduce((s, x) => s + x.amount, 0);
  if (amount > 0) state.chest = { amount, hours: Math.round(hours * 10) / 10, parts };
  save();
}
function claimChest() {
  const c = state.chest;
  if (!c) return 0;
  state.cash += c.amount;
  state.taxOwed += c.amount * CONFIG.taxRate;
  state.ledger = { ...state.ledger, offline: (state.ledger.offline || 0) + c.amount, taxAccrued: state.ledger.taxAccrued + c.amount * CONFIG.taxRate };
  state.chest = null;
  save();
  return c.amount;
}

// ---------- Этап 27: дела филиалов, аудит стандартов, окупаемость точки ----------
const netIssueCount = () => branchList().filter((b) => b.issue).length;
const branchIssueOf = (b) => (b?.issue && typeof BRANCH_ISSUES !== "undefined" ? BRANCH_ISSUES.find((x) => x.id === b.issue.id) || null : null);

function tickBranchIssues(branches, dayNum) {
  if (!branches.length || typeof BRANCH_ISSUES === "undefined" || dayNum < 5) return { branches, note: "" };
  const openCount = branches.filter((b) => b.issue).length;
  if (openCount >= Math.min(2, branches.length) || Math.random() > 0.24) return { branches, note: "" };
  const eligible = branches.filter((b) => !b.issue && dayNum - (b.opened || 1) >= 2 && dayNum - (b.lastIssueDay || 0) >= 5);
  if (!eligible.length) return { branches, note: "" };
  const target = eligible[Math.floor(Math.random() * eligible.length)];
  const seen = new Set(target.seenIssues || []);
  const pool = BRANCH_ISSUES.filter((x) => !seen.has(x.id));
  const pick = (pool.length ? pool : BRANCH_ISSUES)[Math.floor(Math.random() * (pool.length ? pool.length : BRANCH_ISSUES.length))];
  const next = branches.map((b) => (b.id === target.id ? { ...b, issue: { id: pick.id, day: dayNum }, lastIssueDay: dayNum, seenIssues: [...(b.seenIssues || []), pick.id].slice(-3) } : b));
  const d = distById(target.locId);
  return { branches: next, note: `📞 ${d?.short || "Филиал"}: ${pick.title} — управляющий ждёт решения в «Сети».` };
}

function resolveBranchIssue(branchId, choiceIdx) {
  const b = branchList().find((x) => x.id === branchId);
  const iss = branchIssueOf(b);
  const c = iss?.choices?.[choiceIdx];
  if (!b || !iss || !c || (c.cost || 0) > state.cash) return false;
  if (c.fatigue && state.owner?.sick > 0) return false;
  if (c.cost) {
    state.cash -= c.cost;
    const lk = c.ledger || "events";
    state.ledger = { ...state.ledger, [lk]: (state.ledger[lk] || 0) + c.cost };
  }
  if (c.fatigue && state.owner) {
    state.owner = { ...state.owner, fatigue: clamp((state.owner.fatigue || 0) + c.fatigue, 0, 100) };
  }
  const buff = c.buff ? { label: c.buff.label, quality: c.buff.quality || 0, trafficPct: c.buff.trafficPct || 0, untilDay: state.dayNum + (c.buff.days || 4) } : b.buff || null;
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, issue: null, buff } : x));
  if (c.xp) addXp(c.xp, { nosave: true });
  state.toast = `${iss.icon} ${pointById(b.id).short}: ${c.note}`;
  return true;
}

const branchAuditCooldownLeft = (b) => Math.max(0, (b?.auditDay || 0) + BRANCH_AUDIT.cooldown - (state.dayNum || 0));
const branchAuditReady = (b) => !b?.auditDay || branchAuditCooldownLeft(b) === 0;

function runBranchAudit(branchId, mode) {
  const b = branchList().find((x) => x.id === branchId);
  const cfg = BRANCH_AUDIT[mode];
  if (!b || !cfg || !branchAuditReady(b)) return false;
  if (mode === "mystery" && cfg.cost > state.cash) return false;
  if (mode === "self" && state.owner?.sick > 0) return false;
  if (mode === "mystery") {
    state.cash -= cfg.cost;
    state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + cfg.cost };
  } else if (state.owner) {
    state.owner = { ...state.owner, fatigue: clamp((state.owner.fatigue || 0) + cfg.fatigue, 0, 100) };
  }
  const s = withAt(b.id, () => shopStats());
  const espresso = clamp(Math.round(s.quality / 20), 2, 5);
  const clean = clamp(Math.round(((b.mgr?.sk || 3) + 2) * 0.75 + (b.ups?.interior || 0) * 0.4), 2, 5);
  const speed = clamp(Math.round(s.capacity / 14 + (b.ups?.machine || 0) * 0.5), 2, 5);
  const buff = { label: mode === "self" ? "Стандарты: личный аудит" : "Стандарты: тайный гость", quality: cfg.quality, trafficPct: cfg.trafficPct, untilDay: state.dayNum + cfg.days };
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, auditDay: state.dayNum, lastAudit: { day: state.dayNum, mode, espresso, clean, speed }, buff } : x));
  addXp(cfg.xp, { nosave: true });
  state.toast = `🔎 ${pointById(b.id).short}: проверка пройдена (${espresso}/5 вкус · ${clean}/5 зал · ${speed}/5 скорость). +${cfg.quality} к качеству и +${cfg.trafficPct}% к потоку на ${cfg.days} дн.`;
  return true;
}

function branchPayback(b) {
  const invested = Math.max(1, Math.round(b.paid || openCost(b.locId, 0, b.prem || "std")));
  const earned = Math.max(0, Math.round(b.earned || 0));
  const pct = clamp(Math.round((earned / invested) * 100), 0, 100);
  const dayNet = branchNetDay(b);
  const daysLeft = earned >= invested ? 0 : (dayNet != null && dayNet > 1000 ? Math.ceil((invested - earned) / dayNet) : null);
  return { invested, earned, pct, daysLeft };
}
