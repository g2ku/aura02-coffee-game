// ============================================================
//  Aura02 Coffee — престиж «Франшиза» и новые города (этап 7)
//  Грузится после questui.js. Баланс и тексты — FRANCHISE, FRANCHISE_PERKS, CITIES в data.js.
//
//  Как это устроено:
//   • state.fr = { stars, total, perks{id:ур.}, city, unlocked[], sold{город:раз}, circles, carry, rec{рекорды}, hist[], last }.
//     Всё, что копится между кругами, лежит здесь (и в regs/albumClaimed/beans/cosm, которые newCircle() тоже не трогает).
//   • Перки читает frFx(ключ): общие ключи (trafficPct, quality, …) подмешаны в regFx(), особые (cash, startLvl, openPct, billsPct,
//     goalPct, regChance, comboSave) — в месте применения.
//   • Город = множители экономики + свои названия районов + климат. applyCity() подменяет тексты и числа DISTRICTS и вариантов
//     локации (у всех городов одни и те же id районов, поэтому картинки районов, условия гостей и сохранения не ломаются).
//   • Продажа сети: franchiseSell() → newCircle() собирает новое состояние: сброс круга + сохранённое, экран подготовки в новом городе.
// ============================================================

// ---------- Город: тексты и числа ----------
const DIST_BASE = JSON.parse(JSON.stringify(DISTRICTS));
const LOC_OPTS = SETUP_STEPS[0].groups[0].options;
const LOC_BASE = JSON.parse(JSON.stringify(LOC_OPTS));
let appliedCity = "";
const curCity = () => cityById(state.fr?.city);
function syncCity() { const id = curCity().id; if (id !== appliedCity) applyCity(id); }
function applyCity(id) {
  const c = cityById(id), r10 = (v) => Math.round(v / 10_000) * 10_000;
  const mulFx = (fx, bid) => {
    const t = c.traffic * (c.boost?.[bid]?.traffic || 1);
    return { ...fx, traffic: Math.round(fx.traffic * t), maxDaily: Math.round(fx.maxDaily * t), tolerance: Math.round(fx.tolerance * c.tol * 1000) / 1000 };
  };
  DISTRICTS.forEach((d, i) => {
    const base = DIST_BASE[i], o = c.districts?.[base.id] || {};
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, JSON.parse(JSON.stringify(base)));
    if (o.name) { d.name = o.name; d.short = o.short || o.name; d.aud = o.aud || d.aud; d.desc = o.desc || d.desc; }
    if (o.rival) d.rival = { ...d.rival, name: o.rival };
    if (d.fx) { d.upfront = r10(d.upfront * c.rent); d.monthly = r10(d.monthly * c.rent); d.fx = mulFx(d.fx, d.id); }
  });
  LOC_OPTS.forEach((opt, i) => {
    const base = LOC_BASE[i];
    Object.assign(opt, JSON.parse(JSON.stringify(base)));
    opt.upfront = r10(base.upfront * c.rent); opt.monthly = r10(base.monthly * c.rent);
    opt.fx = mulFx(base.fx, base.id);
    if (c.locations?.[opt.id]) opt.name = c.locations[opt.id];
  });
  appliedCity = id;
  for (const k of Object.keys(seasonCache)) delete seasonCache[k];
}
// На сцене нет своей картинки для ветра и жары — рисуем ближайшую погоду
const sceneWeather = (id) => ({ wind: "cloud", heat: "sun" }[id] || id);

// ---------- Перки ----------
const perkLvl = (id) => state.fr?.perks?.[id] || 0;
function frFx(key) {
  let s = 0;
  for (const p of FRANCHISE_PERKS) if (p.key === key) s += p.per * perkLvl(p.id);
  return Math.round(s * 1000) / 1000;
}
const frCash = () => frFx("cash") + (state.fr?.carry || 0) + (curCity().cash || 0);
const perkById = (id) => FRANCHISE_PERKS.find((p) => p.id === id);
const perkNext = (p) => p.costs[perkLvl(p.id)];
function buyPerk(id) {
  const p = perkById(id), cost = p && perkNext(p);
  if (!p || cost == null || cost > state.fr.stars) return false;
  state.fr = { ...state.fr, stars: state.fr.stars - cost, perks: { ...state.fr.perks, [id]: perkLvl(id) + 1 } };
  save();
  return true;
}

