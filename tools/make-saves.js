#!/usr/bin/env node
// ============================================================
//  Музей сохранений: собирает tools/saves/stageN.json — «живое» сохранение на конец каждого этапа 1–8.
//  Берёт код игры из git (git archive <коммит>), грузит его в Node (как бот), открывает кофейню и играет N дней
//  простым ботом, затем кладёт JSON состояния — ровно то, что старая версия писала в localStorage.
//  Запуск:  node tools/make-saves.js [stage1 stage4 ...]   (без аргументов — все)
//  Нужен git. Готовые файлы лежат в tools/saves/ и закоммичены, пересобирать нужно только при новых этапах.
// ============================================================
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execSync } = require("child_process");
const { makeGame, ROOT } = require("./bot-lib");

// Этап → коммит с концом этапа, число прожитых дней, районы первых филиалов (до этапа 8 — центр/ТРЦ, чтобы проверить рост аренды)
const MUSEUM = [
  { id: "stage0-start", commit: "0bab20e", days: 14, note: "до этапов: старый добрый день 14, ни уровней, ни сети" },
  { id: "stage1-levels", commit: "3218d9b", days: 12, note: "этап 1: уровни и опыт" },
  { id: "stage2-peak", commit: "96e6751", days: 16, note: "этап 2: час пик, комбо" },
  { id: "stage3-regulars", commit: "720a81a", days: 20, note: "этап 3: постоянные гости, альбом" },
  { id: "stage4-network", commit: "f957084", days: 40, branches: ["center"], note: "этап 4: сеть кофеен, филиал в центре" },
  { id: "stage5-quests", commit: "7506847", days: 45, branches: ["mall"], note: "этап 5: задания, зёрна, филиал в ТРЦ" },
  { id: "stage6-assets", commit: "f99a33e", days: 50, branches: ["mall", "center"], note: "этап 6: картинки, филиалы в ТРЦ и центре" },
  { id: "stage7-franchise", commit: "d6cb4d1", days: 60, branches: ["center", "mall", "station"], note: "этап 7: франшиза, три филиала (центр, ТРЦ, вокзал)" },
  { id: "stage7-astana", commit: "d6cb4d1", days: 60, branches: ["center", "mall", "station"], circle: "astana", days2: 25, note: "этап 7: сеть продана, второй круг в Астане со звёздами и перками" },
  { id: "stage8-balance", commit: "HEAD", days: 60, branches: ["center"], note: "этап 8: баланс, филиал в центре" },
  // WORKTREE — текущая рабочая папка (ещё не закоммичено): сохранение этапа 11 с целями филиалов, тратами позднего этапа и налогом в рассрочку
  { id: "stage11_5-main", commit: "WORKTREE", days: 24, note: "этап 11.5: до второй точки — цели и проекты главной точки",
    after: `state.cash = Math.max(state.cash, 3000000); state.level = Math.max(state.level, 10); state.lvlSeen = state.level; buyProj(); buyProj(); checkGoals();` },
  { id: "stage12-social", commit: "WORKTREE", days: 18, note: "этап 12: согласие на таблицу друзей и уже полученная награда за приглашение",
    after: `state.soc = { share: true, got: ["inviter:1001"] };` },
  { id: "stage13-season", commit: "WORKTREE", days: 20, note: "этап 13: сезон в разгаре, ступени, рамка в рекордах",
    after: `state.level = Math.max(state.level, 8); state.lvlSeen = state.level; questSync(); for (let i = 0; i < 40; i++) passAdd("quest", 3); state.cosm = { ...state.cosm, sf_winter: true }; state.recFrame = "winter";` },
  { id: "stage14-content", commit: "WORKTREE", days: 28, note: "этап 14: свои напитки в меню, достижения, виденные истории",
    after: `state.level = Math.max(state.level, 8); state.lvlSeen = state.level; migrateContent();
            for (const r of [{ base: "esp", milk: "oat", syrup: "salt", top: "nuts", name: "Ночной Алматы" }, { base: "tea", milk: "none", syrup: "apricot", top: "halva", name: "Апорт" }]) { state.mixSel = r; state.mixDay = -1; mixTaste(); }
            checkAchievements(); state.seenChains = { ...state.seenChains, critic: true };` },
  { id: "stage15-economy", commit: "WORKTREE", days: 65, branches: ["sleep"], note: "этап 15: цены 2026 года, два месячных отчёта по статьям, открытый разбор чашки",
    after: `state.cupSel = "cappuccino";` },
  { id: "stage16-ops", commit: "WORKTREE", days: 75, branches: ["sleep"], note: "этап 16: склад и свой заказ молока, акция Kaspi QR, изношенная кофемашина, прибавка бариста, копилка по дням",
    after: `state.order = { ...state.order, milk: 20 }; state.kaspi = true; state.autoTo = false; state.wear = { machine: 82, grinder: 40 }; state.taxAuto = 0.5; if (state.team[0]) state.team = state.team.map((m, i) => i ? m : { ...m, pay: 10 }); state.nextRaise = state.dayNum + 3; state.nextIndex = state.dayNum + 5;` },
  { id: "stage17-real", commit: "WORKTREE", days: 100, branches: ["station"], note: "этап 17: баланс «как в жизни», филиал, кассовый разрыв и отсрочка у поставщика",
    after: `takeLoan("supplier", 1000000);` },
  { id: "stage11-growth", commit: "WORKTREE", days: 70, branches: ["sleep", "station"], note: "этап 11: два филиала с целями, флагман/реклама/благотворительность/район, налог в рассрочку",
    after: `state.cash = Math.max(state.cash, 40000000); buyFlag(); buyFlag(); buyAds("social"); buyCharity(); buyHood("main"); { const b = branchList()[0]; buyHood(b.id); buyTrain(b); }
            state.taxLater = { amt: 800000, day: state.dayNum + 12 };` },
];

