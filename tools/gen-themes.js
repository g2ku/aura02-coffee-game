#!/usr/bin/env node
// Генератор тем интерьера (scandi, loft, emerald, terra) из assets/scene/scene_c_1..4.png
// Берёт уже очищенные сцены с прозрачным окном, аккуратно перекрашивает стены, колонны, стойку и пол.
// Учитывает мраморную столешницу (ступень 4), неоновую чашку и тёплое свечение гирлянд (ступени 3–4).
const path = require("path");
const sharp = require("./assets-prep/node_modules/sharp");

const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "assets", "scene");
const RAW = path.join(ROOT, "assets", "raw");

const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, Math.round(v)));
const smoothstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const THEMES_CFG = {
  scandi: {
    wall: hex("#e6eef2"),     // свежий сканди-белый с прохладным подтоном
    wallTex: "slats",
    column: hex("#d9c8ae"),   // светлая берёза / дуб
    counter: hex("#cda57a"),  // светлое сканди-дерево
    floor: hex("#ebe1cf"),    // выбеленная сосна
  },
  loft: {
    wall: hex("#865649"),     // тёплый лофт-кирпич
    wallTex: "brick",
    column: hex("#454850"),   // графитовый металл
    counter: hex("#524a46"),  // тёмный бетон / дуб
    floor: hex("#8c9096"),    // полированный бетон
  },
  emerald: {
    wall: hex("#2b6a56"),     // глубокий благородный изумруд
    wallTex: "panel",
    column: hex("#7c5d37"),   // тёплый орех / латунь
    counter: hex("#543a28"),  // тёмный орех
    floor: hex("#a87b4e"),    // медовый паркет
  },
  terra: {
    wall: hex("#d9916c"),     // тёплая средиземноморская терракота
    wallTex: "plaster",
    column: hex("#8f432b"),   // обожжённая глина
    counter: hex("#bd7c52"),  // песчаник / тёплое дерево
    floor: hex("#bf7555"),    // терракотовая плитка
    floorTex: "tile",
  },
};

function recolor(r, g, b, target, lumBase, strength = 1) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / lumBase;
  const k = Math.max(0.45, Math.min(1.22, lum));
  const nr = target[0] * k, ng = target[1] * k, nb = target[2] * k;
  return [
    clamp(r + (nr - r) * strength),
    clamp(g + (ng - g) * strength),
    clamp(b + (nb - b) * strength),
  ];
}

function applyWallTexture(nr, ng, nb, x, y, W, H, tex, w) {
  if (w < 0.35) return [nr, ng, nb];
  if (tex === "brick") {
    const bh = Math.max(10, Math.round(H / 28));
    const bw = Math.round(bh * 2.3);
    const row = Math.floor(y / bh);
    const bx = (x + (row % 2 ? Math.round(bw / 2) : 0)) % bw;
    const by = y % bh;
    const mortar = bx < 2 || by < 2;
    const brickVar = ((row * 31 + Math.floor((x + (row % 2 ? bw / 2 : 0)) / bw) * 17) % 11) - 5;
    if (mortar) {
      return [clamp(nr * 0.78 + 26), clamp(ng * 0.78 + 24), clamp(nb * 0.78 + 23)];
    }
    return [clamp(nr + brickVar * 2.0), clamp(ng + brickVar * 1.3), clamp(nb + brickVar * 1.0)];
  }
  if (tex === "slats") {
    const sw = Math.max(14, Math.round(W / 40));
    if (x % sw < 2) return [clamp(nr - 12), clamp(ng - 10), clamp(nb - 8)];
  } else if (tex === "panel") {
    const pw = Math.max(32, Math.round(W / 18));
    if (x % pw < 2) return [clamp(nr - 12), clamp(ng - 14), clamp(nb - 12)];
    if (Math.abs(y - Math.round(H * 0.18)) < 2) return [clamp(nr + 18), clamp(ng + 18), clamp(nb + 10)];
  } else if (tex === "plaster") {
    const wave = Math.sin(x * 0.03 + y * 0.018) * 6 + Math.cos(x * 0.015 - y * 0.035) * 4;
    return [clamp(nr + wave), clamp(ng + wave * 0.75), clamp(nb + wave * 0.6)];
  }
  return [nr, ng, nb];
}