// Стартовый уровень и меню для нового круга (перк «Опытный владелец»)
function startLevelPatch() {
  const lvl = clamp(1 + Math.round(frFx("startLvl")), 1, MAX_LEVEL);
  return { xp: LEVELS[lvl - 1].xp, level: lvl, lvlSeen: lvl, xpCurve: 2 };
}
function startMenu() {
  const m = defaultMenu(), lvl = startLevelPatch().level;
  for (const L of LEVELS.slice(0, lvl)) for (const u of L.unlock || []) if (u.type === "drink" && m[u.id] && !drinkEvent(u.id)) m[u.id].on = true;
  for (const it of MENU_ITEMS) if (it.my) m[it.id].on = true; // свои напитки переезжают в новый город
  return m;
}

// ---------- Оценка сети и звёзды ----------
const frFriends = () => REGULARS.filter((r) => (state.regs?.[r.id]?.fr || 0) >= GUESTS.friendMax).length;
const frCanSell = () => PLAYING.includes(state.screen) && pointCount() >= FRANCHISE.minPoints;
function frCalc() {
  const g = { rev: netMonthRevenue(), points: pointCount(), rating: avgRating() || 3.5, friends: frFriends(), level: curLevel() };
  const parts = FRANCHISE.parts.map((p) => ({ id: p.id, icon: p.icon, name: p.name, note: p.note(g), v: p.f(g) }));
  const base = parts.reduce((s, x) => s + x.v, 0);
  const full = g.points >= FRANCHISE.fullPoints;
  const city = curCity(), sold = state.fr?.sold?.[city.id] || 0;
  const rep = Math.pow(FRANCHISE.repeatMul, sold);
  const mul = (full ? 1 : FRANCHISE.reducedMul) * city.starMul * rep;
  const stars = Math.max(1, Math.round(base * mul));
  const value = Math.round(g.rev * FRANCHISE.valueMonths / 100_000) * 100_000;
  const carry = Math.round(Math.min(FRANCHISE.carryCap, value * FRANCHISE.carry) * (full ? 1 : FRANCHISE.reducedMul) / 50_000) * 50_000;
  return { g, parts, base, full, city, sold, rep, mul, stars, value, carry };
}
const frNextCity = () => CITIES[CITIES.findIndex((c) => c.id === curCity().id) + 1] || null;
const frUnlocked = () => state.fr?.unlocked || ["almaty"];
// куда можно переехать после продажи: открытые города + следующий по цепочке
const frDestinations = () => CITIES.filter((c) => frUnlocked().includes(c.id) || c.id === frNextCity()?.id);
const frDefaultDest = () => { const n = frNextCity(); return n && !frUnlocked().includes(n.id) ? n.id : curCity().id; };