// Игрок-бот, общий для всех версий (минимум API: startDay / afterDayQueue / proceed / applyChoice и т.д.)
const PLAYER = (branches) => `
(function () {
  const out = { rescues: 0, opened: [], want: ${JSON.stringify(branches || [])} };
  const has = (n) => { try { return typeof eval(n) !== "undefined"; } catch (_) { return false; } };
  const pick = (choices) => { let bi = 0, bs = -1e12;
    choices.forEach((c, i) => { const cost = (c.cost || 0); if (cost > state.cash * 0.5) return; const s = (c.cash || 0) - cost; if (s > bs) { bs = s; bi = i; } }); return bi; };
  out.spend = function () {
    const buffer = monthlyBills().total + 300000;
    for (const u of UPGRADES) {
      const lvl = upLevel(u.id);
      if (lvl >= u.levels.length) continue;
      if (has("isUnlocked") && !isUnlocked("upgrade", u.id)) continue;
      if (has("upgradeBlocked") && upgradeBlocked(u)) continue;
      const price = u.levels[lvl];
      if (state.cash - price < buffer) continue;
      state.cash -= price; state.upgrades = { ...state.upgrades, [u.id]: lvl + 1 };
      state.ledger = { ...state.ledger, upgrades: (state.ledger.upgrades || 0) + price };
      break;
    }
  };
  // Нужный район выбирается прямо: деньги и уровень подкручиваем (это «правдоподобное» сохранение, а не честная игра)
  out.openWanted = function () {
    if (!has("openPoint") || !out.want.length) return;
    if (branchList().length >= out.want.length) return;
    const d = out.want[branchList().length];
    if (has("curLevel") && has("BRANCH")) { const need = BRANCH.levels[Math.min(branchList().length, BRANCH.levels.length - 1)]; if (curLevel() < need) { state.level = need; state.lvlSeen = need; } }
    const cost = openCost(d); if (state.cash < cost + 400000) state.cash = cost + 400000;
    if (has("openBlock") && openBlock(d)) return;
    state.openSel = { d, spec: defaultSpecFor(d), mi: 1 };
    if (openPoint()) out.opened.push({ day: state.dayNum, d });
  };
  out.playDay = function () {
    if (state.screen === "victory") state.screen = "hub";
    out.spend();
    startDay();
    const d = state.day;
    if (d.decision && !d.decision.result) applyDecision(pick(DAY_DECISIONS.find((x) => x.id === d.decision.id).choices));
    if (has("finishDayXp")) finishDayXp();
    { const need = Math.max(0, state.taxOwed - state.taxReserve), put = Math.min(need, Math.max(0, state.cash)); if (has("moveReserve")) moveReserve(put); else { state.cash -= put; state.taxReserve += put; } }
    state.screen = "results";
    state.queue = afterDayQueue();
    proceed();
    let guard = 0;
    while (guard++ < 14) {
      const s = state.screen;
      if (s === "hub") break;
      if (s === "victory") { state.screen = "hub"; state.won = true; break; }
      if (s === "event") {
        const e = currentEvent();
        try { applyChoice(e, pick(e.choices)); } catch (err) { out.skipped = (out.skipped || 0) + 1; state.event = null; state.screen = "hub"; break; } // у самых старых версий есть событие без effects
        proceed(); continue;
      }
      if (s === "rescue") {
        out.rescues++;
        for (const id of ["brother", "bank", "micro"]) {
          const L = LOANS.find((x) => x.id === id);
          if (loanBlocked(L)) continue;
          takeLoan(id, Math.min(loanAmounts(L, -state.cash)[0], L.max));
          if (state.cash >= 0) break;
        }
        proceed(); continue;
      }
      proceed();
    }
    // «Подушка»: музей — это сохранения живых игроков, а не бота-неудачника. Если касса просела — докидываем, чтобы сохранение было здоровым.
    if (out.want.length && state.cash < 800000) { state.cash += 1500000; out.subsidy = (out.subsidy || 0) + 1; }
    return state.screen !== "bankrupt";
  };
  return out;
})()
`;

