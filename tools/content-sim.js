#!/usr/bin/env node
// ============================================================
//  Прогон содержимого (этап 14): сколько нового игрок видит в каждом городе.
//  Бот играет настоящий код: круг в Алматы → продажа сети → Астана → Шымкент → Дубай.
//  «Новое» — то, чего игрок не видел ни в одном прошлом круге.
//  Запуск:  node tools/content-sim.js [--seeds 5] [--days 150]
// ============================================================
const { makeGame, BOT, mulberry } = require("./bot-lib");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : +process.argv[i + 1]; };
const SEEDS = arg("seeds", 5), DAYS = arg("days", 150);
const ROUTE = ["almaty", "astana", "shymkent", "dubai"];
const STAGE14 = { // что добавил этап 14
  guests: ["accountant", "supplier", "architect", "nurlan_as", "aizhan_as", "daulet_as", "bota_sh", "marat_sh", "aliya_sh", "amir_du", "aiko_du", "omar_du"],
  stories: ["old_friend", "school_of_baristas", "inspection", "roaster_break", "across_street", "wedding_bar", "mgr_offer", "office_order", "documentary", "buran", "expo_forum", "big_toi", "heatwave", "ramadan_nights", "tower_pitch"],
};

function playSeed(seed) {
  const { run } = makeGame(seed, "normal");
  const R = mulberry(seed * 101 + 7);
  const setup = () => run(`state.choices = { ...RECOMMENDED.choices }; { for (const g of allGroups()) if (!g.options.some((o) => o.id === state.choices[g.key])) state.choices[g.key] = g.options[0].id; } openDoors();`);
  run(`state = { ...freshState(), screen: "setup", characterId: "barista", difficulty: "normal", name: "Бот" }; migrateContent(); syncCity();`);
  setup();
  const seen = { guests: new Set(), stories: new Set(), ach: new Set() };
  const rows = [];
  const bot = run(BOT); bot.smart = true; bot.acc = 0.55;
  for (let c = 0; c < ROUTE.length; c++) {
    const row = { city: ROUTE[c], days: 0, g: 0, g14: 0, s: 0, s14: 0, a: 0, drinks: 0, lastNew: 0, gap: 0 };
    const note = () => {
      let any = false;
      for (const id of run(`Object.keys(state.regs || {}).filter((id) => state.regs[id].n > 0)`)) if (!seen.guests.has(id)) { seen.guests.add(id); row.g++; if (STAGE14.guests.includes(id)) row.g14++; any = true; }
      for (const id of run(`Object.keys(state.seenChains || {})`)) if (!seen.stories.has(id)) { seen.stories.add(id); row.s++; if (STAGE14.stories.includes(id)) row.s14++; any = true; }
      for (const id of run(`Object.keys(state.ach || {})`)) if (!seen.ach.has(id)) { seen.ach.add(id); row.a++; any = true; }
      if (any) { row.gap = Math.max(row.gap, row.days - row.lastNew); row.lastNew = row.days; }
    };
    for (let d = 0; d < DAYS; d++) {
      if (!bot.playDay()) { row.bankrupt = true; break; }
      row.days++;
      if (run(`!!state.day?.reg && state.day.reg.st === "pending"`) && R() < 0.75) run(`regCorrect(state.day.reg.id)`);
      // свой напиток: раз в ~10 дней игрок пробует случайный рецепт
      if (d % 10 === 9 && run("mixOpen() && state.myDrinks.length < MIX.slots")) {
        const pick = (list) => run(`MIX.${list}.map((x) => x.id)`).sort(() => R() - 0.5)[0];
        const r = { base: pick("bases"), milk: pick("milks"), syrup: pick("syrups"), top: pick("toppings"), name: "Рецепт " + d };
        if (run(`state.mixSel = ${JSON.stringify(r)}; !!mixTaste().ok`)) row.drinks++;
      }
      note();
    }
    row.gap = Math.max(row.gap, row.days - row.lastNew);
    row.pts = run("pointCount()");
    rows.push(row);
    if (c === ROUTE.length - 1) break;
    if (!run("frCanSell()")) { row.stuck = true; break; }
    run(`state.won = true; state.screen = "hub"; state.day = null; state.queue = []; state.event = null; franchiseSell(${JSON.stringify(ROUTE[c + 1])});`);
    setup();
  }
  return rows;
}

const all = Array.from({ length: SEEDS }, (_, k) => playSeed(k + 1));
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : "—"; };
console.log(`Прогон: ${SEEDS} сидов, по ${DAYS} дней на город (медианы)\n`);
console.log("| Город | Кругов | Новых гостей (из них этапа 14) | Новых историй (этапа 14) | Новых достижений | Своих напитков принято | Самый долгий перерыв без нового, дней |");
console.log("|---|---|---|---|---|---|---|");
ROUTE.forEach((city, c) => {
  const r = all.map((x) => x[c]).filter(Boolean), m = (k) => med(r.map((x) => x[k]));
  console.log(`| ${city} | ${r.length}/${SEEDS} | ${m("g")} (${m("g14")}) | ${m("s")} (${m("s14")}) | ${m("a")} | ${m("drinks")} | ${m("gap")} |`);
});
const bad = all.flat().filter((x) => x.bankrupt || x.stuck);
if (bad.length) console.log("\nбанкротства/не продал:", JSON.stringify(bad));