// Новый круг: сбрасываем состояние игры, сохраняем то, что копится между кругами. Продажа сети — через franchiseSell
const KEEP_KEYS = ["characterId", "customBonuses", "difficulty", "name", "sound", "hintsOff", "regs", "albumClaimed", "frame", "beans", "beansTotal", "cosm", "quests", "qVer", "lastLogin", "streak", "dailyPending", "regGuaranteed", "savedAt", "log", "an", "dev", "soc", "pass", "recFrame", "myDrinks", "mixSeq", "mixBest", "ach", "achVer", "seenChains", "regIdVer"];
function newCircle(fr) {
  const keep = {};
  for (const k of KEEP_KEYS) if (state[k] !== undefined) keep[k] = state[k];
  if (BEAN_THEMES.some((t) => t.id === state.theme)) keep.theme = state.theme; // купленные за зёрна стены остаются
  state = { ...freshState(), ...keep, fr, screen: "setup", setupStep: 0, frTab: state.frTab, frSel: "", frAsk: false };
  syncCity();
  window.scrollTo(0, 0);
  save(); render();
}
function franchiseSell(destId) {
  if (!frCanSell()) return;
  const calc = frCalc(), fr = state.fr, cur = calc.city.id, next = frNextCity();
  const dest = frDestinations().some((c) => c.id === destId) ? destId : frDefaultDest();
  const unlocked = [...new Set([...frUnlocked(), ...(next ? [next.id] : [])])];
  const rec = { ...(fr.rec || {}) };
  frNoteRecords(rec);
  const entry = { city: cur, days: state.dayNum, points: calc.g.points, rev: Math.round(calc.g.rev), level: calc.g.level, rating: Math.round(calc.g.rating * 10) / 10, stars: calc.stars };
  const nf = {
    ...fr, stars: fr.stars + calc.stars, total: fr.total + calc.stars, city: dest, unlocked,
    sold: { ...fr.sold, [cur]: (fr.sold?.[cur] || 0) + 1 }, circles: fr.circles + 1, carry: calc.carry, rec,
    hist: [...(fr.hist || []), entry].slice(-20),
    last: { stars: calc.stars, from: cur, to: dest, carry: calc.carry, opened: next && !frUnlocked().includes(next.id) ? next.id : "" },
  };
  Sound.levelUp?.(); notify("success");
  logPrestige(dest, calc.stars);
  newCircle(nf);
}

// ---------- Рекорды (локально; для друзей из Telegram нужен бэкенд — набросок в ROADMAP.md) ----------
function frNoteRecords(rec = state.fr.rec) {
  const best = (k, v, extra = {}) => { if (v > (rec[k]?.v || 0)) rec[k] = { v: Math.round(v), city: curCity().id, ...extra }; };
  best("combo", state.bestCombo || 0);
  best("cups", state.bestCups || 0);
  best("points", pointCount());
  best("netRev", netMonthRevenue());
  best("level", curLevel());
  return rec;
}
function frNoteDay(d) {
  if (!state.fr) return;
  const rec = state.fr.rec || (state.fr.rec = {});
  const rev = d.totals.revenue + (d.net || []).reduce((s, x) => s + x.revenue, 0);
  if (rev > (rec.dayRev?.v || 0)) rec.dayRev = { v: Math.round(rev), city: curCity().id, day: state.dayNum };
  frNoteRecords(rec);
}
function frNotePoints() {
  const rec = state.fr.rec || (state.fr.rec = {});
  if (pointCount() >= 6 && !state.sixAt) {
    state.sixAt = Math.max(1, state.dayNum);
    if (!rec.fast6 || state.sixAt < rec.fast6.v) rec.fast6 = { v: state.sixAt, city: curCity().id };
  }
  frNoteRecords(rec);
}

// ---------- Миграция: старые сохранения оказываются в Алматы без потерь ----------
function migrateFr() {
  const d = freshState().fr, f = state.fr || {};
  state.fr = { ...d, ...f, perks: { ...(f.perks || {}) }, sold: { ...(f.sold || {}) }, rec: { ...(f.rec || {}) }, hist: [...(f.hist || [])], unlocked: [...new Set(["almaty", ...(f.unlocked || [])])] };
  if (!CITIES.some((c) => c.id === state.fr.city)) state.fr.city = "almaty";
  if (!PLAYING.includes(state.screen)) return;
  const rec = state.fr.rec;
  if ((state.bestCombo || 0) > (rec.combo?.v || 0)) rec.combo = { v: state.bestCombo, city: state.fr.city };
  if ((state.bestCups || 0) > (rec.cups?.v || 0)) rec.cups = { v: state.bestCups, city: state.fr.city };
  if (!state.sixAt && pointCount() >= 6) state.sixAt = state.dayNum;
}

