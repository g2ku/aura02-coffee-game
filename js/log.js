// ============================================================
//  Aura02 Coffee — локальный журнал событий и воронка (этап 10)
//  Сервера нет: всё лежит в сохранении. Игрок сам копирует отчёт и присылает владельцу (экран «Для разработчика», js/dev.js).
//  Два хранилища, оба маленькие:
//   • state.log — кольцевой буфер последних LOG_MAX записей. Запись = массив [k, t, …] с короткими ключами:
//       s старт сессии [t, день, ур, касса_тыс]            e конец сессии (игру свернули/закрыли) [t, сек, день, ур, касса_тыс, экран]
//       v экран закрыт [t, экран, сек]                      d день закрыт [t, день, ур, касса_тыс, прибыль_тыс]
//       p час пик [t, «g»сыграл/«s»пропустил, час, % довольных, комбо]   l новый уровень [t, ур, день]
//       b точка открыта [t, район, день, точек]             f престиж [t, город, день, звёзд]
//       r спасение (касса ушла в минус) [t, день, касса_тыс]  n займ взят [t, вид, сумма_тыс]   k банкротство [t, день]   w победа [t, день]
//     t — секунды от первого запуска (state.an.t0).
//   • state.an — итоги, которые не должны потеряться, когда буфер прокрутится: воронка, время по экранам, пики, закрытия.
//  Любая запись обёрнута в try: журнал не имеет права сломать игру.
// ============================================================
const LOG_MAX = 500;
const GAME_VERSION = "0.15";
const LOG_FUNNEL = [ // ключ в an.ms → подпись
  ["l3", "Уровень 3"], ["l5", "Уровень 5"], ["l10", "Уровень 10"], ["l15", "Уровень 15"],
  ["pk", "Первый час пик (сыграл сам)"], ["b2", "2-я точка"], ["b3", "3-я точка"], ["pr", "Престиж «Франшиза»"],
];
const SCREEN_NAMES = {
  intro: "Заставка", choose: "Выбор характера", name: "Имя", story: "Предыстория", setup: "Подготовка", summary: "Сводка",
  hub: "Главная", upgrades: "Улучшения", price: "Меню", finance: "Финансы", reports: "Отчёты", day: "День", results: "Итоги дня", report: "Месячный отчёт",
  graceend: "Конец каникул", taxpaid: "Налог", event: "Событие", style: "Стиль", album: "Альбом гостей", levels: "Уровни", settings: "Настройки", team: "Команда",
  rescue: "Спасение", victory: "Победа", bankrupt: "Банкротство", network: "Сеть", branch: "Филиал", quests: "Задания", beans: "Зёрна",
  franchise: "Франшиза", invest: "Вложения сети", frperks: "Перки", frsell: "Продажа сети", frrecords: "Рекорды", frcities: "Города", dev: "Для разработчика", friends: "Друзья",
};
const screenName = (s) => SCREEN_NAMES[s] || s;

// Часы журнала. В браузере — настоящие; бот (tools/bot-lib.js) подставляет виртуальные (__logClock), чтобы минуты игры были осмысленными
const logMs = () => (typeof __logClock === "number" ? __logClock : Date.now());
const logNow = () => Math.floor(logMs() / 1000);
let logCur = null, logCurAt = 0, logSesAt = 0, logPaused = false;

// Итоги: создаём недостающие поля (старые сохранения, облако, ручной импорт)
function anGet() {
  let a = state.an;
  if (!a || typeof a !== "object") a = state.an = {};
  if (!a.t0) a.t0 = logNow();
  a.sec = a.sec || 0; a.ses = a.ses || 0;
  if (!a.ms || typeof a.ms !== "object") a.ms = {};
  if (!a.scr || typeof a.scr !== "object") a.scr = {};
  if (!a.cl || typeof a.cl !== "object") a.cl = {};
  if (!Array.isArray(a.pk)) a.pk = [0, 0, 0]; // сыграно, пропущено, сумма % довольных
  return a;
}
// Секунд в игре с экраном «вживую» (закрытые сессии + текущая)
const logPlaySec = () => anGet().sec + (logSesAt && !logPaused ? Math.max(0, Math.round((logMs() - logSesAt) / 1000)) : 0);

function logEv(k, ...v) {
  try {
    if (!Array.isArray(state.log)) state.log = [];
    state.log.push([k, logNow() - anGet().t0, ...v]);
    if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
  } catch (_) {}
}
const kilo = (n) => (Number.isFinite(n) ? Math.round(n / 1000) : 0);

