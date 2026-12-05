// ============================================================
//  Aura02 Coffee — проверка интерфейса в браузере (этап 9). Не часть игры: подключается вручную из консоли.
//  Запуск (игра открыта как http://localhost:ПОРТ/?test):
//    fetch("/tools/qa-audit.js").then((r) => r.text()).then(eval)
//  Дальше в консоли:
//    qa.audit()   — проверка текущего экрана: горизонтальный скролл, цели нажатия < 44px, обрезанный текст, выход за ширину
//    qa.sweep()   — прогон всех «статичных» экранов (главная, улучшения, цены, финансы, отчёты, стиль, альбом, уровни, настройки, команда, сеть, задания, зёрна, франшиза…)
//    qa.load(имя) — загрузить сохранение из tools/saves/<имя>.json и перезапустить игру (например qa.load("stage8-balance"))
//  Ширину экрана задаёт сам браузер (DevTools → режим устройства 375 и 320).
// ============================================================
window.qa = (() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  // Размер зоны нажатия: сам элемент или его невидимое расширение ::after (так сделаны переключатели и крестики)
  const hit = (e) => {
    const r = e.getBoundingClientRect(); let w = r.width, h = r.height;
    const p = getComputedStyle(e, "::after");
    if (p.content !== "none" && p.position === "absolute") { w = Math.max(w, parseFloat(p.width) || 0); h = Math.max(h, parseFloat(p.height) || 0); }
    return [w, h];
  };
  const scrollAncestor = (e) => { for (let p = e.parentElement; p && p.id !== "app"; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  function audit() {
    // анимации «pop» временно масштабируют кнопки — выключаем, чтобы мерить честные размеры
    if (!document.getElementById("qa-noanim")) { const st = document.createElement("style"); st.id = "qa-noanim"; st.textContent = "*{animation:none!important;transition:none!important}"; document.head.appendChild(st); }
    const W = innerWidth, out = { screen: state.screen, width: W, hscroll: document.documentElement.scrollWidth > W + 1, small: [], clipped: [], wide: [] };
    document.querySelectorAll("button, [data-action], a[href], input, select, textarea").forEach((e) => {
      if (!vis(e) || e.disabled) return;
      const [w, h] = hit(e);
      if (h < 43.5 || w < 43.5) out.small.push(`${e.dataset.action || e.tagName}:${(e.textContent || e.className).trim().slice(0, 18)} ${Math.round(w)}x${Math.round(h)}`);
    });
    document.querySelectorAll("#app *").forEach((e) => {
      if (!vis(e) || e.closest("svg")) return;
      const cs = getComputedStyle(e);
      if ((cs.overflow === "hidden" || cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && e.scrollWidth > e.clientWidth + 2 && e.children.length < 3 && e.textContent.trim())
        out.clipped.push(`${e.tagName}.${e.className}<${e.parentElement.className}>:${e.textContent.trim().slice(0, 25)} ${e.scrollWidth}>${e.clientWidth}`);
      const r = e.getBoundingClientRect();
      // выход за правый край допустим только внутри горизонтально прокручиваемого ряда (например, «планы дня»)
      if (r.right > W + 1 && !scrollAncestor(e)) out.wide.push(`${e.tagName}.${String(e.className).slice(0, 20)} r=${Math.round(r.right)}`);
    });
    for (const k of ["small", "clipped", "wide"]) out[k] = [...new Set(out[k])].slice(0, 20);
    return out;
  }
  function sweep() {
    const skip = new Set(["intro", "story", "name", "choose", "setup", "summary", "day", "results", "report", "taxpaid", "event", "rescue", "bankrupt", "victory", "loan", "loans"]);
    const res = {};
    for (const k of Object.keys(screens)) {
      if (skip.has(k)) continue;
      try { state.screen = k; state.dayShown = 0; render(); const a = audit(); if (a.hscroll || a.small.length || a.clipped.length || a.wide.length) res[k] = a; }
      catch (e) { res[k] = "ОШИБКА " + e.message; }
    }
    state.screen = "hub"; render();
    return Object.keys(res).length ? res : "всё чисто";
  }
  async function load(name) {
    const text = await (await fetch(`/tools/saves/${name}.json`)).text();
    save = () => {}; // иначе игра при перезагрузке (visibilitychange) перезапишет сохранение текущим состоянием
    localStorage.setItem(SAVE_KEY, text);
    location.reload();
  }
  // Автоигра: проходит nDays дней (час пик играет, на выборах берёт первый доступный вариант) и проверяет каждый новый вид экрана.
  // Результат — qa.walkResult: { seen: {экран: "ok" | проблемы}, log, done }. Пока идёт, можно подглядывать в qa.walkResult.
  async function walk(nDays = 2) {
    const W = (qa.walkResult = { seen: {}, log: [], done: false }), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const note = (key) => { if (W.seen[key]) return; const a = audit(); W.seen[key] = a.hscroll || a.small.length || a.clipped.length || a.wide.length ? a : "ok"; };
    const q = (sel) => document.querySelector(sel), ok = (sel) => { const e = [...document.querySelectorAll(sel)].find((x) => !x.disabled); e?.click(); return !!e; };
    const start = state.dayNum;
    for (let i = 0; i < 9000 && !W.done; i++) {
      await sleep(100);
      if (LevelFx.open) { note("levelup"); ok(".lvl-overlay .btn.ghost") || ok(".lvl-overlay .btn.primary"); continue; }
      if (RegFx.open) { note("regdialog"); ok(".reg-overlay [data-action]"); }
      const s = state.screen, pk = state.day?.peak;
      note(s + (pk ? ":" + pk.stage : "") + (state.day && decisionWaiting(state.day) ? ":decision" : ""));
      if (s === "hub") { if (state.dayNum >= start + nDays) { W.done = true; break; } ok('[data-action="claim-daily"]'); ok('[data-action="start-day"]'); }
      else if (pk && pk.stage === "ask") ok('[data-action="peak-start"]');
      else if (pk && pk.stage === "play" && Peak.run) { const g = Peak.run.guests[0]; if (g && i % 6 === 0) ok(`[data-action="peak-order"][data-id="${g.order}"]`); }
      else if (pk && pk.stage === "result") ok('[data-action="peak-continue"]');
      else if (s === "day" && state.day && decisionWaiting(state.day)) ok('[data-action="decide"]');
      else if (s === "day" && state.dayShown >= state.day.hours.length) ok('[data-action="day-results"]');
      else if (s === "results") ok('[data-action="after-day"]');
      else if (s !== "day") { ok('[data-action="event-choice"]') || ok('[data-action="rescue-brother"], [data-action="loan-take"]') || ok('[data-action="proceed"]') || ok(".bar .btn.primary") || ok(".bar .btn"); }
    }
    W.log.push("конец: экран " + state.screen + ", день " + state.dayNum);
    return W;
  }
  return { audit, sweep, load, walk };
})();