// ============================================================
//  Экраны
// ============================================================
const starsText = (n) => `${fmt(n)} ${FRANCHISE.icon}`;
const cityChips = (c) => {
  const pct = (v) => (v === 1 ? "" : `${v > 1 ? "+" : "−"}${Math.round(Math.abs(v - 1) * 100)}%`);
  const rows = [["🏠 аренда", c.rent], ["🏷️ цены", c.tol], ["🫘 закупки", c.cost], ["🙂 поток", c.traffic]];
  return rows.filter(([, v]) => v !== 1).map(([n, v]) => `<span class="chip ${n.includes("аренда") || n.includes("закупки") ? (v > 1 ? "neg" : "pos") : v > 1 ? "pos" : "neg"}">${n} ${pct(v)}</span>`).join("") || `<span class="chip">базовые цены</span>`;
};
function cityGuestsOf(c) { return REGULARS.filter((r) => r.city === c.id); }
const cityFriends = (c) => cityGuestsOf(c).filter((r) => regOf(r.id).fr >= GUESTS.friendMax).length;

function franchiseButton() {
  const fr = state.fr, can = frCanSell();
  if (pointCount() < 2 && !fr.total && !fr.circles) return "";
  const sub = can ? `можно продать сеть · ≈ ${starsText(frCalc().stars)}` : fr.total ? `${starsText(fr.stars)} · ${curCity().name}` : `продажа сети — с ${FRANCHISE.minPoints} точек (сейчас ${pointCount()})`;
  return `<button class="menu-btn wide ${can ? "hot" : ""}" data-action="open-franchise"><span>🌆</span><div><b>Франшиза и города</b><small>${sub}</small></div></button>`;
}

// Баннер города в начале круга (экран подготовки)
function citySetupBanner() {
  const fr = state.fr, c = curCity();
  if (!fr.circles && c.id === "almaty") return "";
  const last = fr.last, perks = FRANCHISE_PERKS.filter((p) => perkLvl(p.id) > 0);
  const startLvl = 1 + Math.round(frFx("startLvl"));
  return `
    <div class="panel fr-banner">
      ${last ? `<p class="fr-sold">🤝 Сеть продана: <b>+${starsText(last.stars)}</b>${last.carry ? ` · ${money(last.carry)} вложено в новое дело` : ""}${last.opened ? ` · открыт город ${cityById(last.opened).icon} ${cityById(last.opened).name}` : ""}</p>` : ""}
      <div class="kv"><h3>${c.icon} ${c.name}</h3><span class="muted">круг ${fr.circles + 1}</span></div>
      <p class="muted">${c.blurb}</p>
      <div class="chips">${cityChips(c)}</div>
      <p class="muted">🌦️ ${c.climate}</p>
      <button class="btn small ${fr.stars ? "primary" : "ghost"}" data-action="open-frperks-setup">🌟 Перки · ${starsText(fr.stars)}</button>
      ${perks.length ? `<div class="kv"><span>⭐ Перки работают</span><b>${perks.length}</b></div>
        <p class="muted">${[frCash() ? `старт +${money(frCash())}` : "", startLvl > 1 ? `начало с ${startLvl}-го уровня` : "", frFx("trafficPct") ? `+${frFx("trafficPct")}% гостей` : "", frFx("quality") ? `+${frFx("quality")} к качеству` : ""].filter(Boolean).join(" · ") || "Бонусы применятся с первого дня."}</p>` : `<p class="muted">Потрать ⭐ на перки — это постоянные бонусы, они сразу влияют на старт.</p>`}
    </div>`;
}

