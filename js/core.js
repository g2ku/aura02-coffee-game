// ============================================================
//  Aura02 Coffee — состояние, сохранение, экономика
//  Файлы грузятся по порядку: core → sim → ui → main (см. index.html)
// ============================================================

const tg = window.Telegram?.WebApp;
const app = document.getElementById("app");
const TEST_MODE = /[?&]test\b/.test(location.search); // ?test — отдельное сохранение для проверок
const SAVE_KEY = "aura02_save_v4" + (TEST_MODE ? "_test" : "");

// ---------- Telegram и тема ----------
// Светлая тема стиля C по умолчанию, тёмная — когда тёмный Telegram (colorScheme) или система (prefers-color-scheme).
// Цвета шапки, фона и нижней полосы Telegram берутся из текущей темы игры (--bg), а не зашиты.
function applyTheme() {
  if (typeof document === "undefined" || !document.documentElement?.style) return;
  const root = document.documentElement, inTg = !!tg?.platform && tg.platform !== "unknown"; // вне Telegram скрипт отдаёт «light» всегда — верим только настоящему клиенту
  const cs = inTg ? tg.colorScheme : null;
  if (cs === "dark" || cs === "light") root.dataset.theme = cs; else delete root.dataset.theme;
  if (!tg) return;
  try {
    const bg = getComputedStyle(root).getPropertyValue("--bg").trim() || "#f6ece2";
    tg.setHeaderColor(bg); tg.setBackgroundColor(bg);
    if (tg.isVersionAtLeast?.("7.10")) tg.setBottomBarColor(getComputedStyle(root).getPropertyValue("--card").trim() || bg); // нижняя полоса под панелью вкладок
  } catch (_) {}
}
if (tg) {
  tg.ready();
  tg.expand();
  // Не закрывать игру случайным свайпом вниз, пока листаешь экран
  try { if (tg.isVersionAtLeast?.("7.7")) tg.disableVerticalSwipes(); } catch (_) {}
  try { tg.onEvent?.("themeChanged", applyTheme); } catch (_) {}
  // Полный экран (запуск с ярлыка на рабочем столе): сдвигаем игру под статус-бар и кнопки Telegram «Закрыть / ⌄ •••»
  const applySafe = () => {
    try {
      const root = document.documentElement.style, s = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {};
      root.setProperty("--sa-top", `${s.top || 0}px`);
      root.setProperty("--sa-content-top", `${c.top || 0}px`);
      root.setProperty("--sa-bottom", `${(s.bottom || 0) + (c.bottom || 0)}px`);
    } catch (_) {}
  };
  applySafe();
  try { ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged", "viewportChanged"].forEach((e) => tg.onEvent?.(e, applySafe)); } catch (_) {}
}
applyTheme();
try { matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme); } catch (_) {}
// Вибрация Telegram выключается отдельным переключателем в настройках (этап 20)
const haptic = (type = "light") => { try { if (state.vibro !== false) tg?.HapticFeedback?.impactOccurred(type); } catch (_) {} };
const notify = (type) => { try { if (state.vibro !== false) tg?.HapticFeedback?.notificationOccurred(type); } catch (_) {} };
const tgName = () => tg?.initDataUnsafe?.user?.first_name || "";

// ---------- Состояние ----------
const emptyLedger = (startDay = 1, cashStart = null) => ({
  startDay, cashStart,
  // движение денег мимо отчёта о прибыли (для сверки с кассой): долги, копилка на налог, продажа улучшений, уплаченный налог и пеня
  loanIn: 0, loanOut: 0, reserve: 0, sold: 0, taxPaid: 0, penalty: 0, days: 0, guests: 0, served: 0, lost: 0, cups: 0, pastry: 0,
  stockBuy: 0, stockUsed: 0, stockWaste: 0,
  revenue: 0, tips: 0, cogs: 0, unexpected: 0, events: 0, eventIncome: 0, offline: 0, upgrades: 0, taxAccrued: 0, team: 0,
  branchRevenue: 0, branchCogs: 0, style: 0, waste: 0, acq: 0, maint: 0,
  ratingSum: 0, best: null, worst: null,
});

// Поля этапа 16 (js/ops.js): склад (ручные закупки зерна, молока и еды), износ, прибавки, индексация, НДС
const freshOps = () => ({
  order: {},
  eveningSale: false,                    // скидка −30% после 18:00 на еду, у которой сегодня последний день годности
  foodPrices: {},                        // свои цены на позиции еды: { [id]: price }
  stock: { beans: [], milk: [], food: {}, use: { beans: [], milk: [], food: {} }, last: null }, // партии: { q, exp, cost }
  wear: { machine: 0, grinder: 0 },      // износ, 0…100
  autoTo: true,                          // мастер приходит по графику сам
  kaspi: false,                          // акция «скидка за Kaspi QR»
  taxAuto: 0,                            // какую долю налога откладывать каждый день (0 / 0.5 / 1)
  nextRaise: COSTS.raise.every, raiseWho: "",
  nextIndex: COSTS.index.every, rentOffer: 0,
  vatDay: 0,                             // с какого дня сеть платит НДС (0 — не платит)
  moveSel: "",
});

