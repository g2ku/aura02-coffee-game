#!/usr/bin/env node
// Генератор тем интерьера (scandi, loft, emerald, terra) из assets/scene/scene_c_1..4.png
// Берёт уже очищенные сцены с прозрачным окном, плавно перекрашивает стены, колонны, стойку и пол.
const fs = require("fs");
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
      const outlineMask = smoothstep(62, 96, lum); // плавная защита тёмных мультяшных контуров
      if (outlineMask <= 0.01) continue;

      // 1. Светлые стены (верхние ~75% — вплотную до спинки дивана)
      const wallY = 1 - smoothstep(0.72, 0.77, ny);
      const wallColor = smoothstep(205, 224, r) * smoothstep(190, 212, g) * smoothstep(172, 196, b) * (1 - smoothstep(42, 62, r - b));
      const wWall = wallY * wallColor * outlineMask;
      if (wWall > 0.05) {
        let [nr, ng, nb] = recolor(r, g, b, cfg.wall, 240, 0.96 * wWall);
        if (cfg.wallTex === "brick" && wWall > 0.5) {
          const bh = Math.max(10, Math.round(H / 28));
          const bw = Math.round(bh * 2.3);
          const row = Math.floor(y / bh);
          const bx = (x + (row % 2 ? Math.round(bw / 2) : 0)) % bw;
          const by = y % bh;
          const mortar = bx < 2 || by < 2;
          const brickVar = ((row * 31 + Math.floor((x + (row % 2 ? bw / 2 : 0)) / bw) * 17) % 11) - 5;
          if (mortar) {
            nr = clamp(nr * 0.78 + 26); ng = clamp(ng * 0.78 + 24); nb = clamp(nb * 0.78 + 23);
          } else {
            nr = clamp(nr + brickVar * 2.0); ng = clamp(ng + brickVar * 1.3); nb = clamp(nb + brickVar * 1.0);
          }
        } else if (cfg.wallTex === "slats" && wWall > 0.5) {
          const sw = Math.max(14, Math.round(W / 40));
          if (x % sw < 2) { nr = clamp(nr - 12); ng = clamp(ng - 10); nb = clamp(nb - 8); }
        } else if (cfg.wallTex === "panel" && wWall > 0.5) {
          const pw = Math.max(32, Math.round(W / 18));
          if (x % pw < 2) { nr = clamp(nr - 12); ng = clamp(ng - 14); nb = clamp(nb - 12); }
          if (Math.abs(y - Math.round(H * 0.18)) < 2) { nr = clamp(nr + 18); ng = clamp(ng + 18); nb = clamp(nb + 10); }
        } else if (cfg.wallTex === "plaster" && wWall > 0.5) {
          const wave = Math.sin(x * 0.03 + y * 0.018) * 6 + Math.cos(x * 0.015 - y * 0.035) * 4;
          nr = clamp(nr + wave); ng = clamp(ng + wave * 0.75); nb = clamp(nb + wave * 0.6);
        }
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 2. Колонны и потолочные балки (рыже-коричневые вертикали и верхние балки)
      const inLeftCol = nx > 0.145 && nx < 0.215 && ny < 0.65;
      const inRightCol = nx > 0.775 && nx < 0.835 && ny < 0.63;
      const inTopBeam = ny < 0.165;
      const isWarmRust = (r - b) > 48 && (r - g) > 18 && r > 135 && g > 70;
      if ((inLeftCol || inRightCol || inTopBeam) && isWarmRust) {
        const [nr, ng, nb] = recolor(r, g, b, cfg.column, 148, 0.92 * outlineMask);
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 3. Барная стойка (нижняя левая область, без захвата пола справа)
      const inCounter = ny > 0.65 && nx < 0.568;
      if (inCounter && (r - b) > 25 && r > 80) {
        const [nr, ng, nb] = recolor(r, g, b, cfg.counter, 122, 0.85 * outlineMask);
        out[idx] = nr; out[idx + 1] = ng; out[idx + 2] = nb;
        continue;
      }

      // 4. Светлый деревянный пол (нижняя правая область, плавно по яркости пола)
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