const frScreens = {
  // ===== Главный экран франшизы =====
  franchise() {
    const fr = state.fr, c = curCity(), can = frCanSell(), calc = frCalc();
    const need = Math.max(0, FRANCHISE.minPoints - pointCount());
    return `
      <section class="screen">
        <p class="step">Престиж</p>
        <h2>🌆 Франшиза</h2>
        <p class="muted">Продай сеть, получи ⭐ звёзды франшизы и начни в новом городе с постоянными бонусами. Альбом гостей, зёрна ✨ и рекорды остаются с тобой.</p>
        <div class="hud three">
          <div><small>Звёзды ${FRANCHISE.icon}</small><b class="gold">${fmt(fr.stars)}</b></div>
          <div><small>Город</small><b>${c.icon} ${c.name}</b></div>
          <div><small>Кругов</small><b>${fr.circles + 1}</b></div>
        </div>
        <div class="panel">
          <h3>📊 Оценка сети</h3>
          ${calc.parts.map((p) => `<div class="kv fr-part"><span>${p.icon} ${p.name}<small class="muted"> · ${p.note}</small></span><b>${dec(p.v)}</b></div>`).join("")}
          <div class="kv"><span class="muted">Сумма</span><b>${dec(calc.base)}</b></div>
          ${calc.full ? "" : `<div class="kv"><span class="muted">Меньше ${FRANCHISE.fullPoints} точек</span><b class="neg">×${numRu(FRANCHISE.reducedMul)}</b></div>`}
          ${calc.city.starMul !== 1 ? `<div class="kv"><span class="muted">Город ${calc.city.name}</span><b class="pos">×${numRu(calc.city.starMul)}</b></div>` : ""}
          ${calc.sold ? `<div class="kv"><span class="muted">Повторная продажа здесь</span><b class="neg">×${dec(calc.rep, 2)}</b></div>` : ""}
          <div class="kv fr-total"><span>Получишь</span><b class="gold">${starsText(calc.stars)}</b></div>
          <div class="kv"><span class="muted">Покупатель даёт за сеть ≈</span><b>${money(calc.value)}</b></div>
          <p class="muted">${can ? `Часть этих денег (${money(calc.carry)}) станет стартовым капиталом в новом городе, остальное уйдёт покупателю-управляющему. Полная награда — от ${FRANCHISE.fullPoints} точек.` : `Продажа откроется, когда в сети будет ${FRANCHISE.minPoints}+ точек — ещё ${need}. С ${FRANCHISE.fullPoints} точек награда полная, раньше — ×${FRANCHISE.reducedMul}.`}</p>
          <button class="btn ${can ? "gold" : "ghost"}" data-action="open-frsell" ${can ? "" : "disabled"}>🤝 Продать сеть…</button>
        </div>
        <div class="menu-grid three">
          <button class="menu-btn" data-action="open-frperks"><span>🌟</span>Перки</button>
          <button class="menu-btn" data-action="open-frcities"><span>🗺️</span>Города</button>
          <button class="menu-btn" data-action="open-frrecords"><span>🏆</span>Рекорды</button>
        </div>
        ${fr.stars ? `<p class="note">У тебя ${starsText(fr.stars)} — потрать на постоянные бонусы в «Перках».</p>` : ""}
      </section>
      ${bar(backBtn())}`;
  },

  // ===== Продажа: куда переехать, что потеряешь и что останется =====
  frsell() {
    const calc = frCalc(), dests = frDestinations(), sel = state.frSel && dests.some((c) => c.id === state.frSel) ? state.frSel : frDefaultDest();
    const selC = cityById(sel), next = frNextCity(), opens = next && !frUnlocked().includes(next.id);
    const fr = state.fr;
    return `
      <section class="screen">
        <p class="step">Продажа сети</p>
        <h2>🤝 Продать сеть?</h2>
        <div class="hud two">
          <div><small>Получишь</small><b class="gold">+${starsText(calc.stars)}</b></div>
          <div><small>В оборот города</small><b>${money(calc.carry)}</b></div>
        </div>
        ${state.frAsk ? `<div class="panel fr-ask"><p><b>Продать сеть из ${calc.g.points} точек и переехать: ${selC.icon} ${selC.name}?</b></p><p class="muted">Это нельзя отменить. Всё из списка «Что потеряешь» исчезнет.</p></div>` : ""}
        <div class="panel">
          <h3>Куда дальше?</h3>
          <div class="fr-cities">
            ${CITIES.map((c) => {
              const open = dests.some((d) => d.id === c.id), isNext = open && !frUnlocked().includes(c.id);
              return `<button class="fr-city ${sel === c.id ? "active" : ""} ${open ? "" : "locked"}" data-action="fr-pick-city" data-id="${c.id}" ${open ? "" : "disabled"}>
                <span>${open ? c.icon : "🔒"}</span><b>${c.name}</b><small>${isNext ? "новый!" : open ? (c.id === curCity().id ? "здесь" : "пройден") : "закрыт"}</small></button>`; }).join("")}
          </div>
          <p>${selC.blurb}</p>
          <div class="chips">${cityChips(selC)}</div>
          <p class="muted">🌦️ ${selC.climate}</p>
          ${selC.cash ? `<p class="muted">💼 Инвесторы вкладываются в новый город: +${money(selC.cash)} к стартовым деньгам.</p>` : ""}
          ${opens ? `<p class="note">🔓 Эта продажа открывает город «${next.name}».</p>` : ""}
        </div>
        <div class="panel fr-lose">
          <h3>⚠️ Что потеряешь</h3>
          <ul class="fr-list"><li>💰 деньги, налоговая копилка, долги</li><li>🎖️ уровень кофейни (начнёшь заново${frFx("startLvl") ? `, но с ${1 + frFx("startLvl")}-го` : ""})</li><li>🏙️ все ${calc.g.points} ${plural(calc.g.points, "точка", "точки", "точек")} и управляющие</li><li>🛠️ улучшения, декор, меню и цены, цели этого круга</li></ul>
        </div>
        <div class="panel fr-keep">
          <h3>✅ Что останется</h3>
          <ul class="fr-list"><li>⭐ звёзды и перки (${starsText(fr.stars + calc.stars)} после продажи)</li><li>📖 альбом гостей: дружба, бонусы и награды</li><li>✨ зёрна и купленная косметика</li><li>🏆 рекорды и статистика</li></ul>
        </div>
      </section>
      ${bar(state.frAsk
        ? `<button class="btn ghost" data-action="fr-cancel-sell">Отмена</button><button class="btn gold" data-action="fr-sell">✅ Да, продать</button>`
        : `<button class="btn ghost" data-action="open-franchise">← Назад</button><button class="btn gold" data-action="fr-ask-sell">Продать за +${calc.stars} ⭐</button>`)}`;
  },

  // ===== Дерево перков =====
  frperks() {
    const tab = PERK_BRANCHES.some((b) => b.id === state.frTab) ? state.frTab : "money", fr = state.fr;
    const list = FRANCHISE_PERKS.filter((p) => p.branch === tab);
    const spent = FRANCHISE_PERKS.reduce((s, p) => s + p.costs.slice(0, perkLvl(p.id)).reduce((a, b) => a + b, 0), 0);
    return `
      <section class="screen">
        <p class="step">Франшиза</p>
        <h2>🌟 Перки</h2>
        <div class="hud two"><div><small>Свободно ${FRANCHISE.icon}</small><b class="gold">${fmt(fr.stars)}</b></div><div><small>Потрачено</small><b>${fmt(spent)}</b></div></div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="fr-tabs">${PERK_BRANCHES.map((b) => {
          const n = FRANCHISE_PERKS.filter((p) => p.branch === b.id).reduce((s, p) => s + perkLvl(p.id), 0), tot = FRANCHISE_PERKS.filter((p) => p.branch === b.id).reduce((s, p) => s + p.costs.length, 0);
          return `<button class="fr-tab ${tab === b.id ? "active" : ""}" data-action="fr-tab" data-id="${b.id}"><span>${b.icon}</span><b>${b.name}</b><small>${n}/${tot}</small></button>`; }).join("")}</div>
        ${list.map((p) => {
          const lvl = perkLvl(p.id), max = p.costs.length, cost = p.costs[lvl], done = lvl >= max, poor = !done && cost > fr.stars;
          return `<div class="up fr-perk ${done ? "done" : ""}">
            <div class="up-head"><span class="opt-ico">${p.icon}</span>
              <div class="opt-body"><b>${p.name}</b>
                <span class="muted">${lvl ? `Сейчас: ${p.text(p.per * lvl)}` : "Не куплено"}</span>
                ${done ? `<span class="cost">✅ Максимум</span>` : `<span class="cost">Дальше: ${p.text(p.per * (lvl + 1))}</span>`}
                <span class="pips">${p.costs.map((_, i) => `<i class="${i < lvl ? "on" : ""}"></i>`).join("")}</span>
              </div>
            </div>
            ${done ? "" : `<button class="btn small ${poor ? "ghost" : "primary"}" data-action="fr-perk-buy" data-id="${p.id}" ${poor ? "disabled" : ""}>${lvl ? "Улучшить" : "Купить"} · ${cost} ${FRANCHISE.icon}</button>`}
          </div>`; }).join("")}
        <p class="muted">Перки действуют во всех городах и на всех следующих кругах. Звёзды дают за продажу сети.</p>
      </section>
      ${bar(`<button class="btn ghost" data-action="fr-perks-back">${state.frFrom === "setup" ? "← К подготовке" : "← К франшизе"}</button>`)}`;
  },

  // ===== Города =====
  frcities() {
    const cur = curCity();
    return `
      <section class="screen">
        <p class="step">Франшиза</p>
        <h2>🗺️ Города</h2>
        <p class="muted">Каждый следующий город открывается продажей сети в предыдущем. Вернуться в пройденный город можно, когда продаёшь сеть.</p>
        ${CITIES.map((c) => {
          const open = frUnlocked().includes(c.id), sold = state.fr.sold?.[c.id] || 0, gs = cityGuestsOf(c);
          return `<div class="panel fr-citycard ${c.id === cur.id ? "current" : ""} ${open ? "" : "locked"}">
            <div class="kv"><h3>${open ? c.icon : "🔒"} ${c.name}</h3><span class="muted">${c.id === cur.id ? "ты здесь" : open ? `продаж: ${sold}` : "закрыт"}</span></div>
            <p class="muted">${c.blurb}</p>
            <div class="chips">${cityChips(c)}</div>
            <p class="muted">🌦️ ${c.climate}</p>
            ${open ? `<p class="muted">🏙️ ${DISTRICTS.map((d) => (c.districts?.[d.id]?.short || DIST_BASE.find((x) => x.id === d.id).short)).join(" · ")}</p>` : ""}
            ${gs.length ? `<div class="kv"><span>📖 Гости города</span><b>${cityFriends(c)} / ${gs.length}</b></div>` : ""}
            ${c.starMul !== 1 ? `<div class="kv"><span class="muted">Звёзды за продажу здесь</span><b class="pos">×${numRu(c.starMul)}</b></div>` : ""}
          </div>`; }).join("")}
      </section>
      ${bar(`<button class="btn ghost" data-action="open-franchise">← К франшизе</button>`)}`;
  },

  // ===== Таблица рекордов =====
  frrecords() {
    const fr = state.fr, rec = frNoteRecords(), cn = (r) => (r?.city ? ` · ${cityById(r.city).icon} ${cityById(r.city).name}` : "");
    const row = (icon, name, val, sub = "") => `<div class="kv fr-rec"><span>${icon} ${name}${sub ? `<small class="muted"> ${sub}</small>` : ""}</span><b class="${val === "—" ? "muted" : "gold"}">${val}</b></div>`;
    return `
      <section class="screen">
        <p class="step">Франшиза</p>
        <h2>🏆 Рекорды</h2>
        ${passFramePick()}
        <div class="panel ${state.recFrame ? "rec-frame" : ""}" data-rec="${esc(state.recFrame || "")}">
          ${row("⭐", "Звёзд заработано всего", fmt(fr.total))}
          ${row("💰", "Лучшая выручка за день", rec.dayRev ? money(rec.dayRev.v) : "—", cn(rec.dayRev))}
          ${row("🔥", "Рекорд комбо в часе пик", rec.combo ? `×${rec.combo.v}` : "—", cn(rec.combo))}
          ${row("🏁", "Быстрее всех до 6 точек", rec.fast6 ? daysWord(rec.fast6.v) : "—", cn(rec.fast6))}
          ${row("☕", "Чашек за день", rec.cups ? fmt(rec.cups.v) : "—", cn(rec.cups))}
          ${row("🏙️", "Точек в сети", rec.points ? fmt(rec.points.v) : "—", cn(rec.points))}
          ${row("📈", "Выручка сети за месяц", rec.netRev ? money(rec.netRev.v) : "—", cn(rec.netRev))}
          ${row("🎖️", "Высший уровень", rec.level ? fmt(rec.level.v) : "—", cn(rec.level))}
          ${row("🔄", "Кругов пройдено", fmt(fr.circles))}
        </div>
        ${(fr.hist || []).length ? `<div class="panel"><h3>🤝 Продажи сетей</h3>
          ${[...fr.hist].reverse().slice(0, 6).map((h) => `<div class="kv"><span>${cityById(h.city).icon} ${cityById(h.city).name}<small class="muted"> · ${daysWord(h.days)} · ${h.points} точ.</small></span><b class="gold">+${h.stars} ⭐</b></div>`).join("")}</div>` : ""}
        ${Soc.online ? `<button class="btn small ghost" data-action="open-friends">👥 Таблица друзей</button>` : `<p class="muted">Рекорды хранятся на этом устройстве. Таблица с друзьями из Telegram — скоро.</p>`}
      </section>
      ${bar(frCanSell() || fr.circles ? `<button class="btn ghost" data-action="open-franchise">← К франшизе</button>` : backBtn())}`;
  },
};

