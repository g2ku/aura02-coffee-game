// ============================================================
//  Aura02 Coffee — рендер, сцена, действия игрока, запуск
//  Файлы грузятся по порядку: core → sim → ui → main (см. index.html)
// ============================================================

// ---------- Рендер ----------
let dayTimer = null;
// Причина рядом с неактивной кнопкой: у кнопки data-why="…" — после отрисовки подпись ставится под ней (этап 18.5, №11)
function addWhy() {
  app.querySelectorAll("button[disabled][data-why]").forEach((b) => {
    if (!b.dataset.why || b.nextElementSibling?.classList.contains("why")) return;
    const s = document.createElement("small"); s.className = "why"; s.textContent = b.dataset.why; b.after(s);
  });
}
// Типографика текста на экране: неразрывный пробел перед тире и ₸, настоящий минус вместо дефиса перед числом (этап 18.5)
function typoPass(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue; if (!t || !/[—₸]|-\d/.test(t)) continue;
    const r = t.replace(/ —/g, "\u00a0—").replace(/(\d) ₸/g, "$1\u00a0₸").replace(/(^|[\s(«])-(?=\d)/g, "$1−");
    if (r !== t) n.nodeValue = r;
  }
}
// Панель вкладок: у экранов с вкладками кнопка «← На главную» не нужна (её роль у вкладок и у «Назад» Telegram) — прячем, но оставляем в DOM для BACK_SELECTOR
function tabsLayout() {
  const on = !!tabOfScreen();
  app.classList.toggle("has-tabs", on);
  if (!on) { app.classList.remove("no-bar"); return; }
  const to = state.screen === "supply" ? "open-menu-price" : tabOfScreen() === "more" && state.screen !== "more" ? "open-more" : ""; // «Назад» ведёт на уровень выше: из «Ещё»-разделов — в «Ещё», со склада — в «Меню»
  const from = BACK_MEMO_SCREENS.includes(state.screen) ? BACK_ACTION[backMemo[state.screen]] : "";
  app.querySelectorAll(".bar").forEach((b) => {
    const btns = b.querySelectorAll("button");
    if (btns.length === 1 && btns[0].dataset.action === "to-hub") {
      if (from || to) btns[0].dataset.action = from || to;
      if (from) btns[0].textContent = "← Назад";
      b.classList.add("back-only");
    }
  });
  app.classList.toggle("no-bar", !app.querySelector(".bar:not(.back-only)"));
}
let lastScreen = null;
// Этап 22: откуда открыт экран — «Назад» возвращает туда же
const BACK_MEMO_SCREENS = ["franchise", "mydrink", "levels"];
const BACK_ACTION = { hub: "to-hub", more: "open-more", network: "open-network", finance: "open-finance", price: "open-menu-price" };
const backMemo = {};
let lastDecisionScrolled = -1;
function render() {
  clearTimeout(dayTimer);
  syncCity();
  syncMyDrinks();
  app.classList.toggle("no-anim", state.screen === lastScreen && state.screen !== "story");
  if (lastScreen && lastScreen !== state.screen && BACK_ACTION[lastScreen]) backMemo[state.screen] = lastScreen;
  lastScreen = state.screen;
  logScreen();
  if (state.screen === "day") preparePeak();
  if (state.screen === "hub") { questTick(); socClaim(); }
  const sheetTop = document.querySelector(".dcard.sheet")?.scrollTop || 0; // шторка района не прыгает вверх при выборе внутри неё
  app.innerHTML = (screens[state.screen] || screens.intro)() + tabBar();
  preloadFirst();
  if (sheetTop) { const sh = document.querySelector(".dcard.sheet"); if (sh) sh.scrollTop = sheetTop; }
  tabsLayout();
  if (state.screen === "name") {
    document.getElementById("nameInput").addEventListener("keydown", (e) => e.key === "Enter" && actions["confirm-name"]());
  }
  addWhy();
  typoPass(app);
  countUps();
  setupScene();
  syncAmbient();
  updateBackButton();
  if (state.screen === "day") { catchUpDayXp(); regularTick(); }
  craftTimerSync();
  maybeShowLevelUp();
  netWelcomeToast();
  maybeShowChest();
  if (state.screen === "day" && decisionWaiting(state.day) && lastDecisionScrolled !== state.dayNum) {
    lastDecisionScrolled = state.dayNum;
    notify("warning");
    Sound.alert();
    setTimeout(() => document.querySelector(".decision")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }
  if (state.screen === "day" && state.dayShown < state.day.hours.length && !decisionWaiting(state.day) && !craftWaiting(state.day) && !state.day.peak && state.firstGuest !== "wait") {
    const tick = () => {
      if (LevelFx.open || RegFx.open) { dayTimer = setTimeout(tick, 300); return; } // пока открыт экран уровня или диалог гостя — день на паузе
      const h = state.day.hours[state.dayShown];
      scene.configure({ broken: h.events.some((e) => e.startsWith("🔧")) });
      scene.spawn(h.served, h.lost, HOUR_MS * 0.9, h.revenue);
      h.events.forEach((e, i) => setTimeout(() => scene.floatText(e.split(" ")[0], 200 + i * 20, 60, "#f6ece2"), 200 + i * 300));
      go({ dayShown: state.dayShown + 1 });
    };
    dayTimer = setTimeout(tick, state.dayShown === 0 ? 400 : HOUR_MS);
  }
}

// Тихий шум кофейни — только там, где видно кофейню (этап 20)
const AMBIENT_SCREENS = ["hub", "day", "style", "summary"];
function syncAmbient() { Sound.ambient(state.ambient !== false && !document.hidden && AMBIENT_SCREENS.includes(state.screen)); }

// ---------- Системная кнопка «Назад» в Telegram ----------
const BACK_SELECTOR = '.bar [data-action="to-hub"], .bar [data-action="open-quests"], .bar [data-action="open-finance"], .bar [data-action="setup-back"], .bar [data-action="back-choose"], .bar [data-action="summary-back"], .bar [data-action="open-network"], .bar [data-action="open-franchise"], .bar [data-action="fr-perks-back"], .bar [data-action="open-more"], .bar [data-action="open-reports"], .bar [data-action="open-menu-price"]';
const tgBack = tg?.BackButton && tg.isVersionAtLeast?.("6.1") ? tg.BackButton : null;
// Этап 22: сначала закрывается верхнее окно или шторка, потом — на уровень выше
const OVERLAY_CLOSE = ['.day-card [data-card="close"]', '.alb-detail [data-action="album-close"]', ".lvl-overlay [data-close]", ".lvl-overlay [data-claim]", ".sheet-x"];
const topClose = () => OVERLAY_CLOSE.map((q) => [...document.querySelectorAll(q)].pop()).find(Boolean);
const goBack = () => (topClose() || app.querySelector(BACK_SELECTOR))?.click();
tgBack?.onClick(goBack);
function updateBackButton() {
  if (!tgBack) return;
  topClose() || app.querySelector(BACK_SELECTOR) ? tgBack.show() : tgBack.hide();
}
if (tgBack) new MutationObserver(updateBackButton).observe(document.body, { childList: true });

// ---------- Заранее: первый гость, чашка и вид из окна (этап 22) ----------
const FIRST_ASSETS = ["scene_c_1", "st_c_barista", "st_c_drink", "window_day", "window_evening", "guest_1", "guest_1_stand", "guest_2", "guest_2_stand"];
let preloaded = false;
function preloadFirst() {
  if (preloaded || state.dayNum > 0) return;
  preloaded = true;
  FIRST_ASSETS.forEach((k) => Assets.load(k));
}
const firstGuestReady = () => ["guest_1", "guest_1_stand"].every((k) => Assets.state(k) !== "load");
Assets.onChange(() => {
  const box = state.firstGuest === "wait" && state.screen === "day" && document.getElementById("heroBox");
  if (box) box.innerHTML = heroBox(state.day);
});

// ---------- Сцена ----------
const HOUR_MS = 2800; // этап 41: час дня на экране (было 1,1 с — гости мелькали, выдача «за полсекунды»); торопишься — «Перемотать до вечера»
// Час за окном: в рабочем дне — игровой (8:00 → 21:00), на главной — настоящие часы игрока (ночью за окном ночь),
// в «Стиле» — день. В тестовом режиме можно подменить: ?test&hour=18
function sceneHour() {
  const q = TEST_MODE ? /[?&]hour=(\d{1,2}(?:\.\d)?)/.exec(location.search) : null;
  if (q) return +q[1];
  if (state.screen === "day") return OPEN_HOUR + Math.min(state.dayShown, 13);
  if (state.screen === "style" || state.screen === "summary") return 13;
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  return h < 6 ? 22 : Math.max(8, Math.min(h, 21.5));
}
const scene = new CafeScene();
const dayOver = () => !!state.day && state.dayShown >= state.day.hours.length; // 21:00 — смена закончилась
function setupScene() {
  const slot = app.querySelector(".scene-slot");
  if (!slot) return;
  const s = shopStats();
  const furn = state.choices.furniture;
  const wq = TEST_MODE && /[?&]weather=(sun|cloud|rain|snow)/.exec(location.search); // ?test&weather=rain — проверка погоды за окном
  const weatherId = wq ? wq[1] : sceneWeather(state.screen === "day" ? state.day.weather.id : (state.nextWeather || {}).id);
  scene.configure({
    baristas: Math.min(4, s.baristas), machines: 1 + upLevel("machine_up"), pastry: s.pastry.rate > 0,
    plants: furn === "design" ? 2 : furn === "cozy" ? 1 : 0 + (upLevel("terrace") ? 1 : 0),
    lights: furn === "design" || upLevel("terrace") > 0, price: Math.min(...Object.values(menuOf()).filter((m) => m.on).map((m) => m.price)), weather: weatherId || "cloud",
    dim: state.screen === "hub" && !(state.style === "c"),
    theme: ptTheme(), decor: atMain() ? { ...(state.decor || {}), ...cosmDecor(), ...flagDecor(), ...projDecor() } : {},
    event: activeEvent()?.deco || "",
    level: curLevel(), hour: sceneHour(), style: state.style || "",
    interactive: state.screen === "day", frame43: state.screen === "day", upsell: RUSH.upsellChance, upsellIcon: upsellItem(s).icon,
  });
  if (state.screen === "style") { if (scene.mode !== "style") { scene.clear(); scene.mode = "style"; } scene.idle(6); }
  if (state.screen === "hub") { if (scene.mode !== "hub") { scene.clear(); scene.mode = "hub"; } scene.idle(Math.max(4, Math.min(16, (state.pop || 40) / 8))); scene.configure({ broken: false }); }
  if (state.screen === "day") { if (scene.mode !== "day-" + state.dayNum) { scene.clear(); scene.mode = "day-" + state.dayNum; } scene.idle(0); if (dayOver()) scene.closeDay(); }
  if (state.screen === "summary") { if (scene.mode !== "summary") { scene.clear(); scene.mode = "summary"; } scene.idle(7); }
  if (state.screen === "day" && state.firstGuest === "wait") scene.addTutor(); // первый гость быстрого старта ждёт тапа
  scene.attach(slot);
}
scene.onServe = () => { if (state.screen === "day") { Sound.coin(); serveCount % 5 === 2 ? Sound.machine() : serveCount % 5 === 4 && Sound.cash(); serveFx(); } };
scene.onFirst = () => serveFirst();
scene.onEnter = () => state.screen === "day" && Sound.bell();
scene.onSave = (n) => heroAction("save", n);
scene.onUpsell = (n) => heroAction("upsell", n);
scene.onRegular = (id) => regOpen(id);
scene.onRegLeave = (id) => regLeft(id);
scene.onCat = () => { haptic(); Sound.tone("meow", [784, 659], { type: "triangle", vol: 0.05, len: 0.18, gap: 0.1 }); };

function changeStat(key, delta) {
  const b = { ...(state.customBonuses || {}) };
  const next = (b[key] || 0) + delta;
  if (next < CUSTOM.min || next > CUSTOM.max || (delta > 0 && customLeft() < delta)) return;
  haptic();
  if (next === 0) delete b[key]; else b[key] = next;
  const y = window.scrollY;
  go({ customBonuses: b });
  window.scrollTo(0, y);
}

// ---------- Работа за стойкой: тапы по сцене во время дня ----------
// Меняем состояние без полного render(), чтобы не сбивать таймер часов.
function heroAction(kind, n) {
  const d = state.day;
  if (state.screen !== "day" || !d) return;
  if (kind !== "first" && dayOver()) return; // после закрытия продаж нет
  const s = shopStats();
  const plan = DAY_PLANS.find((p) => p.id === d.plan) || DAY_PLANS[0];
  const t = d.totals, L = state.ledger;
  let rev, cogs;
  if (kind === "first") { // первый гость быстрого старта: обычная продажа капучино
    const cup = menuOf().cappuccino;
    n = 1; rev = cup?.price || s.price; cogs = s.cupCost;
    t.served += 1; L.served += 1; d.firstRev = rev;
    questEvent("cups", 1, { nosave: true });
  } else if (kind === "save") {
    n = Math.min(t.lost, Math.max(1, Math.round(n * RUSH.saveShare)));
    if (n <= 0) return;
    rev = n * s.price * (1 + (plan.priceMod || 0) / 100);
    cogs = n * s.cupCost;
    t.served += n; t.lost = Math.max(0, t.lost - n);
    L.served += n; L.lost = Math.max(0, L.lost - n);
    questEvent("saved", n, { nosave: true }); questEvent("cups", n, { nosave: true });
  } else {
    const it = upsellItem(s);
    rev = n * it.price; cogs = n * it.cost;
    if (it.pastry) { t.pastry += n; L.pastry += n; }
    questEvent("upsold", n, { nosave: true });
  }
  questEvent("taps", 1, { nosave: true });
  const profit = rev - cogs, tax = rev * CONFIG.taxRate;
  if (kind !== "first") {
    const h = d.hero || { saved: 0, upsold: 0, profit: 0 };
    d.hero = { saved: h.saved + (kind === "save" ? n : 0), upsold: h.upsold + (kind === "upsell" ? n : 0), profit: h.profit + profit };
  }
  t.revenue += rev; t.cogs += cogs;
  L.revenue += rev; L.cogs += cogs; L.taxAccrued += tax;
  state.cash += profit; state.taxOwed += tax;
  const fee = payFee(rev); // комиссия банка (этап 16)
  addDayFee(d, fee);
  d.handCash = (d.handCash || 0) + profit - fee;
  const hud = document.getElementById("hudCash");
  if (hud) { hud.dataset.v = Math.round(d.cashBefore + d.handCash); hud.textContent = moneyTile(d.cashBefore + d.handCash); countUps(); }
  if (kind !== "first") { // плитки «Продано чашек» и «Выручка» растут сразу, как и касса
    d.handRev = (d.handRev || 0) + rev;
    const revEl = document.getElementById("dayRev"), cups = document.getElementById("dayCups");
    if (revEl) { revEl.dataset.v = Math.round(+revEl.dataset.v + rev); revEl.textContent = money(+revEl.dataset.v); countUps(); }
    if (cups && kind === "save") cups.textContent = +cups.textContent + n;
  }
  d.profit += profit - fee; d.cashAfter += profit - fee; d.tax += tax;
  const last = state.history[state.history.length - 1];
  if (last) { last.served = t.served; last.profit = d.profit; }
  state.bestCups = Math.max(state.bestCups || 0, t.served);
  state.heroTaps = (state.heroTaps || 0) + 1;
  kind === "save" ? haptic("medium") : haptic();
  Sound.coin();
  if (kind === "first") { Sound.cash(); notify("success"); }
  popText(`+${money(kind === "first" ? rev : profit)}`, "money");
  flyCoins(kind === "first" ? 7 : kind === "save" ? 3 : 2);
  d.xp = { ...(d.xp || {}), taps: (d.xp?.taps || 0) + XP.tap };
  addXp(XP.tap, { float: true, nosave: true });
  save();
  const box = document.getElementById("heroBox");
  if (box) box.innerHTML = heroBox(d);
}

// Первый гость: налить капучино тапом (по гостю или кнопкой), после этого день идёт сам
function serveFirst() {
  if (state.screen !== "day" || state.firstGuest !== "wait" || !state.day) return;
  state.firstGuest = "";
  scene.tutorServed();
  Sound.machine();
  heroAction("first", 1);
  state.toast = "";
  render();
}

// ---------- Поделиться ----------
function shareText(text) {
  const link = `https://t.me/share/url?url=${encodeURIComponent(SOCIAL.appLink || CONFIG.shareUrl)}&text=${encodeURIComponent(text)}`;
  haptic();
  const inTelegram = tg?.platform && tg.platform !== "unknown";
  try { if (inTelegram && tg.openTelegramLink) return tg.openTelegramLink(link); } catch (_) {}
  window.open(link, "_blank");
}

const keepScroll = (patch) => { const y = window.scrollY; go(patch); window.scrollTo(0, y); };

// ---------- Действия ----------
const actions = {
  start: () => { state = { ...freshState(), style: state.style, sound: state.sound, vibro: state.vibro, ambient: state.ambient, screen: "choose" }; save(); render(); },
  pick: (el) => {
    haptic(); go({ characterId: el.dataset.id });
    // Показать описание, но не уводить выбранную карточку за верх экрана (этап 18.5)
    const card = document.querySelector(".opt.active"), panel = document.getElementById("charPanel");
    if (!card || !panel) return;
    const needPanel = panel.getBoundingClientRect().bottom - (window.innerHeight - 90), keepCard = card.getBoundingClientRect().top - 70;
    const dy = Math.min(needPanel, keepCard);
    if (dy > 0) window.scrollBy({ top: dy, behavior: "smooth" });
  },
  confirm: () => { haptic("medium"); go({ screen: "name" }); },
  "stat-plus": (el) => changeStat(el.dataset.key, CUSTOM.step),
  "stat-minus": (el) => changeStat(el.dataset.key, -CUSTOM.step),
  "back-choose": () => go({ screen: "choose" }),
  "set-diff": (el) => {
    haptic();
    const input = document.getElementById("nameInput");
    keepScroll({ difficulty: el.dataset.id, name: input ? input.value.trim() : state.name });
  },
  "confirm-name": () => {
    const input = document.getElementById("nameInput");
    const name = input.value.trim();
    if (!name) { input.classList.add("shake"); const hn = document.getElementById("nameHint"); if (hn) { hn.hidden = false; hn.scrollIntoView({ block: "nearest" }); } input.focus(); haptic("heavy"); setTimeout(() => input.classList.remove("shake"), 400); return; }
    go({ name, screen: "story", storyStep: 0 });
  },
  "next-story": () => { haptic(); go({ storyStep: state.storyStep + 1 }); },
  "skip-story": () => go({ storyStep: 999 }),
  "open-setup": () => { notify("success"); window.scrollTo(0, 0); go({ screen: "setup", setupStep: 0 }); },

  "choose-opt": (el) => { haptic(); keepScroll({ choices: { ...state.choices, [el.dataset.group]: el.dataset.id } }); },
  bargain: (el) => {
    const g = el.dataset.group;
    const opt = chosen(g);
    const ok = roll(bargainChance());
    const pct = ok ? randInt(10, 20) : 0;
    notify(ok ? "success" : "error");
    keepScroll({
      bargained: { ...state.bargained, [g]: true },
      discounts: ok ? { ...state.discounts, [opt.id]: pct } : state.discounts,
      bargainMsg: { ...state.bargainMsg, [g]: ok
        ? `✅ Удалось сбить цену на «${opt.name}» на ${pct}%!`
        : `❌ Не уступили. Цена на «${opt.name}» осталась прежней.` },
    });
  },
  investor: () => { const ok = roll(investorChance()); notify(ok ? "success" : "error"); keepScroll({ investor: { tried: true, success: ok } }); },
  "setup-back": () => { window.scrollTo(0, 0); state.setupStep === 0 ? go({ screen: "story" }) : go({ setupStep: state.setupStep - 1 }); },
  "setup-next": () => {
    haptic("medium");
    window.scrollTo(0, 0);
    state.setupStep < SETUP_STEPS.length - 1 ? go({ setupStep: state.setupStep + 1 }) : go({ screen: "summary" });
  },
  "summary-back": () => go({ screen: "setup", setupStep: SETUP_STEPS.length - 1 }),
  "open-doors": () => { openDoors(); },
  "serve-first": () => serveFirst(),

  // --- главный экран ---
  "start-day": () => { notify("success"); Sound.bell(); startDay(); },
  "to-hub": () => { window.scrollTo(0, 0); go({ screen: "hub", toast: "" }); },
  "open-upgrades": () => { window.scrollTo(0, 0); go({ screen: "upgrades", toast: "" }); },
  "open-finance": () => { window.scrollTo(0, 0); go({ screen: "finance", toast: "" }); },
  "open-menu-price": () => { window.scrollTo(0, 0); go({ screen: "price", toast: "" }); },
  "open-reports": () => { window.scrollTo(0, 0); go({ screen: "reports", toast: "" }); },
  "cup-open": (el) => { Sound.click(); keepScroll({ cupSel: state.cupSel === el.dataset.id ? "" : el.dataset.id }); },
  "menu-toggle": (el) => {
    const menu = { ...menuOf() };
    const cur = menu[el.dataset.id];
    if (!isUnlocked("drink", el.dataset.id)) return;
    if (cur.on && Object.values(menu).filter((x) => x.on).length <= 1) return;
    Sound.click();
    menu[el.dataset.id] = { ...cur, on: !cur.on };
    keepScroll({ menu });
  },
  "menu-price": (el) => {
    const menu = { ...menuOf() };
    const cur = menu[el.dataset.id];
    const price = Math.max(MENU_PRICE_STEP * 3, cur.price + MENU_PRICE_STEP * +el.dataset.d);
    Sound.click();
    menu[el.dataset.id] = { ...cur, price };
    keepScroll({ menu });
  },
  "buy-upgrade": (el) => {
    const u = UPGRADES.find((x) => x.id === el.dataset.id);
    const lvl = upLevel(u.id);
    const price = u.levels[lvl];
    if (price > state.cash || upgradeBlocked(u) || !isUnlocked("upgrade", u.id)) return;
    notify("success");
    questEvent("upgrade", 1, { nosave: true });
    keepScroll({
      cash: state.cash - price,
      upgrades: { ...state.upgrades, [u.id]: lvl + 1 },
      ledger: { ...state.ledger, upgrades: state.ledger.upgrades + price },
      toast: `✅ ${u.icon} ${u.name}${u.levels.length > 1 ? ` — уровень ${lvl + 1}` : ""}${u.monthly ? `. Платежи в месяц +${money(u.monthly)}` : ""}`,
    });
  },
  reserve: (el) => {
    const v = Math.min(+el.dataset.v, state.cash);
    if (v <= 0) return;
    haptic();
    moveReserve(v);
    keepScroll({ toast: `🐷 Отложено на налог ${money(v)}` });
  },
  withdraw: (el) => {
    const v = Math.min(+el.dataset.v, state.taxReserve);
    if (v <= 0) return;
    haptic();
    moveReserve(-v);
    keepScroll({ toast: `↩️ Вернул из копилки ${money(v)}` });
  },

  // --- день ---
  "day-skip": () => {
    const d = state.day;
    const craftStop = d.craft && !d.craft.done ? d.craft.hour + 1 : d.hours.length;
    const stop = Math.min(d.decision && !d.decision.result ? d.decision.hour + 1 : d.hours.length, craftStop, nextPeakStop(d));
    go({ dayShown: Math.max(state.dayShown, stop) });
  },
  "peak-start": () => peakStart(),
  "peak-skip": () => peakSkip(),
  "peak-order": (el) => peakOrder(el.dataset.id),
  "peak-continue": () => peakContinue(),
  decide: (el) => applyDecision(+el.dataset.idx),
  "set-plan": (el) => { if (!isUnlocked("plan", el.dataset.id)) return; haptic(); keepScroll({ dayPlan: el.dataset.id }); },
  "take-loan": (el) => takeLoan(el.dataset.id, +el.dataset.amount),
  "loan-sum": (el) => { haptic(); LOAN_PICK[el.dataset.id] = +el.dataset.amount; keepScroll({}); },
  "sell-upgrade": (el) => sellUpgrade(el.dataset.id),
  "open-loans": () => { window.scrollTo(0, 0); go({ screen: "rescue", loanMode: "voluntary", rescueMsg: "" }); },
  repay: (el) => {
    const l = state.loans.find((x) => x.id === el.dataset.id);
    const sum = l.monthly * l.monthsLeft;
    if (state.cash < sum) return;
    notify("success");
    flow("loanOut", sum);
    keepScroll({ cash: state.cash - sum, loans: state.loans.filter((x) => x.id !== l.id), toast: `✅ ${l.icon} ${l.title}: долг закрыт` });
  },
  "go-bankrupt": () => go({ screen: "bankrupt" }),
  "real-news-ok": () => { haptic(); keepScroll({ realNews: null }); },
  "open-settings": () => { window.scrollTo(0, 0); go({ screen: "settings", toast: "", exportShown: false, confirmReset: false }); },
  "toggle-hints": () => keepScroll({ hintsOff: !state.hintsOff }),
  "export-save": () => keepScroll({ exportShown: true }),
  "copy-save": () => {
    const box = document.getElementById("exportBox");
    box.select();
    const done = () => keepScroll({ toast: "📋 Код скопирован. Вставь его на другом устройстве в «Настройках»." });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(box.value).then(done, () => { document.execCommand?.("copy"); done(); });
    else { document.execCommand?.("copy"); done(); }
  },
  "import-save": () => {
    const box = document.getElementById("importBox");
    try {
      state = importCode(box.value);
      migrateStyle(); migrateEcon(); migrateOps(); migrateReal(); migrateReal24(); migrateStage25(); migrateXp(); migrateNet(); migrateQuests(); migrateFr(); migrateLate(); migrateSoc(); migratePass(); migrateContent();
      save(); notify("success"); Sound.good();
      window.scrollTo(0, 0);
      go({ toast: `✅ Прогресс загружен: день ${state.dayNum}, ${money(state.cash)}.` });
    } catch (_) {
      notify("error");
      keepScroll({ toast: "❌ Код не подошёл. Проверь, что скопирован целиком (начинается с AURA02:)." });
    }
  },
  "ask-reset": () => { haptic("heavy"); keepScroll({ confirmReset: true }); },
  "cancel-reset": () => keepScroll({ confirmReset: false }),
  "claim-daily": () => {
    const p = state.dailyPending;
    if (!p) return;
    notify("success"); Sound.good();
    questEvent("daily", 1, { nosave: true });
    keepScroll({ cash: state.cash + p.reward, dailyPending: null, ledger: { ...state.ledger, eventIncome: state.ledger.eventIncome + p.reward },
      toast: `🎁 +${money(p.reward)} за вход. Серия: ${daysWord(p.streak)}.` });
  },
  "open-style": () => { window.scrollTo(0, 0); go({ screen: "style", toast: "" }); },
  "buy-theme": (el) => {
    const t = THEMES.find((x) => x.id === el.dataset.id);
    if (t.id === themeOf().id || t.cost > state.cash || !isUnlocked("theme", t.id)) return;
    Sound.good();
    keepScroll({ theme: t.id, cash: state.cash - t.cost, ledger: { ...state.ledger, style: (state.ledger.style || 0) + t.cost }, toast: `🖌️ Перекрасили стены: «${t.name}».` });
  },
  "buy-decor": (el) => {
    const d = DECOR.find((x) => x.id === el.dataset.id);
    if (state.decor?.[d.id] || d.cost > state.cash || !isUnlocked("decor", d.id)) return;
    Sound.good();
    keepScroll({ decor: { ...(state.decor || {}), [d.id]: true }, cash: state.cash - d.cost, ledger: { ...state.ledger, style: (state.ledger.style || 0) + d.cost }, toast: `${d.icon} ${d.name} — теперь в кофейне!` });
  },
  "rival-scout": () => {
    if (state.cash < RIVAL.scoutCost) return;
    Sound.click();
    keepScroll({ cash: state.cash - RIVAL.scoutCost, rival: { ...state.rival, scouted: true }, ledger: { ...state.ledger, events: state.ledger.events + RIVAL.scoutCost }, toast: `🕵️ Сходил в «${state.rival.name}» и всё разузнал.` });
  },
  "rival-counter": () => {
    if (state.cash < RIVAL.counterCost) return;
    Sound.good();
    keepScroll({ cash: state.cash - RIVAL.counterCost, rival: { ...state.rival, counterUntil: state.dayNum + RIVAL.counterDays }, ledger: { ...state.ledger, events: state.ledger.events + RIVAL.counterCost }, toast: "📣 Ответная акция запущена на неделю." });
  },
  "open-team": () => { window.scrollTo(0, 0); syncTeam(); go({ screen: "team", toast: "" }); },
  "take-contract": (el) => {
    if (typeof takeContract !== "function" || !takeContract(el.dataset.id)) return;
    Sound.good(); notify("success"); keepScroll({});
  },
  "toggle-sound": () => { Sound.on = !state.sound; keepScroll({ sound: !state.sound }); if (Sound.on) Sound.good(); },
  "toggle-vibro": () => { keepScroll({ vibro: state.vibro === false }); haptic("medium"); },
  "toggle-ambient": () => keepScroll({ ambient: state.ambient === false }),
  "hints-off": () => keepScroll({ hintsOff: true }),
  "staff-bonus": (el) => {
    const i = +el.dataset.idx;
    if (state.cash < TEAM.bonusCost) return;
    Sound.good();
    const team = state.team.map((m, k) => k === i ? { ...m, mood: Math.min(100, m.mood + TEAM.bonusMood) } : m);
    keepScroll({ team, cash: state.cash - TEAM.bonusCost, ledger: { ...state.ledger, team: (state.ledger.team || 0) + TEAM.bonusCost }, toast: `🎁 ${state.team[i].name} получил(а) премию и улыбается.` });
  },
  "team-pizza": () => {
    const cost = TEAM.pizzaCost * state.team.length;
    if (state.cash < cost) return;
    Sound.good();
    keepScroll({ team: state.team.map((m) => ({ ...m, mood: Math.min(100, m.mood + TEAM.pizzaMood) })), cash: state.cash - cost,
      ledger: { ...state.ledger, team: (state.ledger.team || 0) + cost }, toast: "🍕 Команда наелась пиццы и довольна." });
  },
  "team-dayoff": () => {
    if (state.dayOffDay === state.dayNum) return;
    Sound.click();
    keepScroll({ team: state.team.map((m) => ({ ...m, mood: Math.min(100, m.mood + TEAM.dayOffMood) })), dayOffDay: state.dayNum,
      effects: [...state.effects, { kind: "capacity", value: -20, daysLeft: 1, source: "dayoff", icon: "🛌", title: "Выходной" }],
      toast: "🛌 Ребята отдыхают по очереди. Завтра работаем медленнее." });
  },
  "share-day": () => {
    const d = state.day, t = d.totals;
    const rec = isRecordDay(d) ? " Это мой рекорд!" : "";
    shareText(`☕ Моя кофейня Aura02 Coffee, день ${d.dayNum}: ${t.served} чашек, ★ ${numRu(d.rating)}, ${signMoney(d.profit)} за день.${rec} Сможешь лучше?`);
  },
  "share-month": (el) => {
    const r = (el?.dataset.month && (state.reports || []).find((x) => x.month === +el.dataset.month)) || state.report;
    shareText(`📊 Месяц ${r.month} в моей кофейне Aura02 Coffee: ${signMoney(statement(r).net)}, ☕ ${fmt(r.served)} чашек, ★ ${dec(r.avgRating)}. Попробуй открыть свою!`);
  },
  "share-win": () => shareText(`👑 Моя сеть Aura02 Coffee: ${pointCount()} кофеен за ${daysWord(state.dayNum)}, выручка сети ${money(netMonthRevenue())} в месяц! Сможешь быстрее?`),
  "day-results": () => { window.scrollTo(0, 0); state.day.profit >= 0 ? Sound.good() : Sound.bad(); finishDayXp(); go({ screen: "results" }); },
  "open-album": () => {
    if (!albumOpen()) { Sound.bad(); return keepScroll({ toast: `📖 Альбом гостей ${lockText("feature", "album")}.` }); }
    window.scrollTo(0, 0); go({ screen: "album", toast: "" });
  },
  "open-regular": () => { if (state.day?.reg?.st === "here") regOpen(state.day.reg.id); },
  "album-pick": (el) => { Sound.click(); keepScroll({ albumSel: state.albumSel === el.dataset.id ? "" : el.dataset.id, albumMoment: "" }); },
  "album-close": () => { Sound.click(); keepScroll({ albumSel: "", albumMoment: "" }); },
  "album-moment": (el) => { Sound.click(); keepScroll({ albumMoment: el.dataset.id || "" }); },
  "album-keep": () => {},
  "album-claim": (el) => albumClaim(+el.dataset.n),
  "open-levels": () => { window.scrollTo(0, 0); go({ screen: "levels", toast: "" }); document.querySelector(".lvl-row.next")?.scrollIntoView({ block: "center" }); },
  "after-day": () => { socPoke(); state.fixTo = ""; state.queue = afterDayQueue(); proceed(); },
  "day-fix": (el) => { socPoke(); state.fixTo = el.dataset.to; state.queue = afterDayQueue(); proceed(); },
  "event-choice": (el) => applyChoice(currentEvent(), +el.dataset.idx),
  // этап 22: один вариант — это не выбор: применяем и сразу идём дальше, без второго экрана
  "event-ok": () => { applyChoice(currentEvent(), 0); proceed(); },
  proceed: () => proceed(),
  reset: () => resetGame(),
};

// Свёрнутые блоки запоминают, открыты они или нет (между перерисовками экрана)
app.addEventListener("toggle", (e) => { const k = e.target?.dataset?.fold; if (k) UI_OPEN[k] = e.target.open; }, true);
app.addEventListener("click", (e) => {
  Sound.unlock();
  setTimeout(syncAmbient, 150); // звук разрешается только после первого касания
  const el = e.target.closest("[data-action]");
  const name = el?.dataset.action;
  if (!name || !actions[name] || el.disabled) return;
  e.stopPropagation();
  const rect = name.includes("claim") ? el.getBoundingClientRect() : null, cash = state.cash;
  actions[name](el);
  if (rect && state.cash > cash) flyCoins(8, { rect }); // награда: монеты летят из кнопки в счётчик
});

Object.assign(screens, navScreens, opsScreens, peopleScreens, hookScreens, netScreens, questScreens, frScreens, growthScreens, devScreens, socScreens, passScreens, contentScreens);
Object.assign(actions, navActions, opsActions, realActions, peopleActions, hookActions, funActions, netActions, questActions, frActions, growthActions, devActions, socActions, passActions, contentActions);

function boot() {
  Sound.on = state.sound !== false;
  migrateEcon();
  migrateOps();
  migrateReal();
  migrateReal24();
  migrateStage25();
  migrateXp();
  migrateNet();
  migrateQuests();
  migrateFr();
  migrateLate();
  migrateSoc();
  migratePass();
  migrateContent();
  migrateStyle();
  urlStyle();
  logInit();
  netCheck(); // офлайн-выручка филиалов (до checkDaily: он сохраняет и сдвигает время последнего входа)
  checkDaily();
  questSync(); // задания дня, неделя и сезонное событие (по реальной дате)
  render();
  cloudLoad();
  setTimeout(socSync, CLOUD ? 3000 : 300); // после облака, чтобы награда за друга не перебила более свежее сохранение
  // Вернулся в игру из фона — филиалы могли накопить выручку
  document.addEventListener("visibilitychange", () => {
    syncAmbient();
    if (document.hidden) { if (state.screen === "hub") save(); return; }
    if (state.screen === "hub") { netCheck(); checkDaily(); render(); }
  });
}
if (ASSETS_PAGE) renderAssetsPage(); // ?test&assets — только страница слотов картинок, без игры
else boot();
