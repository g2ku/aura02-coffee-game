// ============================================================
//  Aura02 Coffee — задания, недельный трек, зёрна ✨ и сезонные события (этап 5)
//  Грузится после network.js. Интерфейс — в questui.js. Баланс и тексты — QUESTS, WEEKLY, BEANS, EVENTS_SEASONAL в data.js.
//
//  Как это устроено:
//   • Раз в реальные сутки (по локальной дате) state.quests.list пересобирается: 3 задания, по одному каждой сложности (tier 1–3),
//     из подходящих игроку (req в QUESTS). Раз в реальную неделю (пн–вс) сбрасывается недельный трек. Всё делает questSync().
//   • Игра сообщает о действиях через questEvent(kind, количество). kind — строка вроде "cups", "combo", "drink:spiced".
//     Чтобы добавить новый источник: вызови questEvent("моё_действие", n) там, где оно происходит, и заведи в QUESTS задание с kind: "моё_действие".
//   • Событие (EVENTS_SEASONAL) живёт в state.quests.ev — свои временные задания с общим прогрессом на всё событие.
//   • Зёрна: state.beans. Покупки за зёрна (темы, декор, рамки) — state.cosm = { id: true }; применённые: state.theme, state.frame.
//   • Дата: qNow() — реальная, а в тестовом режиме (?test&date=2026-12-20) — подменённая. Все даты в этом файле считаются от неё.
// ============================================================

// ---------- Дата ----------
const pad2 = (n) => String(n).padStart(2, "0");
let qDateOverride;
function qNow() {
  if (qDateOverride === undefined) {
    const m = TEST_MODE ? /[?&]date=(\d{4})-(\d{1,2})-(\d{1,2})/.exec(location.search) : null;
    qDateOverride = m ? new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0) : null;
  }
  return qDateOverride ? new Date(qDateOverride) : new Date();
}
const dayKey = (d = qNow()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
const weekKey = (d = qNow()) => dayKey(weekStart(d));
const weekNo = (d = qNow()) => { const s = weekStart(d); return Math.floor(Date.UTC(s.getFullYear(), s.getMonth(), s.getDate()) / 864e5 / 7); };
// Сколько осталось до следующих реальных суток / недели (для подписей)
function hoursToNewDay() { const n = new Date(), e = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); return Math.max(0, (e - n) / 36e5); }
function daysToNewWeek() { const d = qNow(), s = weekStart(d); return 7 - Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - s) / 864e5); }
const leftText = (h) => (h >= 1 ? `${Math.floor(h)} ч ${Math.round((h % 1) * 60)} мин` : `${Math.max(1, Math.round(h * 60))} мин`);

