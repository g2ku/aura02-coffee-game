// ============================================================
//  Aura02 Coffee — уровень кофейни: опыт, открытия, празднование
//  Грузится после core.js (см. index.html). Баланс и тексты — в data.js (XP, LEVELS).
//
//  Как повесить новую награду на уровень (этапы 2–7):
//    1) добавь в LEVEL_ROWS[i].unlock объект { type, id, ... };
//    2) если у типа есть экран — добавь его в unlockCard() (иконка, название, куда вести);
//    3) закрой нужное место проверкой isUnlocked(type, id) и покажи lockText(type, id).
//  Опыт из нового источника: addXp(XP.что_то, { float: true }).
// ============================================================

const MAX_LEVEL = LEVELS.length;
const curLevel = () => state.level || 1;

// ---------- Что на каком уровне открывается ----------
const UNLOCK_AT = {};
LEVELS.forEach((L) => (L.unlock || []).forEach((u) => { if (u.id) UNLOCK_AT[`${u.type}:${u.id}`] = L.lvl; }));
const unlockLevel = (type, id) => UNLOCK_AT[`${type}:${id}`] || 1;

// Открыто, если хватает уровня — или оно уже у игрока (куплено/включено): ничего не отнимаем
function isUnlocked(type, id) {
  if (type === "drink") { const ev = drinkEvent(id); if (ev) return eventActive(ev); const it = MENU_ITEMS.find((x) => x.id === id); if (it?.pass) return !drinkOff(it); } // сезонный напиток — только во время события или сезона
  if (curLevel() >= unlockLevel(type, id)) return true;
  switch (type) {
    case "drink": return !!state.menu?.[id]?.on;
    case "upgrade": return upLevel(id) > 0;
    case "decor": return !!state.decor?.[id];
    case "theme": return themeOf().id === id;
    case "plan": return state.dayPlan === id;
  }
  return false;
}
const lockText = (type, id) => {
  if (type === "drink" && drinkEvent(id)) return `только во время события «${eventById(drinkEvent(id))?.name}»`;
  const pass = type === "drink" && MENU_ITEMS.find((x) => x.id === id)?.pass; // напиток сезона (этап 13)
  return pass ? `только в «${PASS_THEMES[pass].name}»` : `откроется на ${unlockLevel(type, id)} уровне`;
};

// Карточка открытия: как показать u из LEVELS[i].unlock
function unlockCard(u) {
  const find = (list) => list.find((x) => x.id === u.id) || {};
  switch (u.type) {
    case "drink": { const x = find(MENU_ITEMS); return { icon: drinkIco(x, "inl"), name: x.name, kind: "Напиток — уже в меню", where: "open-menu-price" }; }
    case "plan": { const x = find(DAY_PLANS); return { icon: x.icon, name: x.name, kind: "План дня", where: null }; }
    case "upgrade": { const x = find(UPGRADES); return { icon: upIco(x), name: x.name, kind: "Улучшение", where: "open-upgrades" }; }
    case "decor": { const x = find(DECOR); return { icon: decorIco(x), name: x.name, kind: "Декор", where: "open-style" }; }
    case "theme": { const x = find(THEMES); return { icon: "🎨", name: `Стены: ${x.name}`, kind: "Покраска", where: "open-style" }; }
    case "perk": return { icon: u.icon, name: u.name, kind: u.desc, where: null, perk: true };
    default: return { icon: u.icon || "✨", name: u.name || u.id, kind: u.kind || "Новое", where: u.where || null };
  }
}
const unlockChip = (u) => { const c = unlockCard(u); return `${c.icon} ${c.name}`; };

// Постоянные бонусы уровней
const levelFx = (key) => LEVELS.slice(0, curLevel()).reduce((s, L) => s + (L.unlock || []).reduce((a, u) => a + (u.type === "perk" ? u.fx?.[key] || 0 : 0), 0), 0);

// ---------- Опыт ----------
function levelProgress() {
  const l = curLevel(), xp = state.xp || 0;
  if (l >= MAX_LEVEL) return { level: l, cur: Math.floor(xp - LEVELS[l - 1].xp), need: 0, pct: 100, max: true };
  const base = LEVELS[l - 1].xp, next = LEVELS[l].xp;
  return { level: l, cur: Math.floor(xp - base), need: next - base, pct: clamp((xp - base) / (next - base) * 100, 0, 100), max: false };
}