async function processOne(stage, themeId, cfg) {
  const src = path.join(SRC_DIR, `scene_c_${stage}.png`);
  const dst = path.join(RAW, `scene_c_${themeId}_${stage}.png`);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const out = Buffer.from(data);

  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const nx = x / W;
      const idx = (y * W + x) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
      if (a < 180) continue; // прозрачное стекло окна

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const outlineMask = smoothstep(62, 96, lum);
      if (outlineMask <= 0.01) continue;

      // Определяем допустимую высоту стены по X (чтобы никогда не зацепить мраморную столешницу и подушки)
      let maxWallY = 0.598;
      if (nx > 0.805) maxWallY = stage === 4 ? 0.22 : 0.71; // справа на ступени 4 — книжный шкаф
      else if (nx > 0.72) maxWallY = 0.62;
      else if (nx > 0.23 && nx <= 0.72) maxWallY = 0.60;

      const wallY = 1 - smoothstep(maxWallY - 0.025, maxWallY + 0.01, ny);

      // Зона неоновой чашки на ступенях 3–4 (левый верх над доской): плавно сохраняем яркий оранжевый контур неона,
      // но мягко перекрашиваем светлый фон ореола вокруг него, чтобы не было бежевой кляксы!
      const inNeonBox = stage >= 3 && nx > 0.035 && nx < 0.135 && ny > 0.055 && ny < 0.19;
      if (inNeonBox) {
        // сам неон — очень насыщенный оранжевый (r - b > 95), а ореол — светлый кремово-персиковый
        const glowAmt = smoothstep(35, 115, r - b); // 0 = чистая стена, 1 = яркая трубка неона
        if (lum > 180) {
          let [nr, ng, nb] = recolor(r, g, b, cfg.wall, 240, 0.96);
          [nr, ng, nb] = applyWallTexture(nr, ng, nb, x, y, W, H, cfg.wallTex, 1 - glowAmt);
          // добавляем тёплое свечение неона поверх перекрашенной стены (screen-like glow)
          const gBoost = glowAmt * 0.85;
          out[idx] = clamp(nr + (255 - nr) * gBoost);
          out[idx + 1] = clamp(ng + (188 - ng) * gBoost * 0.88);
          out[idx + 2] = clamp(nb + (90 - nb) * gBoost * 0.45);
          continue;
        }
      }

      // 1. Светлые стены (включая мягкий ореол от гирлянд вдоль потолка)
      const inGarlandBand = stage >= 3 && ny < 0.20;
      const satLimit = inGarlandBand ? 90 : 58;
      const wallColor = smoothstep(202, 224, r) * smoothstep(184, 210, g) * smoothstep(inGarlandBand ? 140 : 172, 196, b) * (1 - smoothstep(satLimit - 20, satLimit, r - b));
      const wWall = wallY * wallColor * outlineMask;
      if (wWall > 0.05) {
        let [nr, ng, nb] = recolor(r, g, b, cfg.wall, 240, 0.96 * wWall);
        [nr, ng, nb] = applyWallTexture(nr, ng, nb, x, y, W, H, cfg.wallTex, wWall);
        // если это лёгкое тёплое свечение лампочки гирлянды — добавим мягкий тёплый отблеск
        if (inGarlandBand && r - b > 36) {
          const warm = smoothstep(36, 85, r - b) * 0.45;
          nr = clamp(nr + (255 - nr) * warm);
          ng = clamp(ng + (215 - ng) * warm * 0.85);
        }
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 2. Колонны и потолочные балки
      const inLeftCol = nx > 0.145 && nx < 0.215 && ny < 0.62;
      const inRightCol = nx > 0.775 && nx < 0.835 && ny < 0.62;
      const inTopBeam = ny < 0.16;
      const isWarmRust = (r - b) > 48 && (r - g) > 18 && r > 135 && g > 70;
      if ((inLeftCol || inRightCol || inTopBeam) && isWarmRust) {
        const [nr, ng, nb] = recolor(r, g, b, cfg.column, 148, 0.92 * outlineMask);
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 3. Барная стойка (нижняя деревянная панель, строго ниже мраморной столешницы на ступени 4!)
      const counterTopY = stage === 4 ? 0.68 : 0.65;
      const inCounter = ny > counterTopY && nx < 0.568;
      if (inCounter && (r - b) > 25 && r > 80) {
        const [nr, ng, nb] = recolor(r, g, b, cfg.counter, 122, 0.85 * outlineMask);
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 4. Светлый деревянный пол (нижняя правая область)
      const inFloor = ny > 0.73 && nx > 0.565;
      const floorColor = smoothstep(168, 198, r) * smoothstep(132, 164, g) * smoothstep(82, 112, b) * smoothstep(26, 48, r - b);
      const wFloor = (inFloor ? 1 : 0) * floorColor * outlineMask;
      if (wFloor > 0.08) {
        let [nr, ng, nb] = recolor(r, g, b, cfg.floor, 200, 0.88 * wFloor);
        if (cfg.floorTex === "tile" && wFloor > 0.5) {
          const ts = Math.max(22, Math.round(W / 22));
          if (x % ts < 2 || y % Math.round(ts * 0.65) < 2) { nr = clamp(nr - 20); ng = clamp(ng - 16); nb = clamp(nb - 12); }
        }
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
      }
    }
  }

  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(dst);
  console.log("generated:", path.basename(dst));
}

(async () => {
  for (const [themeId, cfg] of Object.entries(THEMES_CFG)) {
    for (const st of [1, 2, 3, 4]) {
      await processOne(st, themeId, cfg);
    }
  }
})();