// Открытие дверей: у старых версий это было прямо в main.js, поэтому повторяем generic (недостающие поля берутся из freshState)
const SETUP = `
  state = { ...freshState(), screen: "setup", characterId: "barista", difficulty: "normal", name: "Айдар" };
  if (typeof syncCity === "function") syncCity();
  {
    // «рекомендуемый набор» из последней версии (RECOMMENDED), если у этой версии есть такие варианты; иначе — первый вариант
    const rec = __REC__, ch = {};
    for (const g of allGroups()) ch[g.key] = g.options.some((o) => o.id === rec[g.key]) ? rec[g.key] : g.options[0].id;
    state.choices = ch;
  }
  __OPEN__
`;
const OPEN = `
  if (typeof openDoors === "function") openDoors();
  else {
    const patch = { screen: "hub", cash: budget().left, dayNum: 0, pop: 0, effects: [], ratings: [], history: [], upgrades: {}, taxOwed: 0, taxReserve: 0,
      ledger: emptyLedger(1), reports: [], queue: [], menu: typeof startMenu === "function" ? startMenu() : defaultMenu(), rival: null,
      rivalDay: randInt(RIVAL.appearDay[0], RIVAL.appearDay[1]), lastLogin: "", streak: 0, dailyPending: null, nextWeather: pickWeather(1) };
    if (typeof startLevelPatch === "function") Object.assign(patch, { xpVer: 1, ...startLevelPatch(), xpWelcome: false, heroTaps: 0 });
    else if (typeof migrateXp === "function") Object.assign(patch, { xpVer: 1, xp: 0, level: 1, lvlSeen: 1, xpWelcome: false, heroTaps: 0 });
    if (typeof migrateNet === "function") Object.assign(patch, { at: "main", netVer: 1, netWelcome: false, netSel: "", openSel: null, brSel: "", brHire: false, chest: null, branches: [] });
    if (typeof migrateFr === "function") Object.assign(patch, { sixAt: 0, regLast: 0 });
    state = { ...state, ...patch };
  }
`;