function levelUpOne() {
  state.level = curLevel() + 1;
  logLevel(state.level);
  if (typeof socPoke === "function") socPoke();
  const L = LEVELS[state.level - 1];
  if (L.beans) addBeans(L.beans); // этап 21: за уровень дают зёрна ✨, а не деньги
  // Новые напитки сразу попадают в меню
  for (const u of L.unlock || []) {
    if (u.type === "drink" && state.menu?.[u.id] && !state.menu[u.id].on) state.menu = { ...state.menu, [u.id]: { ...state.menu[u.id], on: true } };
  }
}

// Начислить опыт. opt.float — показать «+N XP» над сценой, opt.nosave — не сохранять (если вызывающий сохранит сам)
function addXp(n, opt = {}) {
  if (!state.xpVer || !(n > 0)) return;
  n *= 1 + regFx("xpPct") / 100; // бонус дружбы с постоянными гостями
  state.xp = (state.xp || 0) + n;
  if (!opt.noQuest) questEvent("xp", n, { nosave: true });
  let up = 0;
  while (curLevel() < MAX_LEVEL && state.xp >= LEVELS[curLevel()].xp) { levelUpOne(); up++; }
  if (opt.float && Math.round(n) >= 1) { popText(`+${Math.round(n)} XP`, "xp"); Sound.xp(); }
  refreshXpBar();
  if (!opt.nosave) save();
  if (up) { notify("success"); setTimeout(maybeShowLevelUp, 250); }
}

// Опыт за чашки, проданные в уже показанные часы дня (вызывается из render и «Итогов дня»)
function catchUpDayXp() {
  const d = state.day;
  if (!d || !state.xpVer) return;
  const from = d.xpHour || 0, to = Math.min(state.dayShown, d.hours.length);
  if (to <= from) return;
  let cups = 0;
  for (let i = from; i < to; i++) cups += d.hours[i].served;
  d.xpHour = to;
  questEvent("cups", cups, { nosave: true });
  const gain = cups * XP.cup;
  d.xp = { ...(d.xp || {}), cups: (d.xp?.cups || 0) + gain };
  addXp(gain, { float: true });
}

// Конец дня: опыт за день, оценку гостей и рекорд. Один раз на день.
function finishDayXp() {
  const d = state.day;
  if (!d || d.xpDone || !state.xpVer) return;
  catchUpDayXp();
  d.xpDone = true;
  logDay(d);
  frNoteDay(d);
  const rb = (XP.rating.find(([min]) => d.rating >= min) || [0, 0])[1];
  const rec = isRecordDay(d) ? XP.record : 0;
  const net = branchList().length * BRANCH.xpDay; // за каждую работающую точку сети
  d.xp = { ...(d.xp || {}), day: XP.day, rating: rb, record: rec, net };
  addXp(XP.day + rb + rec + net);
  questDayEnd(d);
}
const dayXpTotal = (d) => d.xp ? Object.values(d.xp).reduce((a, b) => a + b, 0) : 0;

// ---------- Миграция старых сохранений ----------
// Этап 21: пороги уровней выросли. Уровень не отнимаем, опыт переносим на новую шкалу (та же доля пути до следующего уровня).
function migrateXpCurve() {
  if (state.xpCurve === 2) return;
  if (state.xpVer !== 1) { if (PLAYING.includes(state.screen)) state.xpCurve = 2; return; } // уровни ещё не считали — migrateXp посчитает сразу по новой шкале
  state.xpCurve = 2;
  const l = curLevel();
  if (!(state.xp > 0) || l < 1) return;
  const old = [0];
  let step = LEVEL_STEPS_V1[LEVEL_STEPS_V1.length - 1];
  for (let i = 1; i < MAX_LEVEL; i++) {
    step = i <= LEVEL_STEPS_V1.length ? LEVEL_STEPS_V1[i - 1] : Math.round(step * LEVEL_GROWTH / 10) * 10;
    old.push(old[i - 1] + step);
  }
  if (l >= MAX_LEVEL) { state.xp = LEVELS[l - 1].xp + Math.max(0, state.xp - old[l - 1]); return; }
  const frac = clamp((state.xp - old[l - 1]) / (old[l] - old[l - 1]), 0, 0.99);
  state.xp = Math.round((LEVELS[l - 1].xp + frac * (LEVELS[l].xp - LEVELS[l - 1].xp)) * 10) / 10;
}