const freshState = () => ({
  opsVer: 0,          // 1 — расходы этапа 16 включены
  realVer: 0,         // 1 — баланс «как в жизни» (этап 17)
  graceUntil: 0,      // до этого дня: половина аренды и без поломок
  realNews: null,     // событие «Новые цены и Налоговый кодекс 2026» для старого сохранения: { comp, before, after }
  ...freshOps(),
  econVer: 0,         // 1 — цены меню в ценах 2026 года (этап 15)
  cupSel: "",         // открытый «разбор чашки» в меню
  screen: "intro",
  characterId: null,
  customBonuses: {},
  difficulty: "normal",
  name: "",
  storyStep: 0,
  setupStep: 0,
  choices: {},
  discounts: {},
  bargained: {},
  bargainMsg: {},
  investor: null,
  // --- работа кофейни ---
  dayNum: 0,          // сколько дней отработано
  cash: 0,            // свободные деньги
  taxOwed: 0,         // начисленный, но не оплаченный налог
  taxReserve: 0,      // отложено на налог
  pop: 0,             // постоянный поток гостей в день
  effects: [],
  ratings: [],
  history: [],
  upgrades: {},       // id -> уровень
  ledger: emptyLedger(),
  reports: [],        // месячные отчёты
  day: null,
  dayShown: 0,
  event: null,
  evSeen: {},         // этап 23: ключ события → день, когда оно было
  lastEventDay: -99,
  queue: [],          // что показать после дня: отчёт, налог, событие
  report: null,
  taxResult: null,
  nextWeather: null,
  toast: "",
  // --- долги, планы, цели ---
  loans: [],          // { id, kind, title, icon, monthly, monthsLeft }
  brotherUses: 0,
  bankTriedDay: -1,
  loanMode: "rescue", // rescue — спасение от банкротства, voluntary — из «Финансов»
  rescueMsg: "",
  hadDebt: false,
  dayPlan: "normal",
  cleanUntil: 0,
  goalsDone: [],
  bestCups: 0,
  plusMonths: 0,
  cleanTax: 0,
  won: false,
  // --- команда, звук, подсказки ---
  team: [],           // { name, mood }
  dayOffDay: -1,
  sound: true,
  style: "c",         // визуальный стиль (этап 18, 19а): "c" по умолчанию; "" / "a" / "b" — только в ?test (VIS_STYLES)
  hintsOff: false,
  savedAt: 0,
  rival: null,        // конкурент
  rivalDay: 24,
  theme: "classic",
  decor: {},
  pass: null,         // сезон (этап 13): { n, seen, day, pk, gs, rest, pts, step, news }
  recFrame: "",       // рамка в «Рекордах» — награда сезона
  branches: [],       // филиалы: { id, locId, opened, pop, lastGuests, lastProfit }
  chain: null,        // активная сюжетная цепочка: { id, step, flags, startIdx, nextDay }
  chainsDone: [],
  chainDays: {},      // id истории -> день, когда закончилась
  rentPct: 0,         // насколько выросла аренда
  lastLogin: "",      // реальная дата последнего входа
  streak: 0,
  dailyPending: null, // { streak, reward }
  // --- уровень кофейни (js/level.js) ---
  bestCombo: 0, peakPlayed: 0, // час пик (js/peak.js)
  xpVer: 0,           // 1 — опыт включён (с открытия дверей или после миграции старого сохранения)
  xp: 0, level: 1, lvlSeen: 0, xpWelcome: false, heroTaps: 0, // lvlSeen: 0 — не записан (старое сохранение), см. migrateXp
  // --- этап 20 ---
  vibro: true, ambient: true,  // вибрация и фоновый шум кофейни
  firstGuest: "",              // "wait" — день 1 быстрого старта ждёт, пока игрок обслужит первого гостя
  // --- постоянные гости и альбом (js/guests.js) ---
  regs: {},           // id гостя -> { fr: дружба, m: промахов подряд, n: ответов, last: день }
  regLast: 0,         // день, на который выпал последний гость
  albumClaimed: [],   // полученные награды альбома (6 / 12 / 24)
  albumSel: "",       // открытая карточка в альбоме
  // --- сеть кофеен (js/network.js) ---
  at: "main",         // на какой точке играем день: "main" или id филиала
  netVer: 0,          // 1 — филиалы переведены на карту (управляющий, специализация, свои улучшения)
  netWelcome: false,  // показать приветствие после переезда сети на карту
  netSel: "",         // выбранный район на карте
  openSel: null,      // { d, spec, mi } — что выбрано при открытии точки
  brSel: "",          // филиал, которым управляем
  brHire: false,      // показать кандидатов на замену управляющего
  chest: null,        // { amount, hours } — выручка филиалов, накопленная пока тебя не было
  // --- этап 11: траты позднего этапа, налог частями, закрытие точки (js/growth.js) ---
  late: { flag: 0, adsUntil: 0, adsPct: 0, adsName: "", roast: "", ch: 0, hood: {}, spent: 0 }, // flag — ступень флагмана, ch — уровень благотворительности, hood — { main: 1 }
  lateVer: 0,
  // --- этап 11.5: цели и проекты главной точки ---
  mp: { goals: [], proj: 0, served: 0, plusRun: 0, day: 0 }, // proj — сколько проектов куплено, served — чашек за круг, day — последний учтённый день
  mpVer: 0,
  taxLater: null,     // { amt, day } — часть налога, перенесённая на потом (рассрочка)
  openOk: "",         // район, где игрок подтвердил открытие несмотря на предупреждение о деньгах
  brClose: false,     // показать подтверждение закрытия точки
  // --- задания, зёрна, события (js/quests.js) ---
  qVer: 0,
  quests: null,       // { day, list, rr, boost, week, wn, wc, ev } — задания дня, недельный счётчик, задания события
  beans: 0,           // зёрна ✨
  beansTotal: 0,
  cosm: {},           // купленное за зёрна и полученное за неделю: { id: true }
  frame: "",          // выбранная рамка альбома
  regGuaranteed: "",  // легендарный гость за недельный трек: придёт в ближайший день
  // --- франшиза и города (js/franchise.js) ---
  fr: { stars: 0, total: 0, perks: {}, city: "almaty", unlocked: ["almaty"], sold: {}, circles: 0, carry: 0, rec: {}, hist: [] },
  frTab: "money", frSel: "", frAsk: false, frFrom: "", // экран перков / выбор города / подтверждение продажи
  sixAt: 0,           // день, когда в этом круге стало 6 точек
  log: [],            // журнал событий (js/log.js): кольцевой буфер
  an: {},             // итоги журнала: воронка, время по экранам
  dev: false,         // открыт режим разработчика (7 тапов по версии)
  // --- этап 12: друзья и возвращение (js/social.js) ---
  soc: { share: null, got: [] }, // share — участие в таблице друзей (null — ещё не решал), got — уже начисленные награды за приглашения
  // --- этап 14: свой напиток, достижения, виденные истории (js/content.js) ---
  myDrinks: [], mixSeq: 0, mixBest: 0, mixDay: -1, mixSel: null, mixRes: null,
  ach: {}, achVer: 0, // id достижения -> игровой день получения
  seenChains: {},     // id истории -> true (во всех кругах)
  regIdVer: 0,        // 1 — гости с одинаковым id разделены (migrateRegIds, js/guests.js)
  // --- этап 24: реализм (js/real.js) ---
  invested: 0,        // сколько вложено на старте
  owner: { pay: 0, fatigue: 0, sickDays: 0, offDay: -1 }, // зарплата, усталость и подмена владельца
  comp: { done: {}, fined: {}, due: {} },                 // требования и проверки РК
  real24Ver: 0,
  // --- этап 25: живые люди и отзывы 2ГИС (js/people.js) ---
  reviews: [],        // лента отзывов 2ГИС
  people25Ver: 0,
  baristaTalk: -1,
  // --- этап 26: утреннее решение владельца ---
  morningPick: null,  // { day, mode, bought, weatherTraffic }
});
let state = { ...freshState(), ...(load() || {}) };