const REC = JSON.stringify(makeGame(1, "normal").run("RECOMMENDED.choices"));
function build(entry) {
  const worktree = entry.commit === "WORKTREE";
  const tmp = worktree ? ROOT : fs.mkdtempSync(path.join(os.tmpdir(), "aura-museum-"));
  if (!worktree) execSync(`git -C ${JSON.stringify(ROOT)} archive ${entry.commit} | tar -x -C ${JSON.stringify(tmp)}`);
  // порядок скриптов — как в index.html этого коммита (кроме main.js, sound.js, scene.js, assets.js)
  const html = fs.readFileSync(path.join(tmp, "index.html"), "utf8");
  const files = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((f) => /^(data\.js|js\/)/.test(f) && !/main\.js|assets\.js/.test(f));
  const { run } = makeGame(7, "normal", { root: tmp, files });
  run((SETUP.replace("__REC__", REC)).replace("__OPEN__", OPEN), "setup");
  const bot = run(PLAYER(entry.branches), "player");
  let rescues = 0;
  for (let i = 0; i < entry.days; i++) {
    // филиалы открываем в середине срока, чтобы у них успел накопиться стаж
    if (entry.branches && bot.opened.length < entry.branches.length && i >= 10 + bot.opened.length * 6) bot.openWanted();
    if (!bot.playDay()) throw new Error(`${entry.id}: банкротство на дне ${i + 1}`);
  }
  if (entry.circle) {
    // продаём сеть (франшиза) и открываем новый круг в другом городе
    run(`state.won = true; state.screen = "hub"; state.day = null; state.queue = []; state.event = null; state.frSel = ${JSON.stringify(entry.circle)}; franchiseSell(${JSON.stringify(entry.circle)});`, "sell");
    run(`{ const rec = ${REC}, ch = {}; for (const g of allGroups()) ch[g.key] = g.options.some((o) => o.id === rec[g.key]) ? rec[g.key] : g.options[0].id; state.choices = ch; }`, "choices");
    run(OPEN.replace("if (typeof openDoors === \"function\") openDoors();\n  else", "if (false) ;\n  else"), "open2");
    const bot2 = run(PLAYER([]), "player2");
    for (let i = 0; i < entry.days2; i++) if (!bot2.playDay()) throw new Error(`${entry.id}: банкротство во втором круге`);
    rescues += bot2.rescues;
  }
  rescues += bot.rescues;
  if (entry.after) run(entry.after, "after");
  // как у игрока, закрывшего игру на главном экране
  run(`if (state.cash < 1000000) state.cash = 1000000; state.screen = "hub"; state.day = null; state.queue = []; state.event = null; state.savedAt = Date.now();`, "finish");
  const json = run("JSON.stringify(state)", "dump");
  if (!worktree) fs.rmSync(tmp, { recursive: true, force: true });
  const st = JSON.parse(json);
  return { json, info: `день ${st.dayNum}, касса ${Math.round(st.cash)}, ур. ${st.level ?? "—"}, точек ${1 + (st.branches || []).length}, спасений ${rescues}, подушек ${bot.subsidy || 0}` };
}

const want = process.argv.slice(2);
fs.mkdirSync(path.join(__dirname, "saves"), { recursive: true });
for (const e of MUSEUM) {
  if (want.length && !want.some((w) => e.id.startsWith(w))) continue;
  try {
    const r = build(e);
    fs.writeFileSync(path.join(__dirname, "saves", e.id + ".json"), r.json);
    console.log(`✓ ${e.id}  ${e.commit}  ${r.info}  (${Math.round(r.json.length / 1024)} КБ)`);
    if (e.id === "stage7-franchise") {
      // «Слабый» игрок: филиалы в центре и ТРЦ запущены, но заброшены (поток и оценка как в первый день). Аренда ×2,3 бьёт по такому сильнее всего.
      const st = JSON.parse(r.json);
      st.branches = st.branches.map((b) => ({ ...b, pop: 15, ratings: [2.2], rating: 2.2, rate: 0, hires: 0, ups: {}, lastGuests: 9, lastProfit: 5000, lastRevenue: 9000 }));
      fs.writeFileSync(path.join(__dirname, "saves", "stage7-weak-premium.json"), JSON.stringify(st));
      console.log("✓ stage7-weak-premium  (из stage7-franchise: заброшенные филиалы в центре, ТРЦ и на вокзале)");
    }
  } catch (err) {
    console.log(`✗ ${e.id}: ${err.stack.split("\n").slice(0, 3).join(" | ")}`);
  }
}
