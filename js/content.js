// ============================================================
//  Aura02 Coffee — свой напиток и достижения (этап 14)
//  Грузится после growth.js. Контент и баланс — MIX / ACHIEVEMENTS в data.js.
//   • state.myDrinks = [{ id, name, base, milk, syrup, top, score }] — принятые в меню сети рецепты (переживают продажу сети).
//     Каждый превращается в позицию MENU_ITEMS (поле my) — меню, час пик и экономика работают с ним как с обычным напитком.
//   • state.ach = { id достижения: игровой день получения }. Копятся между кругами.
//   • state.seenChains — истории, которые игрок уже видел (во всех кругах): новые выпадают первыми (sim.js).
// ============================================================

// ---------- Свой напиток ----------
const mixPart = (list, id) => MIX[list].find((x) => x.id === id) || MIX[list][0];
const mixClean = (s) => String(s || "").replace(/[<>&"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, MIX.nameMax);
const mixDraft = () => ({ base: "esp", milk: "cow", syrup: "none", top: "none", name: "", ...(state.mixSel || {}) });
const mixKey = (r) => [r.base, r.milk, r.syrup, r.top].join("+");
const mixList = () => state.myDrinks || [];
const mixOpen = () => curLevel() >= MIX.level || mixList().length > 0;

// Оценка рецепта 1…10 и разбор: что помогло и что помешало
function mixScore(r, cityId = curCity().id) {
  const parts = [mixPart("milks", r.milk), mixPart("syrups", r.syrup), mixPart("toppings", r.top)];
  const ids = new Set(parts.map((p) => p.id));
  let score = MIX.score, worst = null;
  for (const p of parts) {
    const v = p.like[mixPart("bases", r.base).id] || 0;
    score += v;
    if (v < 0 && (!worst || v < worst.v)) worst = { name: p.name, v };
  }
  for (const pr of MIX.pairs) if (ids.has(pr.a) && ids.has(pr.b)) score += pr.v;
  const city = (MIX.cities[cityId]?.likes || []).filter((x) => ids.has(x)).length;
  score += city;
  return { score: clamp(score, 1, 10), city, worst: worst?.name || "" };
}

function mixItem(d) {
  const b = mixPart("bases", d.base), m = mixPart("milks", d.milk), s = mixPart("syrups", d.syrup), t = mixPart("toppings", d.top);
  return {
    id: d.id, icon: b.icon, name: mixClean(d.name) || "Свой напиток", my: true,
    base: Math.round((b.base + m.add + s.add + t.add) / 50) * 50, g: b.g, ml: m.ml, cup: 1, cons: 70,
    extra: b.extra + m.extra + t.extra, syrup: s.extra, pop: MIX.pop + Math.max(0, (d.score || MIX.pass) - MIX.pass),
  };
}
// MENU_ITEMS = обычные напитки + свои из сохранения
function syncMyDrinks() {
  for (let i = MENU_ITEMS.length - 1; i >= 0; i--) if (MENU_ITEMS[i].my) MENU_ITEMS.splice(i, 1);
  for (const d of mixList()) MENU_ITEMS.push(mixItem(d));
}
const mixPrice = (it) => Math.round(it.base * (PRICE_LEVELS[state.choices?.price] || 1) * (curCity().tol || 1) / 50) * 50;

// Дегустация: раз в игровой день. Удачный рецепт сразу встаёт в меню сети.
function mixTaste() {
  const d = mixDraft(), name = mixClean(d.name);
  const fail = (text) => ({ error: text });
  if (!mixOpen()) return fail(`Лаборатория вкуса откроется на ${MIX.level} уровне.`);
  if (!name) return fail("Сначала придумай название.");
  if (state.mixDay === state.dayNum) return fail("Гости уже пробовали сегодня. Приходи после следующего дня.");
  if (mixList().some((x) => mixKey(x) === mixKey(d))) return fail("Такой рецепт уже в меню.");
  if (mixList().length >= MIX.slots) return fail(`В меню помещается ${MIX.slots} своих напитка — убери один.`);
  if (state.cash < MIX.cost) return fail("Не хватает денег на продукты.");
  state.cash -= MIX.cost;
  state.ledger = { ...state.ledger, style: (state.ledger.style || 0) + MIX.cost };
  state.mixDay = state.dayNum;
  const res = mixScore(d);
  const ok = res.score >= MIX.pass;
  const mood = ok ? "good" : res.score >= 5 ? "mid" : "bad";
  const seed = [...mixKey(d)].reduce((s, c) => s + c.charCodeAt(0), 0);
  const guests = [0, 1, 2].map((i) => ({ who: MIX.tasters[(seed + i * 3) % MIX.tasters.length], say: MIX.says[mood][(seed + i) % MIX.says[mood].length] }));
  state.mixRes = { name, score: res.score, ok, city: res.city, worst: res.worst, guests };
  if (ok) {
    state.mixSeq = (state.mixSeq || 0) + 1;
    const drink = { id: "my" + state.mixSeq, name, base: d.base, milk: d.milk, syrup: d.syrup, top: d.top, score: res.score };
    state.myDrinks = [...mixList(), drink];
    state.mixBest = Math.max(state.mixBest || 0, res.score);
    syncMyDrinks();
    const it = MENU_ITEMS.find((x) => x.id === drink.id);
    state.menu = { ...menuOf(), [drink.id]: { on: true, price: mixPrice(it) } };
    state.mixSel = { ...d, name: "" };
    addXp(MIX.xp, { nosave: true });
    addBeans(MIX.beans);
  }
  return state.mixRes;
}
function mixRemove(id) {
  const menu = { ...menuOf() };
  if (menu[id]?.on && Object.values(menu).filter((x) => x.on).length <= 1) return false;
  delete menu[id];
  state.menu = menu;
  state.myDrinks = mixList().filter((x) => x.id !== id);
  syncMyDrinks();
  return true;
}

// ---------- Достижения ----------
function achStats() {
  const regs = state.regs || {};
  const friend = (r) => (regs[r.id]?.fr || 0) >= GUESTS.friendMax;
  const team = state.team || [];
  const rec = state.fr?.rec || {};
  const last = (state.ratings || []).slice(-7);
  const cityFr = Object.fromEntries(CITIES.map((c) => [c.id, REGULARS.filter((r) => r.city === c.id && friend(r)).length]));
  const cities = new Set([...(state.fr?.hist || []).map((h) => h.city), ...(state.dayNum > 0 ? [curCity().id] : [])]);
  return {
    day: state.dayNum || 0, cups: Math.max(state.bestCups || 0, rec.cups?.v || 0), combo: Math.max(state.bestCombo || 0, rec.combo?.v || 0),
    level: curLevel(), points: pointCount(), cash: state.cash, weekRating: last.length >= 7 ? avgRating(last) : 0,
    met: REGULARS.filter((r) => (regs[r.id]?.n || 0) > 0).length, friends: REGULARS.filter(friend).length, cityFr,
    stories: Object.keys(state.seenChains || {}).length, mix: mixList().length, best: state.mixBest || 0,
    cities: cities.size, city: curCity().id, team: team.length, mood: team.length ? teamMood() : 0,
    decor: Object.values(state.decor || {}).filter(Boolean).length + Object.values(state.cosm || {}).filter(Boolean).length,
    cat: !!state.decor?.cat, hadDebt: !!state.hadDebt, debt: debtTotal(), brother: state.brotherUses || 0, rivalClosed: !!state.rival?.closed,
  };
}
const achGot = (id) => state.ach?.[id] !== undefined;
// silent — засчитать уже выполненное в старом сохранении: без наград и сообщений
function checkAchievements(silent = false) {
  if (!state.choices?.location) return [];
  const g = achStats(), msgs = [];
  for (const a of ACHIEVEMENTS) {
    if (achGot(a.id) || !a.check(g)) continue;
    state.ach = { ...(state.ach || {}), [a.id]: state.dayNum || 0 };
    if (silent) continue;
    addBeans(ACH_BEANS[a.tier]);
    msgs.push(`${a.icon} Достижение «${a.name}» · +${beanText(ACH_BEANS[a.tier])}`);
  }
  return msgs.length > 3 ? [`🎖️ Новые достижения: ${msgs.length} — загляни в «Достижения».`] : msgs;
}

// ---------- Миграция ----------
function migrateContent() {
  migrateRegIds(); // до достижений: они считают гостей по id
  state.myDrinks = (Array.isArray(state.myDrinks) ? state.myDrinks : []).filter((d) => d && /^my\d+$/.test(d.id)).slice(0, MIX.slots)
    .map((d) => ({ ...d, name: mixClean(d.name), score: Number(d.score) || MIX.pass }));
  state.mixSeq = Math.max(state.mixSeq || 0, ...state.myDrinks.map((d) => +d.id.slice(2)));
  state.mixBest = state.mixBest || 0;
  state.mixRes = null;
  const seen = { ...(state.seenChains || {}) };
  for (const id of [...(state.chainsDone || []), ...Object.keys(state.chainDays || {}), ...(state.chain ? [state.chain.id] : [])]) seen[id] = true;
  state.seenChains = seen;
  state.ach = state.ach && typeof state.ach === "object" ? state.ach : {};
  syncMyDrinks();
  if (!state.achVer && (state.dayNum > 0 || state.fr?.circles)) checkAchievements(true);
  state.achVer = 1;
}

// ---------- Экраны ----------
function contentButtons() {
  const got = ACHIEVEMENTS.filter((a) => achGot(a.id)).length;
  return `
    <button class="menu-btn wide ${mixOpen() ? "" : "locked"}" data-action="open-mix">
      <span>${mixOpen() ? "🧪" : "🔒"}</span><div><b>Свой напиток</b><small>${mixOpen() ? `в меню сети ${mixList().length} / ${MIX.slots}${state.mixDay === state.dayNum ? "" : " · гости готовы пробовать"}` : `откроется на ${MIX.level} уровне`}</small></div>
    </button>
    <button class="menu-btn wide" data-action="open-ach"><span>🎖️</span><div><b>Достижения</b><small>${got} / ${ACHIEVEMENTS.length}</small></div></button>`;
}

const mixChips = (title, list, key, sel) => `
  <div class="group"><h3>${title}</h3><div class="mix-chips">
    ${MIX[list].map((x) => `<button class="chip mix-chip ${x.id === sel ? "active" : ""}" data-action="mix-pick" data-key="${key}" data-id="${x.id}" aria-pressed="${x.id === sel}">${x.icon ? x.icon + " " : ""}${x.name}</button>`).join("")}
  </div></div>`;

const contentScreens = {
  mydrink() {
    const d = mixDraft(), it = mixItem({ ...d, id: "draft" }), res = state.mixRes;
    const tried = state.mixDay === state.dayNum;
    return `
      <section class="screen">
        <p class="step">Лаборатория вкуса</p>
        <h2>🧪 Свой напиток</h2>
        ${state.toast ? `<p class="note">${esc(state.toast)}</p>` : ""}
        <p class="muted">Собери рецепт и дай гостям попробовать. Оценка ${MIX.pass}+ из 10 — напиток встаёт в меню всей сети. ${MIX.cities[curCity().id]?.note || ""}</p>
        ${res ? `<div class="panel mix-res ${res.ok ? "ok" : ""}">
          <div class="kv"><h3>«${esc(res.name)}»</h3><b class="${res.ok ? "pos" : "neg"}">${res.score} / 10</b></div>
          ${res.guests.map((g) => `<p><span class="muted">${g.who}:</span> ${g.say}</p>`).join("")}
          <p class="muted">${res.ok ? `✅ В меню сети! +${MIX.xp} XP, +${beanText(MIX.beans)}. Цену можно поменять в «Меню».` : res.worst ? `💡 Гости морщатся: «${res.worst}» не дружит с этой основой.` : "💡 Не хватает яркой пары — попробуй другой сироп или топпинг."}${res.city ? " Местные оценили вкус своего города." : ""}</p>
        </div>` : ""}
        ${mixList().length ? `<div class="panel"><h3>📋 В меню сети</h3>${mixList().map((x) => `
          <div class="mix-row"><div><b>${mixPart("bases", x.base).icon} ${esc(x.name)}</b><small class="muted">${[mixPart("bases", x.base), mixPart("milks", x.milk), mixPart("syrups", x.syrup), mixPart("toppings", x.top)].map((p) => p.name.toLowerCase()).join(", ")} · ${x.score}/10</small></div>
          <button class="btn small ghost" data-action="mix-remove" data-id="${x.id}">Убрать</button></div>`).join("")}</div>` : ""}
        <input id="mixName" class="mix-name" maxlength="${MIX.nameMax}" placeholder="Название напитка" value="${esc(d.name)}" aria-label="Название напитка" />
        ${mixChips("Основа", "bases", "base", d.base)}
        ${mixChips("Молоко", "milks", "milk", d.milk)}
        ${mixChips("Сироп", "syrups", "syrup", d.syrup)}
        ${mixChips("Топпинг", "toppings", "top", d.top)}
        <div class="panel"><div class="kv"><span>Себестоимость</span><b>${money(itemCost(it))}</b></div><div class="kv"><span>Цена в меню</span><b class="gold">${money(mixPrice(it))}</b></div></div>
      </section>
      ${bar(`${backBtn()}<button class="btn primary" data-action="mix-taste" ${tried || state.cash < MIX.cost || mixList().length >= MIX.slots ? "disabled" : ""}>${tried ? "Завтра ещё раз" : mixList().length >= MIX.slots ? "Меню заполнено" : `Попробовать · ${money(MIX.cost)}`}</button>`)}`;
  },
  ach() {
    const got = ACHIEVEMENTS.filter((a) => achGot(a.id)).length;
    const sorted = [...ACHIEVEMENTS].sort((a, b) => achGot(b.id) - achGot(a.id) || a.hidden - b.hidden);
    return `
      <section class="screen">
        <p class="step">Достижения</p>
        <h2>🎖️ ${got} из ${ACHIEVEMENTS.length}</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <p class="muted">За каждое — зёрна ${BEANS.icon}. Часть достижений скрыта, пока не получишь.</p>
        <div class="ach-grid">${sorted.map((a) => {
          const has = achGot(a.id), secret = a.hidden && !has;
          return `<div class="ach t${a.tier} ${has ? "got" : ""}"><span class="ach-medal">${secret ? "❓" : a.icon}</span><b>${secret ? "Секрет" : a.name}</b><small>${secret ? "Узнаешь, когда получишь" : a.desc}</small></div>`;
        }).join("")}</div>
      </section>
      ${bar(backBtn())}`;
  },
};

// Название не должно пропадать, когда экран перерисовывается из-за выбора ингредиента
function mixKeepName() {
  const el = document.getElementById("mixName");
  if (el) state.mixSel = { ...mixDraft(), name: mixClean(el.value) };
}

const contentActions = {
  "open-mix": () => {
    if (!mixOpen()) { Sound.bad(); return keepScroll({ toast: `🧪 Свой напиток откроется на ${MIX.level} уровне.` }); }
    window.scrollTo(0, 0); go({ screen: "mydrink", toast: "", mixRes: null });
  },
  "open-ach": () => { window.scrollTo(0, 0); const msgs = checkAchievements(); go({ screen: "ach", toast: msgs.join("<br/>") }); },
  "mix-pick": (el) => { haptic(); mixKeepName(); keepScroll({ mixSel: { ...mixDraft(), [el.dataset.key]: el.dataset.id }, toast: "" }); },
  "mix-taste": () => {
    mixKeepName();
    const r = mixTaste();
    if (r.error) { notify("error"); return keepScroll({ toast: r.error }); }
    r.ok ? Sound.good() : Sound.bad();
    notify(r.ok ? "success" : "warning");
    const msgs = checkAchievements();
    window.scrollTo(0, 0); go({ screen: "mydrink", toast: msgs.join(" · ") });
  },
  "mix-remove": (el) => { haptic("medium"); mixKeepName(); keepScroll({ mixRes: null, toast: mixRemove(el.dataset.id) ? "" : "Это единственный напиток в меню — сначала включи другой." }); },
};
