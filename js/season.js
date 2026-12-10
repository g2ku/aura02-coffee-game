// ============================================================
//  Aura02 Coffee — сезон: путь наград на 4 недели (этап 13)
//  Грузится после questui.js. Баланс и тексты — PASS, PASS_STEPS, PASS_THEMES в data.js.
//
//  Как это устроено:
//   • Окна по PASS.days реальных дней идут подряд от PASS.anchor, общие для всех игроков. Тема — по месяцу середины окна.
//   • state.pass = { n — номер окна, seen — последний день сезона, когда открывали игру, day — для дневных лимитов,
//     pk/gs — часов пик и гостей за день, rest — запас «свежих сил», pts — очки, step — выдано ступеней, news — что не показано }.
//   • Очки: passAdd("quest", сложность) из questEvent, passAdd("peak", доля довольных) из peakFinish, passAdd("guest") из regCorrect.
//   • Награды выдаются сами, как только набрана ступень, — ничего не сгорает. Платной дорожки нет.
//   • Открывается вместе с заданиями дня. Дата — qNow() (в ?test можно подменить: &date=2027-01-20).
// ============================================================

const passUtc = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
// Номер окна и день в нём (1…28)
function passWhen(d = qNow()) {
  const x = passUtc(d.getFullYear(), d.getMonth() + 1, d.getDate()) - passUtc(...PASS.anchor);
  const n = Math.floor(x / PASS.days);
  return { n, day: x - n * PASS.days + 1 };
}
const passDate = (n, day) => new Date((passUtc(...PASS.anchor) + n * PASS.days + day - 1) * 864e5);
function passThemeOf(n) {
  const month = passDate(n, 15).getUTCMonth() + 1;
  return Object.keys(PASS_THEMES).find((k) => PASS_THEMES[k].months.includes(month));
}
const passOpen = () => !!state.pass && isUnlocked("feature", "quests");
// Тема идущего сейчас сезона у этого игрока ("" — сезон ещё не открыт)
const passTheme = () => (state.pass && state.pass.n === passWhen().n ? passThemeOf(state.pass.n) : "");
const passStepNow = () => (passTheme() ? state.pass.step : 0);
const passDecorAll = () => Object.values(PASS_THEMES).flatMap((t) => t.decor);
const passMult = (day) => (day >= PASS.doubleFrom ? 2 : 1);
const passEndText = (n) => { const d = passDate(n, PASS.days); return `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`; };

// Старые сохранения: поля нет — сезон появится сам при первом passSync()
function migratePass() {
  state.recFrame = state.recFrame || "";
  const p = state.pass;
  state.pass = p && typeof p === "object" && Number.isFinite(p.n)
    ? { n: p.n, seen: p.seen || 1, day: p.day || 1, pk: p.pk || 0, gs: p.gs || 0, rest: p.rest || 0, pts: p.pts || 0, step: p.step || 0, news: p.news || [] }
    : null;
}

// Новый сезон / новый день сезона
function passSync() {
  if (!isUnlocked("feature", "quests")) return;
  const w = passWhen();
  if (!state.pass || state.pass.n !== w.n) {
    state.pass = { n: w.n, seen: 0, day: 0, pk: 0, gs: 0, rest: 0, pts: 0, step: 0, news: [] };
    const drink = PASS_THEMES[passThemeOf(w.n)].drink;
    if (Object.values(PASS_THEMES).some((t) => t.guest === state.regGuaranteed)) state.regGuaranteed = ""; // гость прошлого сезона не приходит вне сезона
    questMenuSync(); // прошлый лимитированный напиток убираем, новый включаем
    if (state.menu?.[drink]) state.menu = { ...state.menu, [drink]: { ...state.menu[drink], on: true } };
  }
  const p = state.pass;
  if (p.day === w.day) return;
  const missed = Math.max(0, w.day - p.seen - 1);
  p.rest = Math.min(PASS.fresh.cap, p.rest + missed * PASS.fresh.per);
  p.seen = Math.max(p.seen, w.day);
  p.day = w.day; p.pk = 0; p.gs = 0;
}

