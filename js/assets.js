// ============================================================
//  Aura02 Coffee — загрузчик картинок (этап 6)
//  Правило: картинки всегда необязательны. Нет файла / не загрузился — рисуем эмодзи или canvas, как раньше.
//  • Assets.get(key)  — готовый Image или null (для canvas; первый вызов запускает загрузку).
//  • aimg(key, эмодзи, класс) — разметка для DOM: сначала эмодзи, после загрузки подменяется на <img>.
//  • атрибут data-abg="ключ" — то же для фона элемента (значок уровня).
//  • Страница проверки слотов: ?test&assets  (renderAssetsPage ниже).
//  • Этап 18: стили A / B / C (VIS_STYLES) — сцена, бариста и капучино подменяются картинками стиля (ключи st_<стиль>_scene|barista|drink).
//    Грузятся только когда стиль выбран. Формат: .webp, если браузер умеет, иначе (или если файла нет) — запасной .png.
// ============================================================

const Assets = (() => {
  // Один формат — PNG. Грузим по требованию (когда слот реально рисуется). «Файла нет» помним в localStorage
  // под ключом с ASSET_VER — повторный запуск не стучится за отсутствующими файлами. Положил картинки → увеличь ASSET_VER.
  const cache = {};
  const listeners = [];
  const FORCE = typeof TEST_MODE !== "undefined" && TEST_MODE && /[?&]assets\b/.test(location.search); // ?test&assets — проверяем всё заново
  const ABSENT = new Set(typeof ASSET_ABSENT !== "undefined" ? ASSET_ABSENT : []);
  const MISS_KEY = "aura02_asset_miss_v" + ASSET_VER;
  let miss = {};
  try {
    miss = FORCE ? {} : JSON.parse(localStorage.getItem(MISS_KEY)) || {};
    for (let i = localStorage.length - 1; i >= 0; i--) { // чистим кэши старых версий
      const k = localStorage.key(i);
      if (k && k.startsWith("aura02_asset_miss_v") && k !== MISS_KEY) localStorage.removeItem(k);
    }
  } catch (_) { miss = {}; }
  let saveT = 0;
  const saveMiss = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(MISS_KEY, JSON.stringify(miss)); } catch (_) {} }, 300); };
  const WEBP_OK = (() => { try { return document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"); } catch (_) { return false; } })();
  const EXTS = WEBP_OK ? ["webp", "png"] : ["png"];
  const urlOf = (key, ext = "png") => `assets/${ASSETS[key].path}.${ext}?v=${ASSET_VER}`;
  const fire = () => { listeners.forEach((f) => f()); };
  const fail = (e, key) => { e.st = "fail"; if (!FORCE) { miss[key] = 1; saveMiss(); } fire(); };
  // бариста и гости нумеруются подряд (barista_1, _2…): нет предыдущего номера — следующие даже не запрашиваем
  const SEQ = /^(barista|guest)_(\d+)$/;

  function load(key) {
    let e = cache[key];
    if (e) return e;
    e = cache[key] = { st: "load", img: null, url: "" };
    if (!ASSETS[key]) { e.st = "fail"; return e; }
    if (miss[key] || (!FORCE && ABSENT.has(key))) { e.st = "fail"; return e; } // файла заведомо нет (assets/absent.js) — не стучимся
    const go = (n = 0) => {
      const im = new Image();
      const next = () => (n + 1 < EXTS.length ? go(n + 1) : fail(e, key)); // не нашли .webp — пробуем .png
      im.onload = () => { if (im.naturalWidth > 0) { e.st = "ok"; e.img = im; e.url = im.src; fire(); } else next(); };
      im.onerror = next;
      im.src = urlOf(key, EXTS[n]);
    };
    const m = !FORCE && SEQ.exec(key);
    if (m && +m[2] > 1) {
      const prevKey = m[1] + "_" + (m[2] - 1), prev = load(prevKey);
      const wait = () => { if (prev.st === "ok") go(); else if (prev.st === "fail") { e.st = "fail"; fire(); } else setTimeout(wait, 40); };
      wait();
    } else go();
    return e;
  }
  return {
    load,
    get: (key) => { const e = load(key); return e.st === "ok" ? e.img : null; },
    url: (key) => { const e = load(key); return e.st === "ok" ? e.url : ""; },
    state: (key) => load(key).st,
    has: (key) => load(key).st === "ok",
    onChange: (f) => listeners.push(f),
    reset: () => { for (const k in cache) delete cache[k]; miss = {}; try { localStorage.removeItem(MISS_KEY); } catch (_) {} },
  };
})();

// ---------- DOM ----------
const aimg = (key, fallback = "", cls = "") => `<span class="ai ${cls}" data-a="${key}">${fallback}</span>`;
// Этап 18: в выбранном стиле капучино показывается картинкой стиля (остальные напитки — как раньше)
// Этап 19б: напитки везде одной картинкой стиля C (капучино — st_c_drink, остальные — drink_<id>); пока картинки нет — эмодзи на кремовой плашке («disc»)
const drinkIco = (it, cls = "inl") => aimg(it.id === "cappuccino" ? "st_c_drink" : "drink_" + it.id, it.icon, cls + " disc");
const regIco = (r, cls = "") => aimg("regular_" + r.id, r.icon, cls);
const distIco = (d, cls = "") => (d ? aimg("district_" + d.id, d.icon, cls) : "");
const beanIco = () => aimg("ui_beans", BEANS.icon, "inl");
// Этап 22: значки улучшений, декора и погоды
const upIco = (u, cls = "inl") => aimg("upg_" + u.id, u.icon, cls);
const decorIco = (d, cls = "inl") => aimg("decor_c_" + d.id, d.icon, cls);
const weatherIco = (w, cls = "inl") => aimg("ui_weather_" + (w.id === "cloud" ? "partly" : w.id), w.icon, cls);
const baristaIco = (m, cls = "") => aimg("barista_port_" + (m?.port || 1), (m?.gender || (typeof STAFF_FEMALE !== "undefined" && STAFF_FEMALE.includes(m?.name) ? "f" : "m")) === "f" ? "👩‍🍳" : "👨‍🍳", cls);
const eventIco = (e) => (e?.id && ASSETS["event_" + e.id] ? aimg("event_" + e.id, e.icon || "✨", "ev-pic") : `<span class="ev-emo">${e?.icon || "✨"}</span>`);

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

// ---------- Стиль (этап 18) ----------
// Применить стиль без перезагрузки: палитра (CSS-переменные на body), картинки стиля подгружаются только теперь, сцена и экран перерисовываются.
function applyStyle() {
  const v = curStyle();
  document.body.dataset.style = v ? v.id : "";
  if (v) ["scene", "barista", "drink"].forEach((k) => { if (!(v.id === "c" && k === "scene")) Assets.load(`st_${v.id}_${k}`); }); // у стиля C сцена — scene_c_N (scenec.js)
  if (typeof scene !== "undefined") { scene.configure({ style: v ? v.id : "" }); scene.bgKey = ""; }
}
// Быстрая ссылка ?style=a|b|c (или ?style=off): выбор сохраняется в сохранении
function urlStyle() {
  const m = /[?&]style=([a-z]*)/i.exec(location.search);
  if (m && TEST_MODE) { const id = m[1].toLowerCase(); state.style = id === "off" ? "" : VIS_STYLES.some((v) => v.id === id) ? id : "c"; save(); } // переключатель стилей — только в ?test
  applyStyle();
}

// ---------- Страница проверки: ?test&assets ----------
const ASSETS_PAGE = TEST_MODE && /[?&]assets\b/.test(location.search);
function renderAssetsPage() {
  document.title = "Aura02 — слоты картинок";
  const keys = Object.keys(ASSETS);
  app.innerHTML = `
    <div class="screen assets-page">
      <p class="step">Этапы 6 и 18 · проверка картинок</p>
      <h2>Слоты картинок</h2>
      <div class="panel"><div class="kv"><span>Готово</span><b id="asDone">…</b></div>
        <span class="meter"><i id="asBar" style="width:0%"></i></span>
        <p class="muted">Положи файл в папку <b>assets/…</b> с точным именем, обнови страницу — карточка станет картинкой. Нажми на карточку — скопируется имя файла. Промпты для Gemini — в <b>ASSET_PROMPTS.md</b>.</p>
        <label class="as-only"><input type="checkbox" id="asMiss"> показать только недостающие</label>
      </div>
      <div class="panel"><h3>Стили этапа 18 — сцена в сборе</h3>
        <p class="muted">Так выглядят три стиля: сцена, бариста и капучино. Нет файла — серая подсказка. В игре: Настройки → «Вид кофейни» или ссылка с <b>?style=a</b>, <b>?style=b</b>, <b>?style=c</b>.</p>
        <div class="as-styles">${VIS_STYLES.filter((v) => v.id).map((v) => `
          <div class="as-style" data-st="${v.id}"><div class="as-stage"><span class="as-stmiss">нет картинки сцены</span></div><b>Стиль ${v.name}</b><small class="muted">${v.note}</small></div>`).join("")}</div>
      </div>
      ${ASSET_GROUPS.map((g) => `
        <div class="as-group" data-g="${g.id}">
          <div class="kv"><h3>${g.name}</h3><span class="muted" data-cnt="${g.id}"></span></div>
          <div class="as-grid">${keys.filter((k) => ASSETS[k].group === g.id).map((k) => {
            const a = ASSETS[k];
            return `<button class="as-card ${a.alpha ? "alpha" : ""}" data-k="${k}" data-copy="${a.path}.${a.group === "style" ? "webp" : "png"}" title="${a.draw || ""}">
              <span class="as-pic"><span class="as-miss">нет файла<br/><small>${a.w}×${a.h}</small></span></span>
              <b>${a.name}</b><code>${a.path}.${a.group === "style" ? "webp" : "png"}</code><small class="muted">${a.w}×${a.h}${a.alpha ? " · прозрачный фон" : ""}</small>
            </button>`;
          }).join("")}</div>
        </div>`).join("")}
    </div>`;
  let done = 0, checked = 0;
  const stage = () => VIS_STYLES.filter((v) => v.id).forEach((v) => {
    const box = app.querySelector(`.as-style[data-st="${v.id}"] .as-stage`); if (!box) return;
    const sc = Assets.state(`st_${v.id}_scene`), ba = Assets.state(`st_${v.id}_barista`), dr = Assets.state(`st_${v.id}_drink`);
    if (sc === "ok") box.style.backgroundImage = `url("${Assets.url(`st_${v.id}_scene`)}")`;
    box.classList.toggle("ok", sc === "ok");
    const bp = v.barista;
    box.innerHTML = `${sc === "ok" ? "" : `<span class="as-stmiss">нет картинки сцены</span>`}
      ${ba === "ok" ? `<img class="as-stb" src="${Assets.url(`st_${v.id}_barista`)}" style="left:${bp.x / 3.6}%;top:${(bp.y - bp.h) / 2.2}%;height:${bp.h / 2.2}%" alt="">` : `<span class="as-stmiss as-stbm">нет бариста</span>`}
      ${dr === "ok" ? `<img class="as-std" src="${Assets.url(`st_${v.id}_drink`)}" alt="">` : `<span class="as-stmiss as-stdm">нет капучино</span>`}`;
  });
  const upd = () => {
    stage();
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
