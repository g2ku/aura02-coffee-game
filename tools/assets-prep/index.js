#!/usr/bin/env node
// ============================================================
//  Aura02 Coffee — подготовка картинок (этап 18).  Одна команда:   node tools/assets-prep
//
//  Что делает с каждой картинкой:
//   1. убирает зелёный фон (хромакей) — только у слотов с прозрачностью;
//   2. обрезает пустые поля вокруг персонажа/предмета;
//   3. уменьшает до рекомендуемого размера слота;
//   4. сжимает: фон и сцена ≤ 300 КБ, остальное ≤ 100 КБ;
//   5. кладёт готовый .webp и запасной .png (для старых телефонов).
//  Исходники НЕ трогает.
//
//  Откуда берёт и куда кладёт:
//   • assets/raw/<ключ слота>.png   →  assets/<папка слота>/<ключ>.webp + .png
//       Имя файла = ключ слота из страницы ?test&assets (например barista_1.png, drink_latte.png, bg_classic.png).
//       Файлы можно раскладывать по вложенным папкам — важно только имя.
//   • assets/style-test/A_scene.png, A_barista.png, A_drink.png, B_…, C_…  →  assets/style-test/game/
//       (тестовые картинки стилей: сцена, бариста, капучино)
//
//  Ключи:  --only <часть имени>   обработать только подходящие файлы
//          --dry                  ничего не писать, только показать, что получится
//  Без зависимостей игры: нужен только пакет sharp в tools/assets-prep (ставится сам при первом запуске).
// ============================================================
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const KB = 1024;

function loadSharp() {
  try { return require("sharp"); } catch (_) {}
  console.log("Первый запуск: ставлю пакет sharp (около 20 МБ, один раз)…");
  try { execSync("npm install --no-audit --no-fund", { cwd: __dirname, stdio: "inherit" }); return require("sharp"); }
  catch (e) { console.error("Не получилось поставить sharp. Выполни вручную:  cd tools/assets-prep && npm install"); process.exit(1); }
}

// Таблица слотов игры (data.js) — чтобы знать папку, размер и нужна ли прозрачность
function loadSlots() {
  const ctx = { console, Math, Object, Array, String, Number, JSON, TEST_MODE: false };
  vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, "data.js"), "utf8") + "\n;globalThis.__A = typeof ASSETS === 'undefined' ? {} : ASSETS;", ctx, { filename: "data.js" }); }
  catch (e) { console.error("data.js не прочитался:", e.message); process.exit(1); }
  return ctx.__A;
}

// ---------- задания ----------
// Тестовые стили: сцена обрезается по рамке (доли от краёв: л, в, п, н), бариста и капучино — с прозрачным фоном.
const STYLE_CROP = { A: [0.1, 0.125, 0.1, 0.15], B: [0, 0, 0, 0], C: [0.05, 0.07, 0.05, 0.1] };
function styleJob(file) {
  const m = /^([ABC])_(scene|barista|drink)\.(png|webp|jpe?g)$/i.exec(path.basename(file));
  if (!m) return null;
  const S = m[1].toUpperCase(), kind = m[2].toLowerCase();
  const spec = { scene: { w: 960, h: 600, alpha: false, cover: false, budget: 300 * KB }, barista: { w: 240, h: 320, alpha: true, budget: 100 * KB }, drink: { w: 192, h: 192, alpha: true, budget: 100 * KB } }[kind];
  return { name: `${S}_${kind}`, out: path.join(ASSETS_DIR, "style-test", "game", `${S}_${kind}`), crop: kind === "scene" ? STYLE_CROP[S] : null, ...spec };
}
const SCENE_CROP = [0.046, 0.066, 0.05, 0.092]; // тёмная рамка вокруг картинки Gemini: л, в, п, н (доли)
function slotJob(file, slots) {
  const key = path.basename(file).replace(/\.(png|webp|jpe?g)$/i, "");
  const s = slots[key];
  if (!s) return { unknown: key };
  const big = s.group === "bg" || s.group === "map" || s.group === "scene" || s.group === "story";
  // этап 19б: ступени сцены — обрезать тёмную рамку, зелёное стекло окна вырезать в прозрачность (alpha-канал), размер не вписывается в рамку слота
  if (/^scene_c_\d$/.test(key)) return { name: key, out: path.join(ASSETS_DIR, s.path), w: s.w, h: s.h, alpha: false, cover: false, budget: 360 * KB, crop: SCENE_CROP, glass: true, fitW: s.w };
  // гость и его «стоячий» кадр режем одним общим прямоугольником, чтобы ноги и корпус не прыгали при смене кадров
  const pm = /^guest_(\d+)(_stand)?$/.exec(key);
  if (pm) return { name: key, out: path.join(ASSETS_DIR, s.path), w: s.w, h: s.h, alpha: true, cover: false, budget: 100 * KB, pairWith: `guest_${pm[1]}${pm[2] ? "" : "_stand"}` };
  return { name: key, out: path.join(ASSETS_DIR, s.path), w: s.w, h: s.h, alpha: !!s.alpha, cover: !s.alpha, budget: (big ? 300 : 100) * KB };
}
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(png|webp|jpe?g)$/i.test(e.name) && !e.name.startsWith(".")) out.push(p);
  }
  return out;
}