// Первый раз дошёл до вехи: запоминаем день и минуты игры
function anMark(key) {
  try {
    const a = anGet();
    if (!a.ms[key]) a.ms[key] = [state.dayNum || 0, logPlaySec()];
  } catch (_) {}
}
function logLevel(n) {
  try {
    logEv("l", n, state.dayNum);
    anGet().ll = [n, state.dayNum || 0, logPlaySec()];
    if ([3, 5, 10, 15].includes(n)) anMark("l" + n);
  } catch (_) {}
}
function logDay(d) {
  try { logEv("d", state.dayNum, curLevel(), kilo(state.cash), kilo(d?.profit || 0)); } catch (_) {}
}
function logPeak(played, hour, q, combo) {
  try {
    const a = anGet();
    if (played) { a.pk[0]++; a.pk[2] += q; logEv("p", "g", hour, q, combo); anMark("pk"); } else { a.pk[1]++; logEv("p", "s", hour); }
  } catch (_) {}
}
function logBranch(loc) {
  try {
    logEv("b", loc, state.dayNum, pointCount());
    if (pointCount() >= 2) anMark("b2");
    if (pointCount() >= 3) anMark("b3");
  } catch (_) {}
}
function logPrestige(city, stars) {
  try { logEv("f", city, state.dayNum, stars); anMark("pr"); anGet().circ = (anGet().circ || 0) + 1; } catch (_) {}
}

// ---------- Экраны: сколько времени провёл на каждом ----------
function logCloseVisit(now = logMs()) {
  if (!logCur) return;
  const dur = clamp(Math.round((now - logCurAt) / 1000), 0, 600); // «забытое» открытое окно считаем не дольше 10 минут
  const a = anGet(), r = a.scr[logCur] || (a.scr[logCur] = [0, 0]);
  r[0] += dur; r[1]++;
  if (dur >= 2) logEv("v", logCur, dur);
  logCur = null;
}
// Вызывается из render() при каждой отрисовке: нас интересует только смена экрана
function logScreen() {
  try {
    const s = state.screen;
    if (logCur === s || logPaused) return;
    logCloseVisit();
    logCur = s; logCurAt = logMs();
    if (s === "bankrupt") logEv("k", state.dayNum);
    else if (s === "victory") logEv("w", state.dayNum);
    else if (s === "rescue") logEv("r", state.dayNum, kilo(state.cash));
  } catch (_) {}
}

// ---------- Сессии ----------
// Сохраняем журнал при сворачивании. Но только если в хранилище лежит наше же сохранение (то же savedAt): если его подменили снаружи
// (qa.load, импорт, другая вкладка), поверх писать нельзя.
function logPersist() {
  try {
    const cur = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (cur && cur.savedAt !== state.savedAt) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (_) {}
}
function logSessionStart() {
  const a = anGet();
  a.ses++; logSesAt = logMs(); logPaused = false;
  logCur = state.screen; logCurAt = logSesAt;
  logEv("s", state.dayNum || 0, curLevel(), kilo(state.cash));
}
// Игру свернули или закрыли: пишем, на каком экране это случилось (и шла ли в этот момент игра в часе пик)
function logSessionEnd() {
  try {
    if (logPaused) return;
    const a = anGet(), where = state.screen + (state.screen === "day" && Peak.run ? "*" : "");
    logCloseVisit();
    const sec = Math.max(0, Math.round((logMs() - logSesAt) / 1000));
    a.sec += sec; logPaused = true;
    a.cl[state.screen] = (a.cl[state.screen] || 0) + 1;
    logEv("e", sec, state.dayNum || 0, curLevel(), kilo(state.cash), where);
    logPersist();
  } catch (_) {}
}
function logInit() {
  try {
    logMigrate();
    logSessionStart();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) logSessionEnd();
      else if (logPaused) { logSessionStart(); }
    });
    window.addEventListener?.("pagehide", logSessionEnd);
  } catch (_) {}
}

// ---------- Миграция: старые сохранения (без журнала) и облако ----------
function logMigrate() {
  try {
    if (!Array.isArray(state.log)) state.log = [];
    state.log = state.log.filter((r) => Array.isArray(r) && typeof r[0] === "string").slice(-LOG_MAX);
    const a = anGet();
    if (!PLAYING.includes(state.screen) && !state.dayNum) return;
    // Что игрок уже успел до появления журнала: дня и минут мы не знаем — ставим отметку «раньше журнала» (день -1)
    const back = (key, ok) => { if (ok && !a.ms[key]) a.ms[key] = [-1, 0]; };
    const lvl = state.xpVer ? curLevel() : 0;
    for (const n of [3, 5, 10, 15]) back("l" + n, lvl >= n);
    back("pk", (state.peakPlayed || 0) > 0);
    back("b2", pointCount() >= 2); back("b3", pointCount() >= 3);
    back("pr", (state.fr?.circles || 0) > 0);
  } catch (_) {}
}