// Уровень по прожитым дням: считаем опыт по истории дней (чашки, оценки), плюс цели и истории.
// Ничего не отнимаем: купленное и включённое остаётся доступным (см. isUnlocked).
function migrateXp() {
  migrateXpCurve();
  if (state.xpVer === 1) { if (!(state.lvlSeen >= 1)) state.lvlSeen = curLevel(); return; } // старое сохранение без lvlSeen не перепоказывает карточки уровней
  if (!PLAYING.includes(state.screen)) return; // ещё в подготовке — уровни включатся при открытии дверей
  if (!(state.dayNum > 0)) { state.xpVer = 1; state.xp = 0; state.level = 1; state.lvlSeen = 1; return; }
  const hist = state.history || [];
  const dayXp = (h) => XP.day + h.served * XP.cup + (XP.rating.find(([min]) => h.rating >= min) || [0, 0])[1];
  const known = hist.reduce((s, h) => s + dayXp(h), 0);
  const avg = hist.length ? known / hist.length : 30;
  let xp = known + Math.max(0, state.dayNum - hist.length) * avg;
  xp += (state.goalsDone || []).length * XP.goal + (state.chainsDone || []).length * XP.chain;
  xp += (state.heroTaps || 0) * XP.tap;
  state.xp = Math.round(xp);
  state.level = 1;
  while (state.level < MAX_LEVEL && state.xp >= LEVELS[state.level].xp) state.level++;
  state.lvlSeen = state.level;
  state.xpVer = 1;
  state.xpWelcome = true;
  // Старые сохранения до меню: как было
  if (!state.menu) state.menu = Object.fromEntries(MENU_ITEMS.map((it) => [it.id, { on: LEGACY_MENU_ON.includes(it.id), price: Math.round(it.base * (PRICE_LEVELS[state.choices.price] || 1) / 50) * 50 }]));
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
}

// ---------- Полоса опыта ----------
function xpBar() {
  const p = levelProgress();
  const L = LEVELS[p.level - 1];
  return `
    <div class="xp" id="xpBar" ${state.screen === "hub" ? 'data-action="open-levels" role="button"' : ""} aria-label="Уровень кофейни">
      <div class="xp-badge" data-abg="ui_level">${p.level}</div>
      <div class="xp-main">
        <div class="xp-top"><b>${esc(L.title)}</b><span class="muted">${p.max ? `${fmt(state.xp)} XP · максимум` : `${p.cur} / ${p.need} XP`}</span></div>
        <span class="meter xp-meter"><i style="width:${p.pct}%"></i></span>
      </div>
    </div>`;
}
function refreshXpBar() {
  const el = document.getElementById("xpBar");
  if (el) el.outerHTML = xpBar();
}
// Что откроется на ближайшем уровне
function nextUnlockLine() {
  if (curLevel() >= MAX_LEVEL) return "";
  const L = LEVELS[curLevel()];
  const chips = (L.unlock || []).map(unlockChip).join(" · ");
  return `<p class="muted next-unlock" data-action="open-levels"><span>🔓 Уровень ${L.lvl} откроет: ${chips || "новые награды"}</span></p>`;
}