// ---------- хромакей ----------
// Цвет фона берём по углам картинки. Если он зелёный — вырезаем: чем «зеленее» пиксель, тем он прозрачнее; на краях убираем зелёный ореол.
function chromaKey(data, w, h) {
  const px = (x, y) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const corners = [px(1, 1), px(w - 2, 1), px(1, h - 2), px(w - 2, h - 2)];
  const [r, g, b] = [0, 1, 2].map((k) => corners.reduce((s, c) => s + c[k], 0) / 4);
  const keyGd = g - Math.max(r, b);
  if (keyGd < 80) return false; // фон не зелёный — ничего не вырезаем
  const t0 = keyGd * 0.2, t1 = keyGd * 0.62;
  for (let i = 0; i < w * h * 4; i += 4) {
    const gd = data[i + 1] - Math.max(data[i], data[i + 2]);
    if (gd <= 0) continue;
    const a = gd >= t1 ? 0 : gd <= t0 ? 1 : (t1 - gd) / (t1 - t0);
    if (a < 1) data[i + 1] = Math.min(data[i + 1], Math.max(data[i], data[i + 2])); // убираем зелёный ореол
    else data[i + 1] -= Math.round(gd * 0.5);                                         // лёгкий зелёный отсвет внутри
    data[i + 3] = Math.round(data[i + 3] * a);
  }
  return true;
}
function alphaBox(data, w, h, thr = 10) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// ---------- сжатие ----------
// Подбираем качество WebP; если даже на 40 не влезли — уменьшаем картинку на 12% и пробуем снова.
async function encodeWebp(sharp, buf, budget, alpha) {
  let img = sharp(buf), meta = await img.metadata(), scale = 1;
  for (let round = 0; round < 8; round++) {
    const src = scale === 1 ? buf : await sharp(buf).resize(Math.round(meta.width * scale)).png().toBuffer();
    let lo = 40, hi = 92, best = null;
    while (lo <= hi) {
      const q = (lo + hi) >> 1;
      const out = await sharp(src).webp({ quality: q, alphaQuality: alpha ? Math.min(100, q + 8) : 100, effort: 5 }).toBuffer();
      if (out.length <= budget) { best = { out, q }; lo = q + 1; } else hi = q - 1;
    }
    if (best) return { ...best, scale, src };
    scale *= 0.88;
  }
  const src = await sharp(buf).resize(Math.round(meta.width * scale)).png().toBuffer();
  return { out: await sharp(src).webp({ quality: 40 }).toBuffer(), q: 40, scale, src, over: true };
}