// Выдать награду ступени i (0…29), вернуть подпись
function passGrant(i) {
  const r = PASS_STEPS[i], th = PASS_THEMES[passThemeOf(state.pass.n)], got = [];
  const cosm = (id) => { state.cosm = { ...(state.cosm || {}), [id]: true }; };
  const dup = () => { addBeans(PASS.dupBeans); got.push(`+${beanText(PASS.dupBeans)}`); };
  if (r.decor != null) {
    const d = th.decor[r.decor];
    if (ownsCosm(d.id)) dup(); else { cosm(d.id); got.push(`${d.icon} ${d.name}`); }
  }
  if (r.guest) {
    const g = regById(th.guest);
    if (regOf(g.id).fr >= GUESTS.friendMax) dup();
    else { if (!state.regGuaranteed && albumOpen()) state.regGuaranteed = g.id; got.push(`${g.icon} ${firstName(g)} заглянет в гости`); }
  }
  if (r.frame) {
    const key = passThemeOf(state.pass.n), id = "sf_" + key;
    if (ownsCosm(id)) dup(); else { cosm(id); state.recFrame = key; got.push(`🖼️ рамка «${th.frame.name}» в рекордах`); }
  }
  if (r.b) { addBeans(r.b); got.push(`+${beanText(r.b)}`); }
  if (r.xp) { addXp(r.xp, { nosave: true, noQuest: true }); got.push(`+${r.xp} XP`); }
  return got.join(", ");
}

// Начислить очки. kind: quest (arg — сложность), peak (arg — доля довольных), guest
function passAdd(kind, arg) {
  if (!state.xpVer || !isUnlocked("feature", "quests")) return 0;
  passSync();
  const p = state.pass;
  let base = 0;
  if (kind === "quest") base = PASS.quest[arg] || 0;
  else if (kind === "peak") { if (p.pk >= PASS.peakCap) return 0; p.pk++; base = PASS.peak + (arg >= PASS.goodQ ? PASS.peakGood : 0); }
  else if (kind === "guest") { if (p.gs >= PASS.guestCap) return 0; p.gs++; base = PASS.guest; }
  if (!base || p.step >= PASS_STEPS.length) return 0;
  const bonus = Math.min(p.rest, base * passMult(p.day));
  p.rest -= bonus;
  const gain = base * passMult(p.day) + bonus;
  p.pts = Math.min(PASS_STEPS.length * PASS.stepPts, p.pts + gain);
  while (p.step < PASS_STEPS.length && p.pts >= (p.step + 1) * PASS.stepPts) {
    const i = p.step++;
    p.news = [...p.news, `Ступень ${i + 1}: ${passGrant(i)}`].slice(-8);
    if (typeof document !== "undefined" && document.querySelector(".scene-slot")) popText("🎟️ новая награда!", "note");
  }
  return gain;
}

// ---------- Интерфейс ----------
function passMini() {
  if (!passOpen() || !passTheme()) return "";
  const p = state.pass, th = PASS_THEMES[passTheme()], max = PASS_STEPS.length;
  const done = p.step >= max;
  return `
    <div class="panel pass-mini" data-action="open-pass" role="button" aria-label="Путь наград">
      <div class="kv"><h3>${th.icon} ${th.name}</h3><b class="gold">${p.step} / ${max}</b></div>
      <span class="meter"><i style="width:${done ? 100 : (p.pts % PASS.stepPts) / PASS.stepPts * 100}%"></i></span>
      <div class="kv"><span class="muted">${done ? "Всё собрано!" : `ещё ${daysWord(PASS.days - p.day + 1)}${passMult(p.day) > 1 ? " · очки ×2" : ""}`}</span>${p.news.length ? `<b class="gold">🎁 новые награды</b>` : `<span class="muted">подробнее ›</span>`}</div>
    </div>`;
}

function passStepView(r, i) {
  const th = PASS_THEMES[passTheme()], p = state.pass;
  let icon = r.b ? BEANS.icon : "⭐", text = [r.b ? `${r.b} зёрен` : "", r.xp ? `${r.xp} XP` : ""].filter(Boolean).join(" · ");
  if (r.decor != null) { const d = th.decor[r.decor]; icon = d.icon; text = `Декор: ${d.name}`; }
  if (r.guest) { const g = regById(th.guest); icon = g.icon; text = `Особый гость: ${firstName(g)}`; }
  if (r.frame) { icon = th.frame.icon; text = `Рамка в рекордах «${th.frame.name}» · ${r.b} зёрен`; }
  const got = i < p.step;
  return `<div class="pass-step ${got ? "got" : i === p.step ? "next" : ""} ${r.decor != null || r.guest || r.frame ? "big" : ""}">
    <small class="muted">${i + 1}</small><span>${icon}</span><span>${esc(text)}</span><b>${got ? "✅" : `<small class="muted">${(i + 1) * PASS.stepPts}</small>`}</b></div>`;
}