// Альбом: гости новых городов (дополнительные разделы)
function albumCitySections() {
  const open = CITIES.filter((c) => c.id !== "almaty" && frUnlocked().includes(c.id));
  const locked = CITIES.length - 1 - open.length;
  return open.map((c) => { const gs = cityGuestsOf(c); return `
      <div class="panel"><div class="kv"><h3>${c.icon} Гости: ${c.name}</h3><span class="muted">${cityFriends(c)} / ${gs.length}</span></div>
        <p class="muted">Приходят только в ${c.name}. В счёт наград альбома не идут, но их бонус остаётся навсегда${curCity().id === c.id ? "" : " — даже в других городах"}.</p></div>
      <div class="alb-grid" data-frame="${esc(state.frame || "")}">${gs.map(albumCard).join("")}</div>`; }).join("")
    + (locked > 0 ? `<p class="muted">🔒 Новые города откроются продажей сети — у каждого свои постоянные гости.</p>` : "");
}

const frActions = {
  "open-franchise": () => { window.scrollTo(0, 0); go({ screen: "franchise", toast: "", frAsk: false }); },
  "open-frperks": () => { window.scrollTo(0, 0); go({ screen: "frperks", toast: "" }); },
  "open-frperks-setup": () => { window.scrollTo(0, 0); go({ screen: "frperks", frFrom: "setup", toast: "" }); },
  "fr-perks-back": () => { window.scrollTo(0, 0); state.frFrom === "setup" ? go({ screen: "setup", frFrom: "", toast: "" }) : go({ screen: "franchise", toast: "" }); },
  "open-frcities": () => { window.scrollTo(0, 0); go({ screen: "frcities", toast: "" }); },
  "open-frrecords": () => { window.scrollTo(0, 0); go({ screen: "frrecords", toast: "" }); },
  "open-frsell": () => { if (!frCanSell()) return; window.scrollTo(0, 0); go({ screen: "frsell", frAsk: false, frSel: frDefaultDest() }); },
  "fr-tab": (el) => { haptic(); keepScroll({ frTab: el.dataset.id }); },
  "fr-perk-buy": (el) => {
    const p = perkById(el.dataset.id);
    if (!buyPerk(p.id)) { notify("error"); return; }
    notify("success"); Sound.good();
    keepScroll({ toast: `${p.icon} «${p.name}» — уровень ${perkLvl(p.id)}: ${p.text(p.per * perkLvl(p.id))}.` });
  },
  "fr-pick-city": (el) => { haptic(); keepScroll({ frSel: el.dataset.id, frAsk: false }); },
  "fr-ask-sell": () => { haptic("medium"); keepScroll({ frAsk: true }); },
  "fr-cancel-sell": () => keepScroll({ frAsk: false }),
  "fr-sell": () => franchiseSell(state.frSel),
  // банкротство: начать заново, не теряя звёзды, перки, альбом и зёрна
  "restart-keep": () => {
    const fr = { ...state.fr, last: null, hist: [...(state.fr.hist || []), { city: curCity().id, days: state.dayNum, points: pointCount(), rev: 0, level: curLevel(), rating: 0, stars: 0, bankrupt: true }].slice(-20) };
    frNoteRecords(fr.rec);
    newCircle(fr);
  },
};
