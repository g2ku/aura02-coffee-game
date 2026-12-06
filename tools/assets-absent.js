// Список слотов, для которых в assets/ нет ни .webp, ни .png → assets/absent.js.
// Игра не запрашивает такие файлы вообще (нет лишних 404 на первом запуске). Запускается сам в конце `node tools/assets-prep`;
// положил картинку руками — запусти `node tools/assets-absent`.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, ".."), ASSETS_DIR = path.join(ROOT, "assets");
module.exports = function writeAbsent() {
  const ctx = { console, Math, Object, Array, String, Number, JSON, TEST_MODE: false };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "data.js"), "utf8") + "\n;globalThis.__A = typeof ASSETS === 'undefined' ? {} : ASSETS;", ctx, { filename: "data.js" });
  const absent = Object.keys(ctx.__A).filter((k) => !["webp", "png"].some((e) => fs.existsSync(path.join(ASSETS_DIR, ctx.__A[k].path + "." + e))));
  fs.writeFileSync(path.join(ASSETS_DIR, "absent.js"), "// Создан tools/assets-absent.js — не править руками.\nconst ASSET_ABSENT = " + JSON.stringify(absent) + ";\n");
  return absent;
};
if (require.main === module) { const a = module.exports(); console.log("Слотов без картинки:", a.length); }