// ---------- Текст для экранов и отчёта ----------
const fmtMin = (sec) => { const m = Math.round(sec / 60); return m < 1 ? `${sec} с` : m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`; };
const logClock = (t) => { const d = new Date((anGet().t0 + t) * 1000), p = (n) => String(n).padStart(2, "0"); return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };
function logLine(r) {
  const [k, t, ...v] = r;
  const m = (x) => `${(x < 0 ? "−" : "") + fmt(Math.abs(x))} тыс`;
  const txt = {
    s: () => `▶ зашёл (день ${v[0]}, ур. ${v[1]}, касса ${m(v[2])})`,
    e: () => `⏹ вышел после ${fmtMin(v[0])} · день ${v[1]}, ур. ${v[2]}, касса ${m(v[3])} · экран «${screenName(String(v[4]).replace("*", ""))}»${String(v[4]).endsWith("*") ? " (посреди часа пик)" : ""}`,
    v: () => `👁 «${screenName(v[0])}» — ${v[1]} с`,
    d: () => `☀️ день ${v[0]} закрыт · ур. ${v[1]}, касса ${m(v[2])}, прибыль ${m(v[3])}`,
    p: () => (v[0] === "g" ? `🔥 час пик ${v[1]}:00 сыграл — ${v[2]}% довольных, комбо ${v[3]}` : `⏭ час пик ${v[1]}:00 пропустил`),
    l: () => `⭐ уровень ${v[0]} (день ${v[1]})`,
    b: () => `🏙️ открыта точка «${v[0]}» (день ${v[1]}, всего ${v[2]})`,
    f: () => `🏆 престиж → ${v[0]} (день ${v[1]}, звёзд ${v[2]})`,
    r: () => `🆘 касса в минусе (день ${v[0]}, ${m(v[1])})`,
    n: () => `💳 займ «${v[0]}» ${m(v[1])}`,
    k: () => `💥 банкротство (день ${v[0]})`,
    w: () => `🎉 победа (день ${v[0]})`,
  }[k];
  return `${logClock(t)} ${txt ? txt() : k}`;
}
const logRecent = (n = 20) => (state.log || []).slice(-n).reverse();

// Воронка: [ключ, подпись, текст]
function logFunnel() {
  const a = anGet();
  return LOG_FUNNEL.map(([key, label]) => {
    const m = a.ms[key];
    return [key, label, !m ? "не дошёл" : m[0] < 0 ? "до журнала" : `день ${m[0]} · ${fmtMin(m[1])}`];
  });
}
function logTopScreens(n = 8) {
  return Object.entries(anGet().scr).filter(([, r]) => r[0] > 0).sort((x, y) => y[1][0] - x[1][0]).slice(0, n);
}

// Короткий отчёт для Telegram. Без имени, без id и без ссылок: только цифры игры.
function logReport() {
  const a = anGet();
  const L = [];
  L.push(`📊 Aura02 · отчёт игрока · v${GAME_VERSION} · ${logClock(logNow() - a.t0).slice(0, 5)}`);
  const city = typeof curCity === "function" ? curCity().name : "";
  L.push(`Сейчас: ур. ${curLevel()}, день ${state.dayNum}, точек ${pointCount()}, касса ${fmt(kilo(state.cash))} тыс, ${city}, ${diff().name}`);
  L.push(`Играл: ${fmtMin(logPlaySec())} за ${a.ses} ${a.ses === 1 ? "сессию" : "сессий"} (с ${logClock(0).slice(0, 5)})`);
  L.push("");
  L.push("Воронка (день · минут в игре):");
  logFunnel().forEach(([, label, v]) => L.push(` • ${label}: ${v}`));
  if (a.ll) L.push(`Последний уровень: ${a.ll[0]} (день ${a.ll[1]}), с тех пор ${fmtMin(Math.max(0, logPlaySec() - a.ll[2]))} игры`);
  L.push("");
  L.push("Время на экранах:");
  logTopScreens().forEach(([s, r]) => L.push(` • ${screenName(s)}: ${fmtMin(r[0])} (×${r[1]})`));
  const [pg, ps, pq] = a.pk;
  L.push("");
  L.push(`Часы пик: сыграно ${pg}, пропущено ${ps}${pg ? `, довольных в среднем ${Math.round(pq / pg)}%` : ""}`);
  const cl = Object.entries(a.cl).sort((x, y) => y[1] - x[1]).slice(0, 4);
  if (cl.length) L.push(`Закрыл игру на экранах: ${cl.map(([s, n]) => `${screenName(s)} ×${n}`).join(", ")}`);
  L.push("");
  L.push("Последние события:");
  logRecent(10).forEach((r) => L.push(" " + logLine(r)));
  return L.join("\n");
}
