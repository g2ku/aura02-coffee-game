#!/usr/bin/env node
// ============================================================
//  Прогон сезона (этап 13): за сколько дней разные игроки закрывают 30 ступеней.
//  Запуск:  node tools/season-sim.js [--seeds 11]
//  Бот играет настоящий код игры; реальную дату подменяем день за днём. Задания, которые бот сам не делает
//  (тапы по гостям, бонус за вход и т.п.), «закрываются» с шансом done[сложность] — как у живого игрока.
// ============================================================
const { makeGame, BOT } = require("./bot-lib");
const i = process.argv.indexOf("--seeds"), SEEDS = i < 0 ? 11 : +process.argv[i + 1];

const PLAYERS = {
  // games — игровых дней за реальный день; peak — шанс встать за стойку; guest — шанс успеть и угадать гостя
  active:  { name: "Активный (каждый день, 3 игровых дня)", days: () => true, games: 3, peaks: true, guest: 0.7, done: { 1: 0.95, 2: 0.8, 3: 0.55 } },
  casual:  { name: "Спокойный (каждый день, 1 игровой день)", days: () => true, games: 1, peaks: true, guest: 0.7, done: { 1: 0.9, 2: 0.7, 3: 0.4 } },
  weekend: { name: "По выходным (сб и вс, 5 игровых дней)", days: (d) => d % 7 === 6 || d % 7 === 0, games: 5, peaks: true, guest: 0.7, done: { 1: 0.95, 2: 0.85, 3: 0.65 } },
};

function run(p, seed) {
  const { run: js } = makeGame(seed, "normal");
  js(`state = { ...freshState(), screen: "setup", characterId: "barista", difficulty: "normal", name: "Бот", choices: { ...RECOMMENDED.choices } }; openDoors();`);
  const bot = js(BOT);
  bot.smart = true; bot.acc = 0.55;
  // разогрев: игрок уже на 8-м уровне или около того, задания и альбом открыты
  js(`qDateOverride = new Date(2026, 10, 1, 12)`);
  for (let k = 0; k < 15; k++) bot.playDay();
  js(`state.pass = null; state.quests = null;`);
  const R = require("./bot-lib").mulberry(seed * 31 + 5);
  let closed = 0, pts = [];
  for (let day = 1; day <= 28; day++) {
    if (!p.days(day)) continue;
    js(`qDateOverride = new Date(Date.UTC(...[PASS.anchor[0], PASS.anchor[1] - 1, PASS.anchor[2]]) + ${day - 1} * 864e5 + 12 * 36e5); state.screen = "hub"; questSync();`);
    for (let g = 0; g < p.games; g++) {
      bot.smart = p.peaks;
      bot.playDay();
      // постоянный гость: тап и ответ
      if (js(`!!state.day?.reg && state.day.reg.st === "pending"`) && R() < p.guest) js(`regCorrect(state.day.reg.id)`);
    }
    // задания, которые бот не умеет делать руками
    const list = js(`state.quests.list.map((x) => ({ tier: questDef(x.id).tier, done: x.done }))`);
    list.forEach((q, k) => {
      const want = R() < p.done[q.tier];
      if (want && !q.done) js(`{ const it = state.quests.list[${k}]; questEvent(questDef(it.id).kind, it.n); }`);
    });
    const st = js(`({ step: state.pass.step, pts: state.pass.pts })`);
    pts.push(st.step);
    if (st.step >= 30) { closed = day; break; }
  }
  return { closed, step: js("state.pass.step"), pts: js("state.pass.pts") };
}

for (const p of Object.values(PLAYERS)) {
  const r = Array.from({ length: SEEDS }, (_, k) => run(p, k + 1));
  const done = r.filter((x) => x.closed).map((x) => x.closed).sort((a, b) => a - b);
  const steps = r.map((x) => x.step).sort((a, b) => a - b);
  console.log(`${p.name}: закрыли ${done.length}/${SEEDS}` + (done.length ? `, день закрытия: ${done[0]}…${done[done.length - 1]} (медиана ${done[done.length >> 1]})` : "") + `, ступеней: ${steps[0]}…${steps[steps.length - 1]}`);
}