function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { return null; } }
function save() {
  state.savedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  cloudSaveSoon();
}

// ---------- Перенос сохранения кодом ----------
// Код = JSON в base64 (с поддержкой кириллицы). Историю режем, чтобы код был короче.
function exportCode() {
  const slim = { ...state, day: null, screen: "hub", history: state.history.slice(-40), log: (state.log || []).slice(-30), queue: [], event: null, report: null, taxResult: null };
  return "AURA02:" + btoa(unescape(encodeURIComponent(JSON.stringify(slim))));
}
function importCode(code) {
  const raw = String(code || "").trim().replace(/^AURA02:/, "");
  const data = JSON.parse(decodeURIComponent(escape(atob(raw))));
  if (!data || typeof data !== "object" || !data.choices || !("dayNum" in data)) throw new Error("bad");
  return { ...freshState(), ...data, screen: data.dayNum >= 0 && data.choices?.location ? "hub" : "intro", savedAt: Date.now() };
}

// ---------- Облачное сохранение Telegram ----------
// CloudStorage хранит строки до 4096 символов, поэтому режем сохранение на куски.
const CLOUD = !TEST_MODE && tg?.CloudStorage && tg.isVersionAtLeast?.("6.9") ? tg.CloudStorage : null;
const CHUNK = 3900;
let cloudTimer = null;
function cloudSaveSoon() {
  if (!CLOUD) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(cloudSave, 2500);
}
function cloudSave() {
  try {
    const slim = { ...state, day: state.screen === "day" || state.screen === "results" ? state.day : null, history: state.history.slice(-60), log: (state.log || []).slice(-100) };
    const text = JSON.stringify(slim);
    const parts = Math.ceil(text.length / CHUNK);
    for (let i = 0; i < parts; i++) CLOUD.setItem(`s${i}`, text.slice(i * CHUNK, (i + 1) * CHUNK));
    CLOUD.setItem("sn", String(parts));
  } catch (_) {}
}
function cloudLoad() {
  if (!CLOUD) return;
  CLOUD.getItem("sn", (err, n) => {
    const parts = +n;
    if (err || !parts) return;
    CLOUD.getItems(Array.from({ length: parts }, (_, i) => `s${i}`), (err2, vals) => {
      if (err2 || !vals) return;
      try {
        const remote = JSON.parse(Array.from({ length: parts }, (_, i) => vals[`s${i}`] || "").join(""));
        if ((remote.savedAt || 0) > (state.savedAt || 0) + 1000) {
          state = { ...freshState(), ...remote };
          migrateEcon(); migrateOps(); migrateReal(); migrateReal24(); migrateStage25(); migrateXp(); migrateNet(); migrateQuests(); migrateFr(); migrateLate(); migrateSoc(); migratePass(); migrateContent(); migrateStyle(); logMigrate();
          if (state.screen === "day" && !state.day) state.screen = "hub";
          try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
          Sound.on = state.sound !== false;
          render();
        }
      } catch (_) {}
    });
  });
}
// Единый визуальный стиль игры — стиль C
const curStyle = () => VIS_STYLES[0];
function migrateStyle() { state.style = "c"; }
function go(patch) { state = { ...state, ...patch }; save(); render(); }
function resetGame() { const st = state.style; try { localStorage.removeItem(SAVE_KEY); } catch (_) {} state = { ...freshState(), style: st }; applyStyle(); render(); }

// Деньги мимо прибыли записываем в ledger, чтобы отчёт месяца сходился с кассой до тенге
const flow = (key, v) => { state.ledger = { ...state.ledger, [key]: (state.ledger[key] || 0) + v }; };
// Переложить в налоговую копилку (v < 0 — вернуть на счёт)
function moveReserve(v) { state.cash -= v; state.taxReserve += v; flow("reserve", v); }

// Старые сохранения: цены меню переводим в цены 2026 года (пропорционально) и даём разовую компенсацию. Должна идти до migrateXp.
function migrateEcon() {
  if (state.econVer === 1 || !PLAYING.includes(state.screen)) return;
  state.econVer = 1;
  if (typeof syncMyDrinks === "function") syncMyDrinks();
  if (state.menu) state.menu = Object.fromEntries(Object.entries(state.menu).map(([id, m]) => {
    const it = MENU_ITEMS.find((x) => x.id === id), old = ECON.oldBase[id];
    const k = it && old ? it.base / old : ECON.oldBaseMul;
    return [id, { ...m, price: Math.round(m.price * k / 50) * 50 }];
  }));
  if (!(state.dayNum > 0)) return;
  if (typeof syncCity === "function") syncCity();
} // компенсацию и сообщение даёт migrateReal (этап 17)

// Этап 17: старые сохранения получают событие о новых ценах, разовую компенсацию, месяц арендных каникул и отсрочку НДС. Идёт после migrateOps.
function migrateReal() {
  if (state.realVer === 1 || !PLAYING.includes(state.screen)) return;
  state.realVer = 1;
  if (!(state.dayNum > 0)) return;
  if (typeof syncCity === "function") syncCity();
  const U = COSTS.update;
  const before = state.cash;
  state.graceUntil = state.dayNum + U.graceDays;
  const bills = monthlyBills(state.graceUntil + 1).total; // полные платежи, без каникул
  const comp = Math.ceil(Math.max(bills * U.compMonths, bills * U.cushion - state.cash) / 10_000) * 10_000;
  state.cash += comp;
  flow("eventIncome", comp);
  if (!diff().noVat && state.vatDay) state.vatDay = Math.max(state.vatDay, state.dayNum + 1 + U.vatDelay);
  state.realNews = { comp, before: Math.round(before), bills: Math.round(bills), day: state.dayNum };
}