// ---------- Всплывашки над сценой ----------
function popText(text, kind = "xp") {
  const slot = document.querySelector(".scene-slot");
  if (!slot) return;
  slot.querySelectorAll(`.pop-${kind}`).forEach((x) => x.remove()); // быстрые тапы: новая цифра заменяет прежнюю, а не ложится поверх
  const el = document.createElement("span");
  el.className = `pop pop-${kind}`;
  el.textContent = text;
  el.style.left = { money: 10, xp: 36, note: 30 }[kind] + Math.random() * 6 + "%"; // у денег и опыта свои места
  el.style.top = (kind === "note" ? 10 : 24) + Math.random() * 8 + "%";
  slot.appendChild(el);
  setTimeout(() => el.remove(), 1900);
}
// Монетки летят со сцены (или из нажатой кнопки — from) в счётчик денег
function flyCoins(n = 3, from = null) {
  const src = from || document.querySelector(".scene-slot"), target = document.querySelector(".hl-cash, #dayRev, .hud b.gold");
  if (!src || !target || !document.body.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = from?.rect || src.getBoundingClientRect(), b = target.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const c = document.createElement("span");
    c.className = "coin-fly";
    const x0 = a.left + a.width * (from ? 0.5 : 0.36) + (Math.random() - 0.5) * 34, y0 = a.top + a.height * 0.5;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    c.style.left = x0 + "px"; c.style.top = y0 + "px";
    document.body.appendChild(c);
    c.animate([
      { transform: "translate(0,0) scale(.7)", opacity: 0 },
      { transform: `translate(${(Math.random() - 0.5) * 44}px,-30px) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x1 - x0}px,${y1 - y0}px) scale(.55)`, opacity: 0.9 },
    ], { duration: 700 + Math.random() * 200, delay: i * 70, easing: "cubic-bezier(.4,0,.6,1)", fill: "both" }).onfinish = () => { c.remove(); target.classList.remove("bump-num"); void target.offsetWidth; target.classList.add("bump-num"); };
  }
}
let serveCount = 0;
function serveFx() { if (++serveCount % 4 === 0) flyCoins(1); }