async function prepOne(sharp, file, job, dry) {
  const raw = await sharp(file).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let { data, info } = raw, keyed = false, w = info.width, h = info.height;
  const meta = await sharp(file).metadata(); // формат по содержимому: .png, который на самом деле WebP, тоже читается
  let img = sharp(data, { raw: { width: w, height: h, channels: 4 } });
  if (job.crop) { // обрезка рамки у сцены
    const [l, t, r, b] = job.crop, box = { left: Math.round(w * l), top: Math.round(h * t), width: w - Math.round(w * (l + r)), height: h - Math.round(h * (t + b)) };
    data = await img.extract(box).raw().toBuffer(); w = box.width; h = box.height;
    img = sharp(data, { raw: { width: w, height: h, channels: 4 } });
  }
  if (job.glass) { // стекло окна (#00ff00) → прозрачность. Углы у сцены тёмные, поэтому по цвету, а не по углам
    for (let i = 0; i < w * h * 4; i += 4) {
      const gd = data[i + 1] - Math.max(data[i], data[i + 2]);
      if (gd > 150 && data[i + 1] > 200) data[i + 3] = 0;
      else if (gd > 90 && data[i + 1] > 150) { data[i + 3] = Math.round(255 * (1 - (gd - 90) / 60)); data[i + 1] = Math.min(data[i + 1], Math.max(data[i], data[i + 2])); }
    }
    keyed = true;
    img = sharp(data, { raw: { width: w, height: h, channels: 4 } });
  }
  if (job.alpha) {
    keyed = chromaKey(data, w, h);
    let box = alphaBox(data, w, h);
    if (job.pairWith) { // общий прямоугольник для пары кадров
      const pf = path.join(path.dirname(file), job.pairWith + path.extname(file));
      if (fs.existsSync(pf)) {
        const pr = await sharp(pf).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        chromaKey(pr.data, pr.info.width, pr.info.height);
        const b2 = alphaBox(pr.data, pr.info.width, pr.info.height);
        if (b2 && box) { const l = Math.min(box.left, b2.left), t = Math.min(box.top, b2.top), r = Math.max(box.left + box.width, b2.left + b2.width), b = Math.max(box.top + box.height, b2.top + b2.height); box = { left: l, top: t, width: r - l, height: b - t }; }
      }
    }
    if (!box) throw new Error("картинка получилась полностью прозрачной — проверь фон");
    img = sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract(box);
    w = box.width; h = box.height;
  }
  // размер: внутрь рамки слота (без увеличения); у фонов — «cover» по заданному размеру
  const fit = job.fitW ? { width: job.fitW } : job.cover ? { width: job.w, height: job.h, fit: "cover" } : { width: job.w, height: job.h, fit: "inside", withoutEnlargement: true };
  const sized = await img.resize(fit).png().toBuffer();
  const enc = await encodeWebp(sharp, sized, job.budget, job.alpha || job.glass);
  const fin = await sharp(enc.src).metadata();
  const png = await sharp(enc.src).png({ palette: true, quality: 82, effort: 8, compressionLevel: 9 }).toBuffer();
  if (!dry) {
    fs.mkdirSync(path.dirname(job.out), { recursive: true });
    fs.writeFileSync(job.out + ".webp", enc.out);
    fs.writeFileSync(job.out + ".png", png);
  }
  return { from: `${meta.width}×${meta.height}${meta.format !== path.extname(file).slice(1).replace("jpg", "jpeg") ? ` (${meta.format})` : ""}`, to: `${fin.width}×${fin.height}`, webp: enc.out.length, png: png.length, keyed, over: !!enc.over || enc.out.length > job.budget, q: enc.q };
}

(async () => {
  const args = process_argv();
  const sharp = loadSharp();
  const slots = loadSlots();
  const files = [...walk(path.join(ASSETS_DIR, "raw")), ...walk(path.join(ASSETS_DIR, "style-test")).filter((f) => !f.includes(`${path.sep}game${path.sep}`))].filter((f) => !args.only || f.toLowerCase().includes(args.only.toLowerCase()));
  if (!files.length) {
    console.log("Нет картинок для обработки.\nПоложи сырые картинки в папку assets/raw/ (имя файла = ключ слота, например barista_1.png) и запусти команду снова.");
    return;
  }
  console.log(`${args.dry ? "[пробный прогон, файлы не пишутся] " : ""}Обрабатываю ${files.length} шт.\n`);
  let ok = 0, warn = 0, skip = 0, total = 0;
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const job = path.dirname(f).endsWith("style-test") ? styleJob(f) : slotJob(f, slots);
    if (!job) { skip++; console.log(`—  ${rel}: пропущен (в style-test нужны имена вида A_scene.png, B_barista.png, C_drink.png)`); continue; }
    if (job.unknown) { skip++; console.log(`✗  ${rel}: нет слота «${job.unknown}». Ключи слотов — на странице ?test&assets`); continue; }
    try {
      const r = await prepOne(sharp, f, job, args.dry);
      total += r.webp;
      const bad = r.over; bad ? warn++ : ok++;
      console.log(`${bad ? "⚠" : "✓"}  ${job.name.padEnd(22)} ${r.from} → ${r.to}  webp ${(r.webp / KB).toFixed(0)} КБ (лимит ${job.budget / KB})  png ${(r.png / KB).toFixed(0)} КБ${r.keyed ? "  · зелёный фон убран" : job.alpha ? "  · фон не зелёный, оставлен как есть" : ""}`);
    } catch (e) { warn++; console.log(`✗  ${rel}: ${e.message}`); }
  }
  console.log(`\nГотово: ${ok} ок, ${warn} с замечаниями, ${skip} пропущено. Итого webp: ${(total / KB).toFixed(0)} КБ.`);
  if (!args.dry) { const n = require("../assets-absent")().length; console.log(`Слотов без картинки: ${n} (assets/absent.js обновлён).`); }
  if (!args.dry) console.log("Дальше: подними ASSET_VER в data.js на 1 (чтобы игра перепроверила файлы) и открой ?test&assets.");
})().catch((e) => { console.error(e); process.exit(1); });

function process_argv() {
  const a = process.argv.slice(2), o = { dry: a.includes("--dry") };
  const i = a.indexOf("--only"); if (i >= 0) o.only = a[i + 1];
  return o;
}
