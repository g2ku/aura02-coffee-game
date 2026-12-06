// Обложки из заставки (этап 20):  node tools/make-covers
//  promo/cover-640x360.png — картинка Mini App в BotFather; promo/og-1200x630.jpg — превью ссылки; promo/share-1080.jpg — картинка для shareMessage.
// Нужен sharp из tools/assets-prep.
const path = require("path");
const sharp = require("./assets-prep/node_modules/sharp");
const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "assets", "raw", "splash_c.png"); // 768×1376
const FONT = "'Avenir Next', 'Helvetica Neue', Arial, sans-serif";

async function cover(out, W, H, artW) {
  const art = await sharp(SRC).extract({ left: 0, top: 360, width: 768, height: 800 }).resize(artW, H, { fit: "cover" }).toBuffer();
  const tw = W - artW, cx = tw / 2, k = tw / 560;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${H}">
    <g font-family="${FONT}" text-anchor="middle" fill="#3a2619">
      <text x="${cx}" y="${H * 0.37}" font-size="${118 * k}" font-weight="800">Aura02</text>
      <text x="${cx + 8 * k}" y="${H * 0.37 + 70 * k}" font-size="${46 * k}" font-weight="800" letter-spacing="${18 * k}" fill="#a4552f">COFFEE</text>
      <text x="${cx}" y="${H * 0.37 + 150 * k}" font-size="${42 * k}" font-weight="600">Открой свою кофейню</text>
    </g>
    <rect x="${cx - 120 * k}" y="${H * 0.37 + 190 * k}" width="${240 * k}" height="${84 * k}" rx="${26 * k}" fill="#f0c766" stroke="#3a2619" stroke-width="${5 * k}"/>
    <text x="${cx}" y="${H * 0.37 + 247 * k}" font-family="${FONT}" font-size="${44 * k}" font-weight="800" text-anchor="middle" fill="#3a2619">Играть</text>
  </svg>`;
  const img = sharp({ create: { width: W, height: H, channels: 3, background: "#f6ece2" } })
    .composite([{ input: art, left: tw, top: 0 }, { input: Buffer.from(text), left: 0, top: 0 }]);
  await (out.endsWith(".png") ? img.png({ palette: true, quality: 90 }) : img.jpeg({ quality: 86 })).toFile(path.join(ROOT, "promo", out));
}

async function square(out, S) {
  const art = await sharp(SRC).resize(S).extract({ left: 0, top: Math.round(S * 0.39), width: S, height: S }).toBuffer();
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S * 0.24}" fill="#f6ece2"/>
    <g font-family="${FONT}" text-anchor="middle" fill="#3a2619">
      <text x="${S / 2}" y="${S * 0.125}" font-size="${S * 0.11}" font-weight="800">Aura02 Coffee</text>
      <text x="${S / 2}" y="${S * 0.195}" font-size="${S * 0.045}" font-weight="600" fill="#a4552f">Открой свою кофейню</text>
    </g></svg>`;
  await sharp(art).composite([{ input: Buffer.from(text) }]).jpeg({ quality: 86 }).toFile(path.join(ROOT, "promo", out));
}

(async () => {
  await cover("cover-640x360.png", 640, 360, 340);
  await cover("og-1200x630.jpg", 1200, 630, 620);
  await square("share-1080.jpg", 1080);
  console.log("Готово: promo/cover-640x360.png, og-1200x630.jpg, share-1080.jpg");
})();