// ---------- Утилиты ----------
const fmt = (n) => Math.round(n).toLocaleString("ru-RU").replace(/,/g, " ");
const money = (n) => fmt(n) + "\u00a0" + CONFIG.currency; // неразрывный пробел: ₸ не отрывается от числа
// Десятичное число по-русски: запятая и настоящий минус (этап 18.5)
// Короткие деньги: «250 тыс. ₸», «1,5 млн ₸» (вместо «250k», «1 000k»)
const moneyShort = (n) => { const a = Math.abs(n), s = n < 0 ? "−" : ""; return a >= 1e6 ? s + dec(a / 1e6).replace(",0", "") + "\u00a0млн\u00a0" + CONFIG.currency : a >= 1000 ? s + fmt(a / 1000) + "\u00a0тыс.\u00a0" + CONFIG.currency : money(n); };
// Этап 22: в узких плитках большие суммы — коротко («10,3 млн ₸»), чтобы число не ломалось пополам
const moneyTile = (n) => (Math.abs(n) >= 1e6 ? moneyShort(n) : money(n));
const dec = (v, d = 1) => v.toFixed(d).replace(".", ",").replace("-", "−");
// Число с запятой, как пишут по-русски (0.6 → «0,6»)
const numRu = (v) => String(v).replace(".", ",");
// Прогресс цели: «3/5», а для денежных — «24,3 из 25 млн ₸»
const progressText = (g, cur, max) => (g.unit ? `${numRu(cur)} из ${numRu(max)} ${g.unit}` : `${numRu(cur)}/${numRu(max)}`);
const signMoney = (n) => (n >= 0 ? "+" : "−") + money(Math.abs(n));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const roll = (pct) => Math.random() * 100 < pct;
const pickWeighted = (list, w = (x) => x.weight) => {
  const total = list.reduce((s, x) => s + w(x), 0);
  let r = Math.random() * total;
  for (const x of list) { r -= w(x); if (r <= 0) return x; }
  return list[list.length - 1];
};
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
const daysWord = (n) => `${n} ${plural(n, "день", "дня", "дней")}`;

// ---------- Сложность ----------
const diff = () => DIFFICULTY[state.difficulty] || DIFFICULTY.normal;
const startMoney = () => diff().money + frCash();

// ---------- Персонаж ----------
const character = () => state.characterId === "custom"
  ? { ...CUSTOM.character, bonuses: state.customBonuses || {} }
  : CHARACTERS.find((c) => c.id === state.characterId);
const bonus = (key) => character()?.bonuses[key] || 0;
const customLeft = () => CUSTOM.points - Object.values(state.customBonuses || {}).reduce((a, b) => a + b, 0);

// ---------- Выбор при подготовке ----------
const allGroups = () => SETUP_STEPS.flatMap((s) => s.groups);
const findOption = (groupKey, optId) => allGroups().find((g) => g.key === groupKey)?.options.find((o) => o.id === optId);
const chosen = (groupKey) => findOption(groupKey, state.choices[groupKey]);
const disc = (opt) => 1 - (state.discounts[opt.id] || 0) / 100;
const premMul = (opt, k) => (opt?.fx?.maxDaily != null && typeof premiseOf === "function" ? premiseOf(state.choices?.premise)[k] || 1 : 1);
const costUp = (opt) => (opt.upfront || 0) * premMul(opt, "upfrontMul") * disc(opt);
const costMonth = (opt) => (opt.monthly || 0) * premMul(opt, "rentMul") * disc(opt);
const costCup = (opt) => (opt.perCup || 0) * disc(opt);

// ---------- Улучшения ----------
const upLevel = (id) => state.upgrades?.[id] || 0;
const upFx = (key) => UPGRADES.reduce((s, u) => s + (u.fx[key] || 0) * upLevel(u.id), 0);
const ownerWorks = () => !!chosen("staff")?.fx.ownerWorks;
const hasHired = () => !ownerWorks() || (chosen("staff")?.fx.baristas || 1) > 1 || upLevel("hire_barista") > 0;
function upgradeBlocked(u) {
  if (u.needs === "owner" && !ownerWorks()) return "Ты не стоишь за стойкой";
  if (u.needs === "staff" && !hasHired()) return "Сначала найми бариста";
  return "";
}

// ---------- Ежедневный бонус (реальные дни) ----------
const localDate = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const PLAYING = ["hub", "day", "results", "report", "graceend", "taxpaid", "event", "upgrades", "finance", "price", "reports", "team", "reviews", "style", "network", "rescue", "victory", "settings", "levels", "album", "branch", "quests", "beans", "franchise", "invest", "frperks", "frsell", "frrecords", "frcities", "dev", "friends", "pass", "mydrink", "ach", "supply", "more", "mreport"];
function checkDaily() {
  if (!PLAYING.includes(state.screen)) return;
  const now = qNow(); // в тестовом режиме дату можно подменить: ?test&date=2026-12-20
  const today = localDate(now);
  if (state.lastLogin === today) return;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const streak = state.lastLogin === localDate(y) ? (state.streak || 0) + 1 : 1;
  const reward = DAILY.rewards[(streak - 1) % DAILY.rewards.length];
  state.lastLogin = today; state.streak = streak; state.dailyPending = { streak, reward };
  save();
}