// Сумма «накручивается»: у элемента data-count="ключ" data-v="число" — если значение выросло с прошлой отрисовки, считаем от старого к новому за 0,6 с
const CountUp = { last: {} };
function countUps() {
  document.querySelectorAll("[data-count]").forEach((el) => {
    const key = el.dataset.count, to = +el.dataset.v, from = CountUp.last[key];
    CountUp.last[key] = to;
    if (!(to > from) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now(), show = el.dataset.short ? moneyTile : money;
    const step = (now) => {
      if (!el.isConnected || +el.dataset.v !== to) return;
      const k = Math.min(1, (now - t0) / 600);
      el.textContent = show(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = show(from);
    requestAnimationFrame(step);
    setTimeout(() => { if (el.isConnected && +el.dataset.v === to) el.textContent = show(to); }, 700); // если кадры не идут (вкладка в фоне)
  });
}

// ---------- Экран «Новый уровень!» ----------
const LevelFx = { open: false, raf: 0, el: null, played: false }; // played — уже проверяли уровни после запуска игры

function maybeShowLevelUp() {
  // этап 21: посреди рабочего дня окно не всплывает — все уровни за день покажем одним окном после него
  if (LevelFx.open || RegFx.open || !state.xpVer || !PLAYING.includes(state.screen) || state.screen === "day") return;
  if (state.xpWelcome) return showLevelCard(curLevel(), true);
  // этап 23: в первый день — не больше одного окна: ждём главного экрана, чтобы собрать все уровни в одно
  if (state.dayNum <= 1 && (state.screen !== "hub" || state.lvlDay1)) return;
  const seen = state.lvlSeen || curLevel();
  const back = !LevelFx.played; LevelFx.played = true; // первая проверка после запуска — игрок вернулся после перерыва
  if (curLevel() - seen >= 2) return showLevelCard(curLevel(), false, seen, back); // накопилось несколько уровней — одно окно
  if (seen < curLevel()) showLevelCard(seen + 1);
}

// n — показываемый уровень; since — последний виденный (тогда это сводка «+N уровней» за уровни since+1 … n)
function showLevelCard(n, welcome = false, since = 0, back = false) {
  const L = LEVELS[n - 1];
  const rows = since ? LEVELS.slice(since, n) : [L];
  const cards = rows.flatMap((x) => x.unlock || []).map(unlockCard);
  const beans = rows.reduce((s, x) => s + (x.beans || 0), 0);
  const hero = cards.find((c) => !c.perk) || cards[0];
  const rest = cards.filter((c) => c !== hero);
  const added = n - since;
  const el = document.createElement("div");
  el.className = "lvl-overlay";
  const bg = Assets.url("scene_c_" + (typeof scene !== "undefined" && scene.isC() ? scene.stageC() : n >= 15 ? 4 : n >= 10 ? 3 : n >= 5 ? 2 : 1));
  el.innerHTML = `
    ${bg ? `<div class="lvl-bg" style="background-image:url('${bg}')"></div>` : ""}
    <canvas class="lvl-confetti"></canvas>
    <div class="lvl-card" role="dialog" aria-label="Новый уровень">
      <div class="lvl-kicker">${welcome ? "Теперь у кофейни есть уровни" : since ? (back ? "Пока тебя не было" : "Сразу несколько уровней!") : "Новый уровень!"}</div>
      <div class="lvl-num" data-abg="ui_level">${n}</div>
      <h2>${since ? `+${added} ${plural(added, "уровень", "уровня", "уровней")}` : esc(L.title)}</h2>
      <p class="muted">${welcome ? "Мы посчитали твой путь: дни работы, цели и истории. Всё, что ты уже купил и включил, осталось с тобой." : since ? `Теперь ты — «${esc(L.title)}».` : esc(L.text)}</p>
      ${!welcome && beans ? `<div class="lvl-reward">Награда: +${beans} ${beanIco()}</div>` : ""}
      ${!welcome && hero ? `<div class="lvl-hero"><span class="lvl-hero-ico">${hero.icon}</span><b>${esc(hero.name)}</b><small class="muted">${esc(hero.kind)}</small></div>` : ""}
      ${!welcome && rest.length ? `<div class="lvl-more">${rest.map((c, i) => `
        <span class="lvl-chip ${i < 3 ? "" : "extra"}" style="animation-delay:${0.4 + Math.min(i, 8) * 0.07}s"><span class="ico">${c.icon}</span>${esc(c.name)}</span>`).join("")}</div>
        ${rest.length > 3 ? `<button class="lvl-all" data-all>Показать ещё ${rest.length - 3}</button>` : ""}` : ""}
      <div class="lvl-btns"><button class="btn primary" data-close>${welcome ? "Отлично" : "Дальше"}</button></div>
    </div>`;
  document.body.appendChild(el);
  LevelFx.open = true; LevelFx.el = el;
  if (state.dayNum <= 1 && !welcome) state.lvlDay1 = true;
  notify("success"); haptic("heavy");
  if (!welcome) Sound.levelUp();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) startConfetti(el.querySelector("canvas"));
  el.addEventListener("click", (e) => {
    Sound.unlock();
    const all = e.target.closest("[data-all]");
    if (all) { el.querySelector(".lvl-more").classList.add("all"); all.remove(); return; }
    if (!e.target.closest("[data-close]")) return;
    closeLevelCard(n, welcome);
  });
}

function closeLevelCard(n, welcome) {
  cancelAnimationFrame(LevelFx.raf);
  LevelFx.el?.remove();
  LevelFx.open = false; LevelFx.el = null;
  if (welcome) state.xpWelcome = false;
  else state.lvlSeen = Math.max(state.lvlSeen || 1, n);
  save();
  if (state.screen === "hub") render(); // обновить замочки на главном экране
  setTimeout(maybeShowLevelUp, 200); // если накопился ещё уровень — покажем следующий
}

function startConfetti(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = (canvas.width = Math.round(innerWidth * dpr)), H = (canvas.height = Math.round(innerHeight * dpr));
  const ctx = canvas.getContext("2d");
  const colors = ["#f0c766", "#d4a373", "#c96f4a", "#8fae7e", "#fffaf3", "#e8a06a"]; // палитра стиля C
  const pick = () => colors[(Math.random() * colors.length) | 0];
  const parts = [];
  // салют из двух нижних углов + дождь сверху
  for (let i = 0; i < 90; i++) {
    const left = i % 2 === 0, ang = (left ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.7, sp = (9 + Math.random() * 9) * dpr;
    parts.push({ x: left ? 0 : W, y: H, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 0.3 * dpr, s: (5 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: pick(), round: Math.random() < 0.3 });
  }
  for (let i = 0; i < 70; i++) parts.push({ x: Math.random() * W, y: -Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 2 * dpr, vy: (2 + Math.random() * 3) * dpr, g: 0.02 * dpr, s: (5 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: pick(), round: Math.random() < 0.3 });
  let t0 = 0;
  const frame = (ts) => {
    t0 = t0 || ts;
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of parts) {
      p.vx *= 0.995; p.vy += p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      if (p.y > H + 20) continue;
      alive++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (alive && ts - t0 < 7000) LevelFx.raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, W, H);
  };
  LevelFx.raf = requestAnimationFrame(frame);
}
