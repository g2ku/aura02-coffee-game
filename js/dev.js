// ============================================================
//  Aura02 Coffee — экран «Для разработчика» (этап 10)
//  Открывается в ?test, а в обычной игре — после 7 быстрых тапов по строке «Версия» в настройках.
//  Показывает воронку, время на экранах и последние события; «Скопировать отчёт» кладёт короткий текст в буфер (его присылают в Telegram).
// ============================================================
const devOn = () => TEST_MODE || state.dev === true;
let verTaps = 0, verAt = 0;

const devScreens = {
  dev() {
    const a = anGet();
    const funnel = logFunnel().map(([, label, v]) => `<div class="kv"><span>${label}</span><b class="${v === "не дошёл" ? "no" : ""}">${v}</b></div>`).join("");
    const top = logTopScreens(8);
    const maxSec = top.length ? top[0][1][0] : 1;
    const topHtml = top.length ? top.map(([s, r]) => `
      <div class="up"><div class="kv"><span>${esc(screenName(s))}</span><b>${fmtMin(r[0])} · ${r[1]}×</b></div>
      <span class="meter"><i style="width:${Math.max(3, Math.round((r[0] / maxSec) * 100))}%"></i></span></div>`).join("") : `<p class="muted">Пока пусто — поиграй пару минут.</p>`;
    const recent = logRecent(20).map((r) => `<li>${esc(logLine(r))}</li>`).join("");
    const cl = Object.entries(a.cl).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([s, n]) => `${esc(screenName(s))} ×${n}`).join(", ");
    return `
      <section class="screen">
        <p class="step">Для разработчика</p>
        <h2>🛠️ Отчёт игрока</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="panel compact">
          <div class="kv"><span>Версия игры</span><b>v${GAME_VERSION}</b></div>
          <div class="kv"><span>Сейчас</span><b>ур. ${curLevel()} · день ${state.dayNum} · точек ${pointCount()}</b></div>
          <div class="kv"><span>Играл</span><b>${fmtMin(logPlaySec())} · ${a.ses} ${a.ses === 1 ? "сессия" : "сессий"}</b></div>
          <div class="kv"><span>Часы пик</span><b>сыграно ${a.pk[0]} · пропущено ${a.pk[1]}${a.pk[0] ? ` · ${Math.round(a.pk[2] / a.pk[0])}%` : ""}</b></div>
          ${cl ? `<div class="kv"><span>Закрыл игру на</span><b>${cl}</b></div>` : ""}
        </div>
        <div class="panel dev-funnel">
          <h3>Воронка</h3>
          <p class="muted">День и минуты игры, когда впервые дошёл до шага.</p>
          ${funnel}
        </div>
        <div class="panel">
          <h3>Где проводит время</h3>
          ${topHtml}
        </div>
        <div class="panel">
          <h3>Последние события (20)</h3>
          ${recent ? `<ul class="dev-log">${recent}</ul>` : `<p class="muted">Журнал пуст.</p>`}
          <p class="muted">В журнале ${(state.log || []).length} из ${LOG_MAX} записей, ${(JSON.stringify(state.log || []).length / 1024).toFixed(1)} КБ.</p>
        </div>
        <div class="panel">
          <h3>📨 Отчёт для владельца</h3>
          <p class="muted">Без имени и личных данных, только цифры игры. Скопируй и отправь в Telegram.</p>
          <button class="btn primary" data-action="dev-copy">Скопировать отчёт</button>
          ${state.devRep ? `<textarea id="devRep" class="code dev-rep" readonly>${esc(logReport())}</textarea>` : ""}
        </div>
        <div class="panel danger">
          <h3>🧹 Журнал</h3>
          ${state.devAsk
            ? `<p class="muted">Воронка, время на экранах и события сотрутся. Сама игра останется.</p><div class="row"><button class="btn small ghost" data-action="dev-clear-no">Отмена</button><button class="btn small danger" data-action="dev-clear">Да, очистить</button></div>`
            : `<button class="btn small ghost" data-action="dev-clear-ask">Очистить журнал</button>`}
        </div>
      </section>
      ${bar(backBtn())}`;
  },
};

const devActions = {
  "ver-tap": () => {
    const now = Date.now();
    verTaps = now - verAt > 1500 ? 1 : verTaps + 1;
    verAt = now;
    if (verTaps >= 7 && !state.dev) { verTaps = 0; haptic("medium"); keepScroll({ dev: true, toast: "🛠️ Режим разработчика включён. Кнопка — ниже, в этих же настройках." }); }
  },
  "open-dev": () => { window.scrollTo(0, 0); go({ screen: "dev", toast: "", devRep: false, devAsk: false }); },
  "dev-copy": () => {
    const text = logReport();
    const show = (msg) => keepScroll({ devRep: true, toast: msg });
    const fallback = () => { show("📋 Выдели текст ниже и скопируй вручную."); setTimeout(() => document.getElementById("devRep")?.select(), 50); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => show("📋 Отчёт скопирован. Вставь его в Telegram и отправь."), fallback);
    else fallback();
  },
  "dev-clear-ask": () => keepScroll({ devAsk: true }),
  "dev-clear-no": () => keepScroll({ devAsk: false }),
  "dev-clear": () => {
    const dev = state.dev;
    state.log = []; state.an = {}; anGet(); logMigrate();
    logSessionStart();
    keepScroll({ log: state.log, an: state.an, dev, devAsk: false, devRep: false, toast: "🧹 Журнал очищен." });
  },
};
