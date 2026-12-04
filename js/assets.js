// ============================================================
//  Aura02 Coffee — загрузчик картинок (этап 6)
//  Правило: картинки всегда необязательны. Нет файла / не загрузился — рисуем эмодзи или canvas, как раньше.
//  • Assets.get(key)  — готовый Image или null (для canvas; первый вызов запускает загрузку).
//  • aimg(key, эмодзи, класс) — разметка для DOM: сначала эмодзи, после загрузки подменяется на <img>.
//  • атрибут data-abg="ключ" — то же для фона элемента (значок уровня).
//  • Страница проверки слотов: ?test&assets  (renderAssetsPage ниже).
// ============================================================

const Assets = (() => {
  const EXTS = ["png", "webp"];
  const cache = {};
  const listeners = [];
  const urlOf = (key, i) => `assets/${ASSETS[key].path}.${EXTS[i]}?v=${ASSET_VER}`;
  const fire = () => { listeners.forEach((f) => f()); };

  function load(key) {
    let e = cache[key];
    if (e) return e;
    e = cache[key] = { st: "load", img: null, url: "" };
    if (!ASSETS[key]) { e.st = "fail"; return e; }
    let i = 0;
    const next = () => {
      if (i >= EXTS.length) { e.st = "fail"; fire(); return; }
      const im = new Image();
      im.onload = () => {
        if (im.naturalWidth > 0) { e.st = "ok"; e.img = im; e.url = im.src; fire(); } else { i++; next(); }
      };
      im.onerror = () => { i++; next(); };
      im.src = urlOf(key, i);
    };
    next();
    return e;
  }
  return {
    load,
    get: (key) => { const e = load(key); return e.st === "ok" ? e.img : null; },
    url: (key) => { const e = load(key); return e.st === "ok" ? e.url : ""; },
    state: (key) => load(key).st,
    has: (key) => load(key).st === "ok",
    onChange: (f) => listeners.push(f),
    reset: () => { for (const k in cache) delete cache[k]; },
  };
})();

// ---------- DOM ----------
const aimg = (key, fallback = "", cls = "") => `<span class="ai ${cls}" data-a="${key}">${fallback}</span>`;
const drinkIco = (it, cls = "inl") => aimg("drink_" + it.id, it.icon, cls);
const regIco = (r, cls = "") => aimg("regular_" + r.id, r.icon, cls);
const distIco = (d, cls = "") => (d ? aimg("district_" + d.id, d.icon, cls) : "");
const beanIco = () => aimg("ui_beans", BEANS.icon, "inl");

const SVG_NS = "http://www.w3.org/2000/svg";
function hydrateAssets(root = document) {
  root.querySelectorAll("[data-a]:not([data-ah]),[data-abg]:not([data-ahb])").forEach((el) => {
    const bgKey = el.dataset.abg, key = el.dataset.a;
    if (bgKey && !el.dataset.ahb) {
      const e = Assets.load(bgKey);
      if (e.st === "ok") { el.dataset.ahb = "1"; el.style.backgroundImage = `url("${e.url}")`; el.classList.add("has-bgimg"); }
      else if (e.st === "fail") el.dataset.ahb = "0";
    }
    if (key && !el.dataset.ah) {
      const e = Assets.load(key);
      if (e.st === "fail") { el.dataset.ah = "0"; return; }
      if (e.st !== "ok") return;
      el.dataset.ah = "1";
      const tag = el.tagName.toLowerCase();
      if (tag === "image") { // SVG-фон карты
        el.setAttribute("href", e.url);
        el.closest("svg")?.classList.add("has-bg");
      } else if (el instanceof SVGElement) { // SVG-значок района: рисуем <image> рядом, текст прячем
        const s = +el.dataset.asz || 44, im = document.createElementNS(SVG_NS, "image");
        im.setAttribute("href", e.url);
        im.setAttribute("x", -s / 2); im.setAttribute("y", -s / 2); im.setAttribute("width", s); im.setAttribute("height", s);
        im.setAttribute("class", "mp-img"); im.setAttribute("pointer-events", "none");
        el.parentNode.insertBefore(im, el); el.style.display = "none";
      } else {
        el.innerHTML = `<img class="ai-img" src="${e.url}" alt="" draggable="false">`;
        el.classList.add("has-img");
      }
    }
  });
}
let hydrateQueued = false;
const queueHydrate = () => { if (hydrateQueued) return; hydrateQueued = true; requestAnimationFrame(() => { hydrateQueued = false; hydrateAssets(); }); };
Assets.onChange(queueHydrate);
new MutationObserver(queueHydrate).observe(document.body, { childList: true, subtree: true });