const passScreens = {
  pass() {
    passSync();
    if (!passOpen()) return `<section class="screen"><h2>🎟️ Путь наград</h2><p class="muted">${lockText("feature", "quests")}.</p></section>${bar(backBtn())}`;
    const p = state.pass, th = PASS_THEMES[passTheme()], max = PASS_STEPS.length;
    const drink = MENU_ITEMS.find((x) => x.id === th.drink), guest = regById(th.guest);
    const news = p.news;
    p.news = [];
    return `
      <section class="screen">
        <p class="step">Путь наград до ${passEndText(p.n)} · по настоящему календарю</p>
        <h2>${th.icon} ${th.name}</h2>
        ${news.length ? `<p class="note">${news.map(esc).join("<br/>")}</p>` : ""}
        <p class="muted">${th.text}</p>
        <div class="hud two">
          <div><small>Ступень</small><b class="gold">${p.step} / ${max}</b></div>
          <div><small>${p.step >= max ? "Очки" : "До следующей"}</small><b>${p.step >= max ? p.pts : (p.step + 1) * PASS.stepPts - p.pts}</b></div>
        </div>
        <span class="meter big"><i style="width:${p.pts / (max * PASS.stepPts) * 100}%"></i></span>
        ${passMult(p.day) > 1 ? `<p class="note">🔥 Последняя неделя: все очки ×2!</p>` : `<p class="muted">С ${PASS.doubleFrom}-го дня пути (сейчас ${p.day}-й) все очки удваиваются.</p>`}
        ${p.rest > 0 ? `<p class="note">💪 Свежие силы: следующие ${p.rest} очков придут вдвойне.</p>` : ""}
        <div class="chips"><span class="chip">${drink.icon} в меню: ${esc(drink.name)}</span><span class="chip">${regIco(guest, "inl")} гость: ${esc(firstName(guest))}</span></div>
        <div class="panel">
          <h3>Как набрать очки</h3>
          <div class="kv"><span>📋 Задания дня</span><b>${Object.values(PASS.quest).join(" / ")}</b></div>
          <div class="kv"><span>🔥 Час пик <small class="muted">до ${PASS.peakCap} в день</small></span><b>${PASS.peak} (+${PASS.peakGood})</b></div>
          <div class="kv"><span>⭐ Угадать гостя <small class="muted">до ${PASS.guestCap} в день</small></span><b>${PASS.guest}</b></div>
          <p class="muted">Бонус за час пик — если довольны ${Math.round(PASS.goodQ * 100)}% гостей. Пропустил день — копятся «свежие силы» (до ${PASS.fresh.cap}). Награды приходят сами.</p>
        </div>
        ${state.recFrame || passFramePick() ? `<button class="btn small ghost" data-action="open-frrecords">🏆 Посмотреть рекорды в рамке</button>` : ""}
        <div class="pass-list">${PASS_STEPS.map(passStepView).join("")}</div>
      </section>
      ${bar(backBtn())}`;
  },
};

// Выбор рамки на экране «Рекорды»
function passFramePick() {
  const owned = Object.keys(PASS_THEMES).filter((k) => ownsCosm("sf_" + k));
  if (!owned.length) return "";
  return `<div class="chips">${owned.map((k) => `<button class="btn small ${state.recFrame === k ? "primary" : "ghost"}" data-action="rec-frame" data-id="${k}">${PASS_THEMES[k].frame.icon} ${PASS_THEMES[k].frame.name}</button>`).join("")}</div>`;
}

const passActions = {
  "open-pass": () => { Sound.click(); window.scrollTo(0, 0); go({ screen: "pass", toast: "" }); save(); },
  "rec-frame": (el) => { haptic(); keepScroll({ recFrame: state.recFrame === el.dataset.id ? "" : el.dataset.id }); },
};