// ---------- Календарь и сезоны ----------
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const dateOf = (d) => new Date(START_DATE[0], START_DATE[1], START_DATE[2] + d - 1);
const dateText = (d) => { const x = dateOf(d); return `${x.getDate()} ${MONTHS_GEN[x.getMonth()]}`; };
// Времена года считаем по календарю, а погоду и поток гостей берём у текущего города (CITIES[i].seasons)
const seasonId = (d) => { const m = dateOf(d).getMonth(); return m === 11 || m <= 1 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn"; };
const seasonCache = {};
function seasonOf(d) {
  const k = seasonId(d), c = curCity(), adj = c.seasons?.[k];
  if (!adj) return SEASONS[k];
  const key = c.id + k;
  return seasonCache[key] || (seasonCache[key] = { ...SEASONS[k], ...adj });
}
const terraceOpen = (d) => (curCity().terrace || TERRACE_MONTHS).includes(dateOf(d).getMonth());

// ---------- Команда ----------
function hiredCount() {
  const staff = chosen("staff")?.fx || {};
  return Math.max(0, (staff.baristas || 1) + upFx("baristas") - (staff.ownerWorks ? 1 : 0));
}
function syncTeam() {
  const need = hiredCount();
  let team = [...(state.team || [])];
  const used = new Set(team.map((m) => m.name));
  while (team.length < need) {
    const free = STAFF_NAMES.filter((n) => !used.has(n));
    const name = free[randInt(0, free.length - 1)] || `Бариста ${team.length + 1}`;
    used.add(name);
    team.push({ name, mood: TEAM.startMood, days: 1, story: 0 });
  }
  team.length = need;
  if (typeof enrichBarista === "function") team = team.map((m, i) => enrichBarista(m, i));
  state.team = team;
  return team;
}
const teamMood = () => (state.team || []).length ? state.team.reduce((s, m) => s + m.mood, 0) / state.team.length : 0;
const moodFace = (m) => m >= 75 ? "😄" : m >= 55 ? "🙂" : m >= 35 ? "😐" : m >= 20 ? "😩" : "🤬";

// ---------- Дни недели ----------
const weekdayIdx = (d) => (d - 1) % 7;
const isWeekend = (d) => weekdayIdx(d) >= 5;

// ---------- Долги ----------
const debtTotal = () => (state.loans || []).reduce((s, l) => s + l.monthly * l.monthsLeft, 0);
const loanMonthly = () => (state.loans || []).reduce((s, l) => s + l.monthly, 0);
const hasLoan = (kind) => (state.loans || []).some((l) => l.kind === kind);
function bankChance() {
  const r = avgRating() || 3;
  return clamp(Math.round(30 + bonus("reputation") + (r - 3) * 20 + (state.plusMonths || 0) * 8 + bonus("investor") / 2 - (state.loans || []).length * 15), 5, 90);
}
function loanChance(L) {
  if (L.id === "brother") return L.chances[state.brotherUses] ?? 0;
  if (L.id === "supplier") return 100;
  if (L.id === "bank") return bankChance();
  return 100;
}
function loanBlocked(L) {
  if (L.id === "brother" && state.brotherUses >= L.chances.length) return "Брат больше не берёт трубку";
  if (L.id === "brother" && hasLoan("brother")) return "Сначала верни брату прошлый долг";
  if (L.id === "bank" && hasLoan("bank")) return "Уже есть кредит в банке";
  if (L.id === "supplier" && state.dayNum < L.minDay) return `Поставщик даёт отсрочку после ${L.minDay} дней работы`;
  if (L.id === "supplier" && hasLoan("supplier")) return "Сначала расплатись за прошлую отсрочку";
  if (L.id === "bank" && state.bankTriedDay === state.dayNum) return "Банк уже отказал сегодня";
  if (L.id === "micro" && hasLoan("micro")) return "Уже есть микрозайм";
  return "";
}
function loanAmounts(L, need) {
  const round = (v) => Math.ceil(v / 100_000) * 100_000;
  const list = need > 0 ? [round(need + 50_000), round(need + 1_000_000)] : [500_000, 1_000_000, 2_000_000, 5_000_000];
  return [...new Set(list.map((v) => Math.min(v, L.max)))].filter((v) => v > 0);
}

// ---------- Цели ----------
function goalStats() {
  return {
    dayNum: state.dayNum, bestCups: state.bestCups || 0, rating: avgRating(), plusMonths: state.plusMonths || 0,
    upgrades: Object.values(state.upgrades || {}).reduce((a, b) => a + b, 0) + Object.values(state.decor || {}).filter(Boolean).length,
    hadDebt: state.hadDebt, debt: debtTotal(), cleanTax: state.cleanTax || 0, cash: state.cash,
    branches: (state.branches || []).length, points: pointCount(), netMonth: netMonthRevenue(), won: state.won,
    bestCombo: state.bestCombo || 0, peakOpen: curLevel() >= unlockLevel("feature", "peak"),
  };
}
function checkGoals() {
  const g = goalStats();
  const done = new Set(state.goalsDone || []);
  const msgs = [];
  let won = false;
  for (const goal of GOALS) {
    if (done.has(goal.id) || (goal.hidden && goal.hidden(g)) || !goal.check(g)) continue;
    done.add(goal.id);
    const rw = Math.round(goal.reward * (1 + frFx("goalPct") / 100));
    if (rw) { state.cash += rw; flow("eventIncome", rw); }
    const bn = goal.beans || 0;
    if (bn) addBeans(bn);
    addXp(XP.goal, { nosave: true });
    msgs.push(`🏆 Цель выполнена: ${goal.icon} ${goal.name}${rw ? ` · +${money(rw)}` : ""}${bn ? ` · +${bn} ✨` : ""} · +${XP.goal} XP`);
    if (goal.final && !state.won) won = true;
  }
  state.goalsDone = [...done];
  if (typeof checkMainGoals === "function") msgs.push(...checkMainGoals()); // цели главной точки (этап 11.5)
  if (typeof checkBranchGoals === "function") msgs.push(...checkBranchGoals()); // цели филиалов (этап 11)
  if (typeof checkAchievements === "function") msgs.push(...checkAchievements()); // достижения (этап 14)
  if (typeof checkWinback === "function") msgs.push(...checkWinback()); // «Верни гостей» (этап 21)
  if (msgs.length) notify("success");
  return { msgs, won };
}

// ---------- Эффекты ----------
const effectSum = (kind) => state.effects.filter((e) => e.kind === kind).reduce((s, e) => s + e.value, 0);
const avgRating = (list = state.ratings) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
const stars = (r) => "★".repeat(Math.round(r)) + "☆".repeat(5 - Math.round(r));

// ---------- Экономика ----------
// Ежемесячные платежи с разбивкой
// day — день месяца, за который платим (от него зависит сезонная коммуналка)
function monthlyBills(day = state.dayNum + 1) {
  const econ = (1 - bonus("economy") / 100) * (1 - frFx("billsPct") / 100);
  const loc = chosen("location"), staff = chosen("staff");
  let rent = loc ? costMonth(loc) * (1 + (state.rentPct || 0) / 100) : 0;
  const br = branchList().map(branchCosts);
  const inGrace = day <= (state.graceUntil || 0); // арендные каникулы: первый месяц новичка и месяц после обновления
  const branchRent = br.reduce((s, c) => s + c.rent, 0);
  let salaries = staff ? costMonth(staff) : 0;
  for (const u of UPGRADES) {
    const m = (u.monthly || 0) * upLevel(u.id);
    if (u.id === "terrace") rent += m; else salaries += m;
  }
  rent *= econ * (diff().rent || 1);
  const graceOff = inGrace ? rent * COSTS.grace.rentOff : 0; // сколько аренды «подарено» каникулами (этап 23: показываем в отчёте)
  rent -= graceOff; salaries *= econ * payMul();
  const utilities = CONFIG.utilities * econ * utilityMul(day).mul;
  const loans = loanMonthly();
  const decorMonthly = DECOR.reduce((s, d) => s + (state.decor?.[d.id] ? d.monthly || 0 : 0), 0);
  const branches = branchBills();
  const other = utilities + decorMonthly + branchList().reduce((s, b) => s + branchFixed(b, day).utilities, 0);
  const payroll = (salaries + branches - branchRent) * COSTS.payrollTax;
  const branchMaint = br.length * COSTS.wear.branchMonthly;
  const ownerPay = state.owner?.pay || 0;
  const mainTotal = rent + salaries + ownerPay + salaries * COSTS.payrollTax + utilities + decorMonthly + loans;
  return { rent, graceOff, salaries, ownerPay, utilities: other, loans, branches, branchRent, payroll, branchMaint, mainTotal, total: rent + salaries + ownerPay + other + loans + branches + payroll + branchMaint };
}

// Бюджет на этапе подготовки
function budget() {
  const invest = state.investor?.success ? INVESTOR_OFFER.amount : 0;
  const total = startMoney() + invest;
  let spent = 0;
  for (const g of allGroups()) { const o = chosen(g.key); if (o) spent += costUp(o); }
  return { total, spent, left: total - spent, monthly: monthlyBills().total, invest };
}

// «Рекомендуемый набор» (этап 8): варианты из RECOMMENDED; если не хватает денег — удешевляем по списку downgrade
function recommendedChoices() {
  const ch = { ...RECOMMENDED.choices };
  const left = (c) => { const keep = state.choices; state.choices = c; const l = budget().left; state.choices = keep; return l; };
  for (const [g, o] of RECOMMENDED.downgrade) { if (left(ch) >= 0) break; ch[g] = o; }
  return ch;
}

function shopStats() {
  const fx = (k) => allGroups().reduce((sum, g) => sum + (chosen(g.key)?.fx[k] || 0), 0);
  const staff = chosen("staff")?.fx || {};
  const main = atMain();
  const moodQ = main && (state.team || []).length ? (teamMood() - 60) * TEAM.qualityPerMood : 0;
  // Оборудование, зерно и рецепты — общие для сети; улучшения и люди — свои у каждой точки (pFx)
  const qualityRaw = 50 + fx("quality") + pFx("quality") + levelFx("quality") + regFx("quality") + netFx("quality") + effectSum("quality") + moodQ + (staff.staffSkill || 0)
    + (main && staff.ownerWorks ? bonus("skill") * 0.6 + upFx("ownerQuality") : 0)
    + (main && hasHired() ? upFx("staffQuality") + expSteps() * COSTS.raise.quality : 0)
    + (main && typeof ownerQualityMod === "function" ? ownerQualityMod() : 0)
    + (main && typeof baristaFx === "function" ? baristaFx("quality") : 0)
    + (typeof dialInQuality === "function" ? dialInQuality() : 0)
    + (typeof microlotFx === "function" ? microlotFx("q") : 0)
    + (main ? 0 : BRANCH.standard * (upFx("quality") + upFx("staffQuality") + upFx("ownerQuality"))); // филиалы перенимают стандарты главной
  const quality = clamp(Math.round(qualityRaw), 0, 100);
  const baristas = main ? (staff.baristas || 1) + upFx("baristas") : BRANCH.baristas + pFx("baristas");
  const machineCap = (chosen("machine")?.fx.capacity || 0) + pFx("machineCap");
  const capMul = main && typeof ownerCapMul === "function" ? ownerCapMul() : 1;
  const bCapPct = main && typeof baristaFx === "function" ? baristaFx("capacityPct") : 0;
  const capacity = Math.round(Math.min(machineCap, baristas * BARISTA_CAPACITY) * (1 + (pFx("capacityPct") + regFx("capacityPct") + bCapPct + (main ? expSteps() * COSTS.raise.capacityPct : 0)) / 100) * capMul);
  const m = menuStats();
  // филиал подстраивает цены под район: богатый район — чек выше, спальный — ниже (спрос от этого не меняется)
  const tolR = main ? 1 : clamp(Math.sqrt((locFx().tolerance || 1) / (chosen("location")?.fx.tolerance || 1)), 0.8, 1.25);
  const price = m.price * tolR, expected = m.expected * tolR;
  const cupCost = m.cupCost;
  const basePastry = chosen("pastry")?.fx || {};
  const bPastryMul = (main && typeof baristaFx === "function" ? 1 + baristaFx("pastryPct") / 100 : 1) * (typeof waveFx === "function" ? 1 + waveFx("pastryPct") / 100 : 1) * (typeof comboFx === "function" ? 1 + comboFx("pastryPct") / 100 : 1) * (typeof mixFx === "function" ? 1 + mixFx("pastryPct") / 100 : 1);
  const pastryRate = ((basePastry.pastryRate || 0) + pFx("pastryRate")) * bPastryMul;
  const foods = unlockedFoodItems();
  const wSum = foods.reduce((a, it) => a + it.pop * foodPriceFactor(it), 0);
  const rawW = foods.reduce((a, it) => a + it.pop, 0);
  const foodAvgCost = rawW ? foods.reduce((a, it) => a + it.pop * foodUnitCost(it), 0) / rawW : (basePastry.pastryCost || 480) * foodEcon();
  const foodAvgPrice = wSum ? foods.reduce((a, it) => a + it.pop * foodPriceFactor(it) * foodPrice(it), 0) / wSum : (basePastry.pastryPrice || 1300);
  const L = locFx();
  const prem = typeof premiseOf === "function" ? premiseOf(main ? state.choices?.premise : curBranch()?.prem) : { maxDailyMul: 1, trafficPct: 0 };
  return {
    quality, capacity, baristas, machineCap, price, expected, cupCost,
    nonStockCupCost: m.nonStockCupCost,
    priceGap: m.gap, menuFactor: m.factor, mix: m.mix,
    traffic: L.traffic || 0,
    maxDaily: Math.round((L.maxDaily || 150) * (prem.maxDailyMul || 1)),
    attract: fx("atmosphere") + pFx("atmosphere") + (main ? styleAtmosphere() - (upLevel("terrace") && !terraceOpen(state.dayNum + 1) ? 10 : 0) : 0) + bonus("charisma"),
    trafficPct: pFx("trafficPct") + levelFx("trafficPct") + regFx("trafficPct") + netFx("trafficPct") + evFx("trafficPct") + kaspiTraffic() + (typeof waveFx === "function" ? waveFx("trafficPct") : 0) + (typeof comboFx === "function" ? comboFx("trafficPct") : 0) + (typeof mixFx === "function" ? mixFx("trafficPct") : 0) + (main ? (prem.trafficPct || 0) + (typeof reviewsTrafficPct === "function" ? reviewsTrafficPct() : 0) : 0),
    checkMul: (1 + (pFx("check") + netFx("check") + (typeof waveFx === "function" ? waveFx("checkPct", state.dayNum, { quality }) : 0) + (typeof microlotFx === "function" ? microlotFx("checkPct") : 0) + (typeof mixFx === "function" ? mixFx("checkPct", undefined, { quality }) : 0)) / 100) * kaspiPrice(),
    ratingAdd: pFx("ratingAdd") + netFx("ratingAdd") + (typeof mixFx === "function" ? mixFx("ratingAdd", undefined, { quality }) : 0) + (main && typeof baristaFx === "function" ? baristaFx("ratingAdd") : 0),
    promo: fx("promo"),
    breakdown: chosen("machine")?.fx.breakdown || 0,
    pastry: { rate: pastryRate, cost: foodAvgCost, price: foodAvgPrice * tolR },
    solo: baristas === 1,
  };
}

// Этап 42: потолок локации (LOC_CAP в data.js): гостей в день и в час, больше не поместится ни с какими бонусами
function locCaps(s = shopStats()) {
  const day = Math.max(20, Math.round((s.maxDaily || 150) * LOC_CAP.dayMul));
  return { day, hour: Math.max(5, Math.round(day * LOC_CAP.hourShare)) };
}

// ---------- Стиль ----------
const themeOf = () => THEMES.find((t) => t.id === (state.theme || "classic")) || BEAN_THEMES.find((t) => t.id === state.theme) || THEMES[0];
const styleAtmosphere = () => (themeOf().atmosphere || 0) + DECOR.reduce((s, d) => s + (state.decor?.[d.id] ? d.atmosphere : 0), 0);

// ---------- Филиалы ----------
const locOption = (id) => allGroups().find((g) => g.key === "location").options.find((o) => o.id === id);
// Остальная логика сети (точки, управляющие, карта, офлайн) — в js/network.js

// ---------- Меню ----------
const seasonKey = (d) => seasonId(d);
// Этап 23: стартовая цена «как ждут гости» совпадает с ожиданием в этом помещении (раньше локация не учитывалась и цены были на 11% выше «ждут»)
const startPrice = (it) => Math.round(it.base * (PRICE_LEVELS[state.choices?.price] || 1) * (chosen("location")?.fx.tolerance || curCity().tol || 1) / 50) * 50;
function defaultMenu() {
  return Object.fromEntries(MENU_ITEMS.map((it) => [it.id, { on: MENU_START_ON.includes(it.id), price: startPrice(it) }]));
}
const menuOf = () => state.menu || defaultMenu();

// ---------- Еда и выпечка ----------
function foodTier() {
  const id = chosen("pastry")?.id || "none", up = upLevel("pastry_up");
  if (id === "none" && !up) return 0;
  if (id === "showcase" || (id === "bakery" && up >= 1) || up >= 2) return 2;
  return 1;
}
const unlockedFoodItems = () => { const t = foodTier(); return t ? FOOD_ITEMS.filter((it) => it.tier <= t) : []; };
const foodEcon = () => inflation() * (1 - bonus("economy") / 100) * diff().costs * (curCity().cost || 1);
const foodUnitCost = (it) => Math.round(it.cost * foodEcon() / 10) * 10;
const foodExpected = (it) => Math.round(it.base * (chosen("location")?.fx.tolerance || curCity().tol || 1) / 50) * 50;
const foodPrice = (it) => state.foodPrices?.[it.id] || foodExpected(it);
const foodPriceFactor = (it) => priceFactor(foodPrice(it), foodExpected(it));
function foodAvgFactor() {
  const foods = unlockedFoodItems();
  if (!foods.length) return 1;
  const w = foods.reduce((a, it) => a + it.pop, 0) || 1;
  return foods.reduce((a, it) => a + it.pop * foodPriceFactor(it), 0) / w;
}

// Что допродаём тапом по гостю: позицию еды с витрины, если витрина есть, иначе сироп
function upsellItem(s = shopStats()) {
  const foods = unlockedFoodItems();
  if (s.pastry.rate > 0 && foods.length) {
    const stocked = typeof foodQty === "function" ? foods.filter((it) => foodQty(it.id) >= 1) : [];
    const it = (stocked.length ? stocked : foods)[0];
    return { icon: it.icon, name: it.name, price: foodPrice(it), cost: foodUnitCost(it), pastry: true };
  }
  return RUSH.syrup;
}
// Рекорд по чашкам среди всех прошлых дней
function isRecordDay(d) {
  const prev = state.history.filter((h) => h.day < d.dayNum);
  return d.dayNum > 2 && prev.length > 0 && d.totals.served > Math.max(...prev.map((h) => h.served));
}

// Общий множитель закупочных цен: персонаж, улучшения, сложность, город
const inflation = () => 1 + Math.min(diff().inflationCap || 0, Math.floor(state.dayNum / CONFIG.monthDays) * (diff().inflation || 0)); // сложная: закупки дорожают каждый месяц
const cupEcon = () => inflation() * (1 - bonus("economy") / 100) * (1 + (pFx("cupCostPct") + regFx("cupCostPct") + netFx("cupCostPct") + (typeof waveFx === "function" ? waveFx("cupCostPct") : 0) + (seasonOf((state.dayNum || 0) + 1).cupCostPct || 0)) / 100) * diff().costs * (curCity().cost || 1);
// Себестоимость одной чашки по статьям (рецептура напитка × цены выбранных поставщиков)
function itemParts(it) {
  const econ = cupEcon();
  const bean = costCup(chosen("beans") || {}), milk = costCup(chosen("milk") || {}), cups = costCup(chosen("cups") || {});
  return [
    { id: "bean", name: `Зерно, ${it.g} г`, v: bean * it.g / ECON.beanDose },
    { id: "milk", name: `Молоко, ${it.ml} мл`, v: milk * it.ml / ECON.milkDose },
    { id: "cup", name: "Стакан, крышка, держатель", v: cups * (it.cup ?? 1) },
    { id: "cons", name: "Сахар, палочка, салфетка, вода, фильтр", v: it.cons ?? 60 },
    { id: "extra", name: "Добавки (сливки, матча, какао, лёд, чай…)", v: it.extra || 0 },
    { id: "syrup", name: "Сироп", v: it.syrup || 0 },
  ].filter((p) => p.v > 0).map((p) => ({ ...p, v: p.v * econ }));
}
const itemCost = (it) => itemParts(it).reduce((s, p) => s + p.v, 0);
const shareClass = (pct) => (pct <= ECON.shareGood ? "pos" : pct <= ECON.shareBad ? "warn" : "neg");
// Ожидания гостей считаем по главной точке; у филиала цены сами подстраиваются под район (shopStats: tolR)
const itemExpected = (it) => it.base * (chosen("location")?.fx.tolerance || 1);
// Насколько цена напитка отпугивает: 1 — нормально, меньше — дорого
const priceFactor = (price, exp) => clamp(1 - 1.2 * (price / exp - 1), 0.15, 1.4);

function menuStats(d = state.dayNum + 1) {
  const menu = menuOf();
  const sk = seasonKey(d);
  let wAll = 0, wOn = 0, sumShare = 0, sumP = 0, sumC = 0, sumNC = 0, gapW = 0;
  const mix = [];
  for (const it of MENU_ITEMS) {
    if (drinkOff(it)) continue; // сезонный напиток — только пока идёт его событие или сезон, в «разнообразие» не входит
    const w = it.pop * (it.season?.[sk] ?? 1);
    const m = menu[it.id];
    if (!it.my || m?.on) wAll += w; // выключенный свой напиток разнообразие не портит
    if (!m?.on) continue;
    wOn += w;
    const exp = itemExpected(it);
    const share = w * priceFactor(m.price, exp);
    const parts = itemParts(it);
    const cost = parts.reduce((s, p) => s + p.v, 0);
    const nonStockCost = parts.filter((p) => p.id !== "bean" && p.id !== "milk").reduce((s, p) => s + p.v, 0);
    sumShare += share; sumP += share * m.price; sumC += share * cost; sumNC += share * nonStockCost;
    gapW += w * (m.price / exp - 1);
    mix.push({ id: it.id, share });
  }
  if (!sumShare) return { price: 0, cupCost: 0, nonStockCupCost: 0, expected: 1, gap: 2, factor: 0.1, mix: [] };
  const gap = gapW / wOn;
  const price = sumP / sumShare;
  mix.forEach((x) => (x.share /= sumShare));
  return {
    price, cupCost: sumC / sumShare, nonStockCupCost: sumNC / sumShare, gap, expected: price / (1 + gap),
    factor: 0.65 + 0.35 * Math.min(1, wOn / wAll / 0.8), // мало напитков — часть гостей уходит
    mix,
  };
}

// ---------- Конкурент ----------
const rivalActive = () => state.rival && !state.rival.closed;
function rivalNow(d = state.dayNum + 1) {
  const r = state.rival;
  const st = r.strategy && (r.strategy.days === 0 || d <= r.stratUntil) ? r.strategy : null;
  return { gap: r.price - 1 + (st && st.days ? st.price : 0), quality: r.quality, pull: st?.pull || 0, rating: 2.5 + r.quality / 40, st };
}
// На сколько % конкурент забирает гостей
function rivalPct(s = shopStats(), d = state.dayNum + 1) {
  if (!rivalActive()) return 0;
  const rv = rivalNow(d);
  let pct = clamp(8 + rv.pull + (s.priceGap - rv.gap) * 25 + (rv.quality - s.quality) / 3, 0, 35) * (diff().rival || 1);
  if (d <= (state.rival.counterUntil || 0)) pct *= 0.4;
  return Math.round(pct);
}

const bargainChance = () => clamp(Math.round(25 + bonus("negotiation") + bonus("luck") / 2), 5, 90);
const investorChance = () => clamp(Math.round(10 + bonus("investor") + bonus("reputation") / 2 + bonus("luck") / 4), 3, 85);
const rollChance = (r) => clamp(Math.round(r.base + bonus(r.stat) + bonus("luck") / 4), 5, 95);
const daysToMonthEnd = () => CONFIG.monthDays - (state.dayNum % CONFIG.monthDays);
const daysToTax = () => CONFIG.taxPeriod - (state.dayNum % CONFIG.taxPeriod);