// ---------- Сезонные события ----------
function inRange(d, from, to) {
  const v = (d.getMonth() + 1) * 100 + d.getDate(), a = from[0] * 100 + from[1], b = to[0] * 100 + to[1];
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}
const activeEvent = () => { const d = qNow(); return EVENTS_SEASONAL.find((e) => inRange(d, e.from, e.to)) || null; };
const eventActive = (id) => activeEvent()?.id === id;
const eventById = (id) => EVENTS_SEASONAL.find((e) => e.id === id);
const evFx = (key) => activeEvent()?.fx?.[key] || 0;
// Ключ «этого года» события: Новый год с 15 декабря и до 10 января — одно событие, а не два
function evKeyOf(e) {
  const d = qNow(), wrap = e.from[0] * 100 + e.from[1] > e.to[0] * 100 + e.to[1];
  return `${e.id}-${wrap && d.getMonth() + 1 <= e.to[0] ? d.getFullYear() - 1 : d.getFullYear()}`;
}
function eventDaysLeft(e) {
  const d = qNow(), wrap = e.from[0] * 100 + e.from[1] > e.to[0] * 100 + e.to[1];
  const y = d.getFullYear() + (wrap && d.getMonth() + 1 >= e.from[0] ? 1 : 0);
  return Math.round((new Date(y, e.to[0] - 1, e.to[1]) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
}
const eventEndText = (e) => `${e.to[1]} ${MONTHS_GEN[e.to[0] - 1]}`;
// Напиток события доступен только пока событие идёт
const drinkEvent = (id) => MENU_ITEMS.find((x) => x.id === id)?.event || "";
// Лимитированный напиток (события или сезона пути наград) сейчас недоступен
const drinkOff = (it) => !!((it.event && !eventActive(it.event)) || (it.pass && it.pass !== passTheme()));

// ---------- Зёрна ✨ ----------
const beansOf = () => state.beans || 0;
function addBeans(n) { state.beans = beansOf() + n; state.beansTotal = (state.beansTotal || 0) + Math.max(0, n); }
const beanText = (n) => `${n} ${BEANS.icon}`;
const ownsCosm = (id) => !!state.cosm?.[id];
const cosmDecor = () => Object.fromEntries([...BEAN_DECOR, ...WEEK_DECOR, ...passDecorAll()].filter((x) => ownsCosm(x.id)).map((x) => [x.id, true]));

// ---------- Задания: подбор ----------
const questDef = (id) => QUESTS.find((x) => x.id === id);
const evQuestDef = (id) => (eventById(state.quests?.ev?.id)?.quests || []).find((x) => x.id === id);
const questBand = () => (curLevel() < QUEST_BANDS[0] ? 0 : curLevel() < QUEST_BANDS[1] ? 1 : 2);
const avgProfit = () => {
  const h = (state.history || []).slice(-7).filter((x) => x.profit > 0);
  return h.length ? h.reduce((s, x) => s + x.profit, 0) / h.length : 100_000;
};
function dynTarget(def) {
  const h = (state.history || []).slice(-6);
  if (def.dyn === "served") { const b = h.length >= 2 ? h.reduce((s, x) => s + x.served, 0) / h.length : 30; return Math.max(20, Math.round(b * 1.1 / 5) * 5); }
  if (def.dyn === "profit") return Math.max(100_000, Math.round(avgProfit() * 1.2 / 10_000) * 10_000);
  return 1;
}
const upgradesLeft = () => UPGRADES.some((u) => isUnlocked("upgrade", u.id) && upLevel(u.id) < u.levels.length && !upgradeBlocked(u));

function questEligible(d) {
  const r = d.req || {};
  if (r.lvl && curLevel() < r.lvl) return false;
  if (r.feature && !isUnlocked("feature", r.feature)) return false;
  if (r.branches && branchList().length < r.branches) return false;
  if (r.pastry && !(shopStats().pastry.rate > 0)) return false;
  if (r.lost && !(state.ledger?.lost > 0 || (state.reports || []).some((x) => x.lost > 0))) return false;
  if (r.regNew && !REGULARS.some((x) => regIsMain(x) && regOf(x.id).n === 0)) return false;
  if (r.friendNear && !REGULARS.some((x) => { const f = regOf(x.id).fr; return f >= 1 && f < GUESTS.friendMax; })) return false;
  if (r.dailyPending && !state.dailyPending) return false;
  if (r.upgradeLeft && !upgradesLeft()) return false;
  return true;
}
function makeQuest(def) {
  const n = def.dyn ? dynTarget(def) : def.n[questBand()];
  return { id: def.id, n, p: 0, done: false, claimed: false };
}
// Три задания: по одному каждой сложности; нет подходящего — берём любое другое из другой группы
function rollQuests(dk, salt = "", skip = []) {
  const R = mulberry(hashStr(`q|${dk}|${salt}`));
  const pool = QUESTS.filter(questEligible);
  const groups = new Set(skip), out = [];
  for (const tier of [1, 2, 3]) {
    let c = pool.filter((d) => d.tier === tier && !groups.has(d.group));
    if (!c.length) c = pool.filter((d) => !groups.has(d.group) && !out.some((o) => o.id === d.id));
    if (!c.length) continue;
    const d = c[Math.floor(R() * c.length)];
    groups.add(d.group); out.push(makeQuest(d));
  }
  return out;
}

// ---------- Задания: тексты и награды ----------
const qNum = (def, n) => (def.kind === "profitMax" ? money(n) : String(n).replace(".", ","));
const questText = (it, def) => def.text.replace("{n}", qNum(def, it.n));
function questProg(it, def) {
  if (def.kind === "profitMax") return `${moneyShort(it.p)} / ${moneyShort(it.n)}`;
  if (def.kind === "rating") return `${(Math.round(it.p * 10) / 10).toFixed(1).replace(".", ",")} / ${String(it.n).replace(".", ",")}`;
  return `${Math.floor(it.p)} / ${it.n}`;
}
const questReward = (def) => (def.tier ? QUEST_REWARD[def.tier] : { beans: def.beans || 0, xp: def.xp || 0 });
const questPct = (it) => clamp((it.p / it.n) * 100, 0, 100);

// ---------- Задания: прогресс ----------
function questPop(def) {
  Sound.good?.(); notify("success");
  if (document.querySelector(".scene-slot")) popText(`✅ ${def.icon} задание!`, "note");
}
// Игра сообщает: произошло действие kind на amt. opt.nosave — не сохранять (вызывающий сохранит сам).
function questEvent(kind, amt = 1, opt = {}) {
  const q = state.quests;
  if (!q || !state.xpVer || !(amt > 0)) return;
  let hit = false;
  const feed = (it, def) => {
    if (!def || it.done || def.kind !== kind) return;
    const before = it.p;
    it.p = def.max ? Math.max(it.p, amt) : it.p + amt;
    if (it.p !== before) hit = true;
    if (it.p >= it.n) { it.done = true; q.wn = (q.wn || 0) + 1; questPop(def); if (def.tier) passAdd("quest", def.tier); }
  };
  (q.list || []).forEach((it) => feed(it, questDef(it.id)));
  (q.ev?.list || []).forEach((it) => feed(it, evQuestDef(it.id)));
  if (hit && !opt.nosave) save();
}
// Итоги отыгранного дня → задания (вызывается из finishDayXp)
function questDayEnd(d) {
  const t = d.totals, ns = { nosave: true };
  questEvent("days", 1, ns);
  questEvent("servedDay", t.served, ns);
  questEvent("rating", d.rating, ns);
  questEvent("profitMax", d.profit, ns);
  if (d.profit > 0) questEvent("profitDay", 1, ns);
  if (!t.lost) questEvent("nolost", 1, ns);
  if (t.pastry) questEvent("pastry", t.pastry, ns);
  if (d.at && d.at !== "main") questEvent("branchDay", 1, ns);
  (d.top || []).forEach((x) => x.n > 0 && questEvent("drink:" + x.id, x.n, ns));
}

// ---------- Задания: награды ----------
function questClaim(i, isEv) {
  const q = state.quests, it = (isEv ? q?.ev?.list : q?.list)?.[i];
  if (!it || !it.done || it.claimed) return null;
  const def = isEv ? evQuestDef(it.id) : questDef(it.id);
  const r = questReward(def);
  it.claimed = true;
  addBeans(r.beans);
  if (r.xp) addXp(r.xp, { nosave: true, noQuest: true });
  let bonus = 0;
  if (isEv && !q.ev.bonus && q.ev.list.every((x) => x.claimed)) { q.ev.bonus = true; bonus = eventById(q.ev.id).bonusBeans || 0; addBeans(bonus); }
  return { ...r, bonus, def };
}
// Недособранное за вчера забираем сами — ничего не пропадает
function autoClaimQuests() {
  const q = state.quests; let b = 0;
  (q?.list || []).forEach((it, i) => { if (it.done && !it.claimed) b += questClaim(i, false)?.beans || 0; });
  return b;
}
const weekCash = (s) => (s.cashDays ? WEEKLY.cashMin * s.cashDays : 0); // этап 21: маленькая фиксированная сумма, а не доля прибыли
const weekFinaleKind = () => WEEKLY.finale[weekNo() % WEEKLY.finale.length];
const weekFreeDecor = () => WEEK_DECOR.filter((x) => !ownsCosm(x.id));
function legendTarget() {
  if (!albumOpen()) return null;
  const left = REGULARS.filter((r) => regIsMain(r) && r.rarity === "legend" && regOf(r.id).fr < GUESTS.friendMax);
  const fresh = left.filter((r) => regOf(r.id).n === 0);
  const from = fresh.length ? fresh : left;
  return from.length ? from[weekNo() % from.length] : null;
}
// Что будет за последнюю ступень на этой неделе (для подсказки на экране)
function weekFinalPreview() {
  const kind = weekFinaleKind(), d = weekFreeDecor();
  if (kind === "decor" && d.length) { const x = d[weekNo() % d.length]; return { icon: x.icon, title: x.name, text: "редкий декор, который нельзя купить" }; }
  const l = legendTarget();
  if (l) return { icon: l.icon, title: `Легендарный гость: ${l.name}`, text: "зайдёт к тебе в ближайший день — гарантированно" };
  if (d.length) { const x = d[weekNo() % d.length]; return { icon: x.icon, title: x.name, text: "редкий декор, который нельзя купить" }; }
  return { icon: "✨", title: "40 зёрен", text: "все недельные награды уже собраны" };
}
function weekFinale() {
  const kind = weekFinaleKind(), d = weekFreeDecor();
  const giveDecor = () => { const x = d[weekNo() % d.length]; state.cosm = { ...(state.cosm || {}), [x.id]: true }; return `${x.icon} ${x.name} — теперь в кофейне!`; };
  if (kind === "decor" && d.length) return giveDecor();
  const l = legendTarget();
  if (l) { state.regGuaranteed = l.id; return `${l.icon} ${l.name} зайдёт в ближайший день — это легендарный гость!`; }
  if (d.length) return giveDecor();
  addBeans(40);
  return "Все недельные награды собраны: +40 ✨";
}
function weekClaim(i) {
  const q = state.quests, s = WEEKLY.steps[i];
  if (!q || !s || (q.wn || 0) < s.n || (q.wc || []).includes(i)) return null;
  q.wc = [...(q.wc || []), i];
  addBeans(s.beans);
  if (s.xp) addXp(s.xp, { nosave: true, noQuest: true });
  const cash = weekCash(s);
  if (cash) { state.cash += cash; state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + cash }; }
  return { s, cash, final: s.final ? weekFinale() : "" };
}
function weekAutoClaim() {
  const q = state.quests; let b = 0;
  WEEKLY.steps.forEach((s, i) => { if ((q.wn || 0) >= s.n && !(q.wc || []).includes(i)) b += weekClaim(i)?.s.beans || 0; });
  return b;
}

// ---------- Меню: сезонные напитки ----------
function questMenuSync() {
  if (!state.menu) return;
  const mult = PRICE_LEVELS[state.choices?.price] || 1;
  const m = { ...state.menu };
  for (const it of MENU_ITEMS) {
    if (!m[it.id]) m[it.id] = { on: false, price: Math.round(it.base * mult / 50) * 50 };
    if (drinkOff(it) && m[it.id].on) m[it.id] = { ...m[it.id], on: false };
  }
  state.menu = m;
}

// ---------- Раз в сутки / раз в неделю / событие ----------
let qLastKey = "";
function questSync() {
  if (!state.xpVer || !PLAYING.includes(state.screen)) return false;
  qLastKey = dayKey();
  questMenuSync();
  if (!isUnlocked("feature", "quests")) return false;
  passSync();
  const now = qNow(), dk = dayKey(now), wk = weekKey(now);
  const q = state.quests || (state.quests = { day: "", list: [], rr: 0, boost: 0, week: "", wn: 0, wc: [], ev: null });
  const notes = [];
  let changed = !state.quests;
  if (q.week !== wk) {
    if (q.week) { const b = weekAutoClaim(); if (b) notes.push(`📦 Недельный трек: награды прошлой недели забраны (+${beanText(b)} и другое)`); }
    q.week = wk; q.wn = 0; q.wc = []; changed = true;
  }
  if (q.day !== dk) {
    const b = q.day ? autoClaimQuests() : 0;
    if (b) notes.push(`🎁 Вчерашние задания: +${beanText(b)}`);
    q.day = dk; q.rr = 0; q.boost = 0; q.list = rollQuests(dk); changed = true;
  }
  const ev = activeEvent();
  if (ev && q.ev?.key !== evKeyOf(ev)) {
    if (q.ev) autoClaimEvent();
    q.ev = { key: evKeyOf(ev), id: ev.id, list: ev.quests.map((x) => ({ id: x.id, n: x.n, p: 0, done: false, claimed: false })), bonus: false };
    if (state.menu?.[ev.drink]) state.menu = { ...state.menu, [ev.drink]: { ...state.menu[ev.drink], on: true } };
    notes.push(`${ev.icon} Событие «${ev.name}»! ${ev.text}`);
    changed = true;
  } else if (!ev && q.ev) { autoClaimEvent(); q.ev = null; changed = true; }
  if (changed) {
    if (notes.length) state.toast = notes.join("<br/>");
    save();
  }
  return changed;
}
function autoClaimEvent() {
  const q = state.quests;
  (q?.ev?.list || []).forEach((it, i) => { if (it.done && !it.claimed) questClaim(i, true); });
}
// Вызывается из render(): если сутки сменились, пока игра была открыта
function questTick() {
  if (qLastKey !== dayKey() || (!state.quests && state.xpVer && isUnlocked("feature", "quests"))) questSync();
}

// ---------- Перенос и миграция ----------
function migrateQuests() {
  if (!PLAYING.includes(state.screen)) return;
  state.cosm = state.cosm || {};
  state.beans = state.beans || 0;
  state.qVer = 1;
  questMenuSync();
}

// ---------- Что есть на выбор: зёрна ✨ ----------
const beanItems = (kind) => (kind === "theme" ? BEAN_THEMES : kind === "decor" ? BEAN_DECOR : BEAN_FRAMES);
function beanBuy(kind, id) {
  const it = beanItems(kind).find((x) => x.id === id);
  if (!it || ownsCosm(id) || beansOf() < it.beans) return false;
  state.beans = beansOf() - it.beans;
  state.cosm = { ...(state.cosm || {}), [id]: true };
  if (kind === "theme") state.theme = id;
  if (kind === "frame") state.frame = id;
  return true;
}
// Сколько даст «Досрочная выручка» прямо сейчас
function boostAmount() {
  const B = BEANS.chestBoost;
  return Math.round(branchList().reduce((s, b) => s + offlineRate(b) * BRANCH.offline.dayPerHour * B.hours, 0) / 1000) * 1000;
}
// Возвращает "" при успехе, иначе причину отказа
function boostChest() {
  const B = BEANS.chestBoost, q = state.quests;
  if (!branchList().length) return "Нужен хотя бы один филиал.";
  if ((q?.boost || 0) >= B.perDay) return "Сегодня уже забирал(а) — завтра снова.";
  if (beansOf() < B.cost) return "Не хватает зёрен.";
  const amount = boostAmount();
  if (amount <= 0) return "Филиалы пока ничего не накопили.";
  state.beans -= B.cost;
  q.boost = (q.boost || 0) + 1;
  state.cash += amount;
  const tax = amount * CONFIG.taxRate;
  state.taxOwed += tax;
  state.ledger = { ...state.ledger, offline: (state.ledger.offline || 0) + amount, taxAccrued: state.ledger.taxAccrued + tax };
  state.toast = `💰 Досрочная выручка: +${money(amount)}`;
  return "";
}
function questReroll(i) {
  const q = state.quests, it = q?.list?.[i];
  if (!it || it.done) return false;
  const cost = q.rr > 0 ? BEANS.reroll : 0;
  if (cost > beansOf()) return false;
  const def = questDef(it.id);
  const others = q.list.filter((_, k) => k !== i).map((x) => questDef(x.id).group);
  const R = mulberry(hashStr(`rr|${q.day}|${q.rr}|${i}`));
  const pool = QUESTS.filter((d) => questEligible(d) && d.tier === def.tier && !others.includes(d.group) && d.id !== def.id);
  const alt = pool.length ? pool : QUESTS.filter((d) => questEligible(d) && !others.includes(d.group) && d.id !== def.id);
  if (!alt.length) return false;
  const next = alt[Math.floor(R() * alt.length)];
  state.beans = beansOf() - cost;
  q.list = q.list.map((x, k) => (k === i ? makeQuest(next) : x));
  q.rr++;
  return true;
}