// ---------- Страница проверки: ?test&assets ----------
const ASSETS_PAGE = TEST_MODE && /[?&]assets\b/.test(location.search);
function renderAssetsPage() {
  document.title = "Aura02 — слоты картинок";
  const keys = Object.keys(ASSETS);
  app.innerHTML = `
    <div class="screen assets-page">
      <p class="step">Этап 6 · проверка картинок</p>
      <h2>Слоты картинок</h2>
      <div class="panel"><div class="kv"><span>Готово</span><b id="asDone">…</b></div>
        <span class="meter"><i id="asBar" style="width:0%"></i></span>
        <p class="muted">Положи файл в папку <b>assets/…</b> с точным именем, обнови страницу — карточка станет картинкой. Нажми на карточку — скопируется имя файла. Промпты для Gemini — в <b>ASSET_PROMPTS.md</b>.</p>
        <label class="as-only"><input type="checkbox" id="asMiss"> показать только недостающие</label>
      </div>
      ${ASSET_GROUPS.map((g) => `
        <div class="as-group" data-g="${g.id}">
          <div class="kv"><h3>${g.name}</h3><span class="muted" data-cnt="${g.id}"></span></div>
          <div class="as-grid">${keys.filter((k) => ASSETS[k].group === g.id).map((k) => {
            const a = ASSETS[k];
            return `<button class="as-card ${a.alpha ? "alpha" : ""}" data-k="${k}" data-copy="${a.path}.png" title="${a.draw || ""}">
              <span class="as-pic"><span class="as-miss">нет файла<br/><small>${a.w}×${a.h}</small></span></span>
              <b>${a.name}</b><code>${a.path}.png</code><small class="muted">${a.w}×${a.h}${a.alpha ? " · прозрачный фон" : ""}</small>
            </button>`;
          }).join("")}</div>
        </div>`).join("")}
    </div>`;
  let done = 0, checked = 0;
  const upd = () => {
    document.getElementById("asDone").textContent = `${done} из ${keys.length}`;
    document.getElementById("asBar").style.width = (done / keys.length * 100) + "%";
    ASSET_GROUPS.forEach((g) => {
      const ks = keys.filter((k) => ASSETS[k].group === g.id);
      const n = ks.filter((k) => Assets.state(k) === "ok").length;
      const c = app.querySelector(`[data-cnt="${g.id}"]`); if (c) c.textContent = `${n} / ${ks.length}`;
    });
  };
  keys.forEach((k) => {
    const card = app.querySelector(`.as-card[data-k="${k}"]`);
    const check = () => {
      const st = Assets.state(k);
      if (st === "load") return setTimeout(check, 80);
      checked++;
      if (st === "ok") {
        done++; card.classList.add("ok");
        card.querySelector(".as-pic").innerHTML = `<img src="${Assets.url(k)}" alt="" draggable="false"><i class="as-size">${Assets.get(k).naturalWidth}×${Assets.get(k).naturalHeight}</i>`;
      }
      upd();
    };
    check();
  });
  document.getElementById("asMiss").addEventListener("change", (e) => app.classList.toggle("only-miss", e.target.checked));
  app.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]"); if (!c) return;
    try { navigator.clipboard.writeText(c.dataset.copy); c.classList.add("copied"); setTimeout(() => c.classList.remove("copied"), 900); } catch (_) {}
  });
  upd();
}
