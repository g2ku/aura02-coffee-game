// Общие части бота: загрузка настоящей игры (data.js + js/*.js) в Node без браузера и сам игрок-бот.
// Используется tools/balance-bot.js, tools/make-saves.js и tools/check-saves.js.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.join(__dirname, "..");
const FILES = ["data.js", "js/core.js", "js/log.js", "js/level.js", "js/peak.js", "js/guests.js", "js/network.js", "js/quests.js", "js/sim.js", "js/ui.js", "js/econ.js", "js/ops.js", "js/advice.js", "js/real.js", "js/people.js", "js/waves.js", "js/hook.js", "js/fun.js", "js/netui.js", "js/questui.js", "js/season.js", "js/franchise.js", "js/growth.js", "js/content.js", "js/dev.js", "js/social.js", "js/nav.js"];

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Окружение без браузера ----------
function makeGame(seed, difficulty, o = {}) {
  const root = o.root || ROOT, files = o.files || FILES, tap = o.tap || 1500;
  const noop = () => {};
  const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "style" || k === "classList" || k === "dataset" ? stub() : stub()), apply: () => stub(), set: () => true });
  const store = {};
  const ctx = {
    console, Math: Object.create(Math), Date, JSON, Intl, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
    performance: { now: () => ctx.__t }, __t: 0, __tap: tap, __buf: o.buf, __weak: o.weak, __choice: o.choice, __idle: o.idle,
    requestAnimationFrame: noop, cancelAnimationFrame: noop,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    location: { search: "?test", href: "http://localhost/?test" },
    navigator: { clipboard: null, language: "ru" },
    document: { getElementById: () => stub(), addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], createElement: () => stub(), body: stub(), hidden: false },
    Image: function () {}, btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("binary"),
    escape, unescape, Audio: function () {},
  };
  // Виртуальные часы ТОЛЬКО для журнала (js/log.js): бот играет день за миллисекунды, а минуты игры нужны осмысленные. Игровые даты не трогаем.
  // Бот двигает ctx.__logClock (день ≈ 2 минуты, сыгранный час пик ≈ +30 с, между сессиями — «ночь»).
  ctx.__logClock = o.clock || Date.now();
  ctx.window = ctx; ctx.self = ctx; ctx.window.scrollTo = noop; ctx.window.scrollY = 0;
  const R = mulberry(seed * 7919 + 13);
  ctx.Math.random = R;
  vm.createContext(ctx);
  const run = (code, name) => vm.runInContext(code, ctx, { filename: name });
  // заглушки того, что живёт в main.js / sound.js / scene.js
  run(`
    const Sound = new Proxy({}, { get: () => () => {} });
    const scene = new Proxy({}, { get: () => () => {} });
    let render = () => { globalThis.__logClock += state.screen === "day" ? 1100 : 3000; if (typeof logScreen === "function") logScreen(); };  // журнал экранов (js/log.js): каждый показ экрана ≈ 3 с
    const aimg = (key, fallback = "") => fallback;           // js/assets.js в Node не грузим (там DOM и localStorage)
    const drinkIco = (it) => it.icon;
    const regIco = (r) => r.icon;
    const distIco = (d) => (d ? d.icon : "");
    const beanIco = () => "✨";
    const upIco = (u) => u.icon;
    const decorIco = (d) => d.icon;
    const weatherIco = (w) => w.icon;
    const baristaIco = (m) => "👨‍🍳";
    const eventIco = (e) => e?.icon || "✨";
    const firstGuestReady = () => true;
    const keepScroll = (p) => go(p);
  `, "prelude");
  for (const f of files) {
    if (fs.existsSync(path.join(root, f))) run(fs.readFileSync(path.join(root, f), "utf8"), f);
  }
  return { run, ctx };
}

// ---------- Игрок-бот ----------
const BOT = `
const TAPMS = globalThis.__tap || 1500;
(function () {
  const out = {};
  // Покупки улучшений главной точки, по порядку важности
  const UP_ORDER = ["hire_barista", "smm", "machine_up", "owner_skill", "loyalty", "seasonal", "pastry_up", "grinder_up", "helper", "train_staff"];
  const WEAK = !!globalThis.__weak;                             // «слабый игрок»: оставляет полмесяца платежей, не слушает предупреждения, не копит на налог и НДС, техника без мастера
  const BUF = WEAK ? 1.0 : globalThis.__buf || 1.0;                           // сколько месяцев платежей оставляем после открытия точки (игра предупреждает при <1,5; --buf 1.5 — бот слушается предупреждения)
  const toPay = () => CONFIG.monthDays - (state.dayNum % CONFIG.monthDays);   // дней до месячных платежей
  const vatDue = () => (typeof vatEstimate === "function" ? vatEstimate() : 0); // НДС спишется вместе с платежами (этап 16)
  const buffer = () => (WEAK ? monthlyBills().total * BUF : monthlyBills().total * (toPay() <= 4 ? Math.max(BUF, 1.5) : BUF) + vatDue() + 300000); // перед днём платежей бот слушается предупреждения игры (≥1,5 месяца)   // «налоговая стена» (этап 11): после покупки остаётся ≥1,5 месяца платежей
  const safe = () => (WEAK ? monthlyBills().total * BUF : monthlyBills().total * 1.0 + vatDue() + 300000);      // запас для обычных покупок (для точки нужен buffer — 1,5 месяца)
  out.ev = [];                                                  // дни, когда у бота «случилось что-то новое»: покупка, точка, цель
  const note = (k) => out.ev.push({ day: state.dayNum, k });
  const goalCount = () => (state.goalsDone || []).length + (state.mp.goals || []).length + branchList().reduce((s, b) => s + (b.goals || []).length, 0);
  const IDLE = !!globalThis.__idle;                             // «ничего не покупаю»: без покупок, улучшений и точек; на событиях — самое дешёвое
  const spend = () => {
    if (IDLE) return;
    let bought = true, guard = 0;
    while (bought && guard++ < 40) {
      bought = false;
      // филиалы: открываем при первой возможности
      if (!openBlock(bestDist())) {
        const d = bestDist(), cost = openCost(d);
        if (d && state.cash - cost >= buffer()) {
          state.openSel = { d, spec: defaultSpecFor(d), mi: 1 };
          if (openPoint()) { out.opened.push({ day: state.dayNum, d, lvl: curLevel(), cost }); note("open"); bought = true; continue; }
        }
      }
      // проекты главной точки (этап 11.5): это цели, берём сразу, как только по карману
      if (nextProj() && state.cash - projPrice(nextProj()) >= safe() && buyProj()) { note("proj"); bought = true; continue; }
      // копим на точку, если по уровню её уже можно открыть: улучшения главной берём только из «излишков»
      const saveFor = !openBlock(bestDist()) ? openCost(bestDist()) : 0;
      for (const id of UP_ORDER) {
        const u = UPGRADES.find((x) => x.id === id);
        const lvl = upLevel(id);
        if (!u || lvl >= u.levels.length || upgradeBlocked(u) || !isUnlocked("upgrade", id)) continue;
        if (id === "hire_barista" && withAt("main", shopStats).baristas * BARISTA_CAPACITY >= withAt("main", shopStats).machineCap) continue;
        const price = u.levels[lvl];
        if (state.cash - price < safe() + saveFor) continue;
        state.cash -= price; state.upgrades = { ...state.upgrades, [id]: lvl + 1 };
        state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + price };
        note("up"); bought = true; break;
      }
      if (bought) continue;
      for (const b of branchList()) {
        for (const u of BRANCH_UPS) {
          const lvl = b.ups?.[u.id] || 0, price = u.levels[lvl];
          if (price == null || state.cash - price < (bUps(b) < 3 ? safe() : safe() + price + saveFor)) continue; // первые 3 улучшения филиала — цели, берём сразу
          if (buyBranchUp(b, u.id)) { note("bup"); bought = true; break; }
        }
        if (bought) break;
      }
      if (bought) continue;
      // сильный управляющий (цель филиала «4★»): меняем, если кандидат лучше и есть излишки
      for (const b of branchList()) {
        if ((b.mgr?.sk || 0) >= 4 || !isUnlocked("feature", "pt2")) continue;
        const i = hireCandidates(b).findIndex((m) => m.sk >= 4);
        if (i >= 0 && state.cash - BRANCH.mgrChange >= safe() && hireManager(b, i)) { note("mgr"); bought = true; break; }
      }
      if (bought) continue;
      // траты позднего этапа (этап 11): излишки идут в обучение, районы, благотворительность, цех, флагман, рекламу
      if (lateOpen()) {
        const reserveNext = branchList().length < BRANCH.max ? openCost(bestDist()) : 0; // копим на следующую точку, даже если её открытие ждёт уровня
        const room = (price, k = 1) => price != null && state.cash - price * k >= safe() + reserveNext;
        for (const b of branchList()) { if ((room(trainPrice(b)) || (!b.train && state.cash - trainPrice(b) >= safe() + 1_500_000)) && buyTrain(b)) { note("train"); bought = true; break; } } // первое обучение — цель точки, берём сразу
        if (bought) continue;
        for (const p of points()) { const id = p.main ? "main" : p.id, has = p.main ? state.late.hood.main : p.b.hood; if (!has && (room(hoodPrice()) || (!p.main && state.cash - hoodPrice() >= safe() + 1_500_000)) && buyHood(id)) { note("hood"); bought = true; break; } }
        if (bought) continue;
        if (state.late.ch < LATE.charity.length && room(charityPrice()) && buyCharity()) { note("charity"); bought = true; continue; }
        if (!state.late.roast && !roastBlock() && room(roastPrice()) && buyRoast("house")) { note("roast"); bought = true; continue; }
        const fs = LATE.flag[flagStage()];
        if (fs && curLevel() >= fs.level && room(flagPrice(fs)) && buyFlag()) { note("flag"); bought = true; continue; }
        if (!adsActive()) { for (const a of [...LATE.ads].reverse()) if (room(adsPrice(a), 1.5) && buyAds(a.id)) { note("ads"); bought = true; break; } }
      }
    }
  };
  // Район для новой точки: самый выгодный по сроку окупаемости из тех, что по карману
  const bestDist = () => {
    let best = null, bp = 1e9;
    for (const d of DISTRICTS) {
      if (openBlock(d.id)) continue;
      const p = paybackOf(d.id).days;
      if (openCost(d.id) + buffer() > state.cash) continue;
      if (p < bp) { bp = p; best = d.id; }
    }
    if (!best) { // чтобы знать район даже если денег пока нет — самый окупаемый
      for (const d of DISTRICTS) { if (openBlock(d.id)) continue; const p = paybackOf(d.id).days; if (p < bp) { bp = p; best = d.id; } }
    }
    return best;
  };
  // Окупаемость района: открыть точку в «выжатом» состоянии (поток вышел на потолок) и прогнать автодни
  const pbCache = {};
  function paybackOf(distId, opts = {}) {
    const key = distId + "|" + (opts.idx ?? branchList().length) + "|" + Math.floor(state.dayNum / 25);
    if (!opts.fresh && pbCache[key]) return pbCache[key];
    const r = paybackRaw(distId, opts);
    return opts.fresh ? r : (pbCache[key] = r);
  }
  function paybackRaw(distId, opts = {}) {
    const spec = defaultSpecFor(distId);
    const cost = openCost(distId, opts.idx ?? branchList().length);
    const fake = { id: "probe", locId: distId, spec, mgr: mgrCandidates("probe")[1], ups: {}, ratings: [], rating: 0, rate: 0, hires: 0, pop: 30, opened: 1 };
    const saveB = state.branches, saveAt = state.at;
    state.branches = [...branchList(), fake];
    let revSum = 0, cogsSum = 0, profit = 0, n = 0, pop = 30, curPopSeries = [];
    const w = { traffic: 0 };
    for (let d = 1; d <= 480; d++) { // 120 дней разгона + полный год (360 дней), чтобы сезоны усреднились
      const r = autoDay("probe", state.dayNum + d, w);
      fake.pop = r.pop; // поток растёт сам
      if (d > 120) { profit += r.profit; revSum += r.revenue; cogsSum += r.cogs || 0; n++; }
      curPopSeries.push(r.guests);
    }
    // этап 17: те же статьи, что у главной (зарплаты со взносами, коммуналка, техника, списания, эквайринг, налог), без НДС
    const pnl = branchPnl(fake, revSum / n * CONFIG.monthDays, cogsSum / n * CONFIG.monthDays, false);
    state.branches = saveB; state.at = saveAt;
    const daily = pnl.net / CONFIG.monthDays;
    // средний рост: ~ половина рампы (45 дней) без прибыли + потом daily
    const ramp = BRANCH.rampDays * 0.5;
    return { cost, daily, netPct: pnl.rev ? Math.round(pnl.net / pnl.rev * 1000) / 10 : 0, rev: Math.round(revSum / n), days: daily > 0 ? Math.round(cost / daily + ramp) : 9999, guests: Math.round(curPopSeries[curPopSeries.length - 1]) };
  }
  out.paybackOf = paybackOf;
  out.opened = [];
  out.nDays = 0;
  out.rows = [];
  out.rescues = 0;

  const pickChoice = (choices, key) => {
    const costOf = (c) => (c.cost || 0) + (c.rentDeposit ? monthlyBills().rent * c.rentDeposit : 0) + (c.cash < 0 ? -c.cash : 0);
    // --choice first: «жмёт первую кнопку на экране», не читая; --choice random: наугад (средний игрок)
    if (globalThis.__choice === "first") { const order = choiceOrder(key, choices.length); return order.find((i) => costOf(choices[i]) <= state.cash) ?? order[0]; }
    if (globalThis.__choice === "random") { const ok = choices.map((c, i) => i).filter((i) => costOf(choices[i]) <= state.cash); return ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0; }
    if (IDLE) { let bi = 0, bc = 1e12; choices.forEach((c, i) => { if (costOf(c) < bc) { bc = costOf(c); bi = i; } }); return bi; }
    if (WEAK) return Math.floor(Math.random() * choices.length); // не раздумывая
    let bi = 0, bs = -1e12;
    choices.forEach((c, i) => {
      const cost = (c.cost || 0) + (c.rentDeposit ? monthlyBills().rent * c.rentDeposit : 0);
      if (cost > state.cash * 0.5) return;
      const s = (c.cash || 0) - cost + (c.effects || []).reduce((a, e) => a + (e.kind === "cash" ? e.value : e.kind === "order" ? e.cups * 800 : e.kind === "traffic" ? e.value * e.days * 3000 : e.kind === "pop" ? e.value * 40000 : 0), 0);
      if (s > bs) { bs = s; bi = i; }
    });
    return bi;
  };

  // «Умный» режим: бот встаёт за стойку в часы пик. Время подменено (performance.now), тап раз в --tap мс (1,5 с) по самому нетерпеливому гостю,
  // acc — шанс, что тап верный (иначе пропуск). Цель: доля довольных в часе пик около 70%.
  out.peakQ = [];
  function playPeaks(acc) {
    for (const def of PEAK.hours) {
      const d = state.day;
      if (!d || !isUnlocked("feature", def.unlock)) continue;
      state.dayShown = def.h;
      preparePeak();
      if (!state.day.peak || state.day.peak.stage !== "ask") continue;
      peakStart();
      if (!Peak.run) continue;
      let since = 0, guard = 0;
      while (Peak.run && guard++ < 2000) {
        globalThis.__t += 100; peakTick(); since += 100;
        if (!Peak.run) break;
        if (since >= TAPMS) {
          since = 0;
          const gs = Peak.run.guests;
          if (gs.length && Math.random() < acc) peakOrder(gs.slice().sort((a, b) => a.left - b.left)[0].order);
        }
      }
      const res = state.day.peak?.res;
      globalThis.__logClock += 30000;
      if (res) out.peakQ.push(res.q);
      peakContinue();
    }
    state.dayShown = 0;
  }
  out.smart = false; out.acc = 0.7;
  // Ручные закупки перед сменой: зерно и молоко обязательны, еда — по витрине
  const restock = () => {
    if (!atMain()) return;
    if (!WEAK && !IDLE) state.eveningSale = true;
    const est = dailyEst();
    const buyBatch = (buyFn, id, steps, getHave, minNeed, target) => {
      let g = 0;
      while (getHave() < minNeed && g++ < 15) {
        const want = Math.max(steps[0], target - getHave());
        const q = [...steps].reverse().find((s) => s <= want) || steps[0];
        if (!buyFn(id, q)) break;
      }
    };
    buyBatch(buyStock, "beans", COSTS.stock.beansSteps, () => stockSum(state.stock.beans), est.beans * 1.4, est.beans * (WEAK ? 2.5 : 4));
    buyBatch(buyStock, "milk", COSTS.stock.milkSteps, () => stockSum(state.stock.milk), est.milk * 1.35, est.milk * (WEAK ? 3.5 : 2.5));
    if (foodTier() >= 1) {
      for (const it of unlockedFoodItems()) {
        if (state.cash < 25_000) break;
        const avg = est.foodById[it.id] || 0;
        if (avg < 0.2) continue;
        const minNeed = it.life === 1 ? Math.max(1, avg * 0.85) : Math.max(1, avg * 1.1);
        const target = it.life === 1 ? Math.ceil(avg * (WEAK ? 1.5 : 1.05)) : Math.ceil(avg * (WEAK ? 2.4 : 1.7));
        buyBatch(buyFood, it.id, it.steps, () => foodQty(it.id), minNeed, target);
      }
    }
  };
  out.playDay = function () {
    if (state.screen === "hub" || state.screen === "victory") { if (state.screen === "victory") state.screen = "hub"; }
    // журнал (js/log.js): сессия начинается с первого дня, дальше «вечерние» сессии по ~7 дней с перерывом 10 часов
    if (typeof logSessionStart === "function") {
      if (!out.logOn) { out.logOn = 1; logMigrate(); logSessionStart(); }
      else if (++out.nDays % 7 === 0) { logSessionEnd(); globalThis.__logClock += 36000000; logSessionStart(); }
    }
    globalThis.__logClock += 120000;
    if (!WEAK && !IDLE && typeof compUrgentList === "function") {
      for (const it of compUrgentList(state.dayNum + 1)) {
        if (state.cash >= compCost(it)) doCompliance(it.id);
      }
    }
    if (!WEAK && !IDLE && typeof ownerState === "function") {
      const o = ownerState();
      if (o.pay > 0 && state.cash < monthlyBills().total * 0.9) ownerSetPay(0);
      else if (o.pay === 0 && state.cash > monthlyBills().total * 2.0) ownerSetPay(OWNER.defaultPay);
      if (o.fatigue >= 68 && o.offDay !== state.dayNum + 1) {
        if (state.cash > OWNER.subCost + 300_000) ownerHireSub();
        else ownerTakeRest();
      }
    }
    if (!WEAK && !IDLE && typeof reviewsList === "function") {
      for (const r of reviewsList()) {
        if (!r.reply) replyReview(r.id, r.stars >= 4 ? 0 : state.cash > 300_000 ? 0 : 1);
      }
    }
    if (!WEAK && !IDLE && typeof baristaStoryDue === "function") {
      (state.team || []).forEach((m, i) => {
        const st = baristaStoryDue(m);
        if (st) applyBaristaStory(i, state.cash > 500_000 && (st.choices[0].cost || 0) <= state.cash ? 0 : 1);
      });
    }
    if (!WEAK && !IDLE && typeof resolveBranchIssue === "function") {
      for (const b of branchList()) {
        const iss = branchIssueOf(b);
        if (iss) {
          const pick = state.cash > 600_000 && (iss.choices[0].cost || 0) <= state.cash ? 0 : iss.choices.length - 1;
          resolveBranchIssue(b.id, pick);
        }
      }
    }
    spend();
    restock();
    startDay();
    if (out.smart) playPeaks(out.acc);
    // ситуация во время дня
    const d = state.day;
    if (d.decision && !d.decision.result) applyDecision(pickChoice(DAY_DECISIONS.find((x) => x.id === d.decision.id).choices, d.decision.id));
    finishDayXp();
    const g0 = goalCount();
    // аккуратный игрок откладывает налог каждый день (копилка в «Финансах»)
    if (!WEAK) { const need = Math.max(0, state.taxOwed - state.taxReserve), put = Math.min(need, Math.max(0, state.cash)); if (typeof moveReserve === "function") moveReserve(put); else { state.cash -= put; state.taxReserve += put; } }
    state.screen = "results";
    state.queue = afterDayQueue();
    proceed();
    let guard = 0;
    while (guard++ < 12) {
      const s = state.screen;
      if (s === "hub") break;
      if (s === "victory") { out.victoryDay = out.victoryDay || state.dayNum; state.screen = "hub"; state.won = true; break; }
      if (s === "event") { const e = currentEvent(); applyChoice(e, pickChoice(e.choices, e.chainId || e.id)); proceed(); continue; }
      if (s === "rescue") {
        out.rescues++;
        let ok = false;
        for (const id of ["brother", "bank", "supplier", "micro"]) {
          const L = LOANS.find((x) => x.id === id);
          if (loanBlocked(L)) continue;
          const need = -state.cash;
          const amt = loanAmounts(L, need)[0];
          takeLoan(id, Math.min(amt, L.max));
          if (state.cash >= 0) { ok = true; break; }
        }
        if (!ok && state.cash < 0) { out.bankrupt = state.dayNum; return false; }
        proceed(); continue;
      }
      if (s === "report" || s === "taxpaid") { proceed(); continue; }
      proceed();
    }
    if (state.screen === "bankrupt") { out.bankrupt = state.dayNum; return false; }
    if (goalCount() > g0) note("goal");
    return true;
  };

  out.pay = {};                                                // id филиала → { cost, day, sum, back }
  const trackPayback = () => {
    for (const b of branchList()) {
      const p = out.pay[b.id] || (out.pay[b.id] = { cost: out.opened.find((o) => b.locId === o.d)?.cost ?? openCost(b.locId), day: state.dayNum, sum: 0, back: null });
      if (p.back != null || b.lastRevenue == null) continue;
      p.sum += branchPnl(b, b.lastRevenue * CONFIG.monthDays, (b.lastCogs || 0) * CONFIG.monthDays).net / CONFIG.monthDays;
      if (p.sum >= p.cost) p.back = state.dayNum - p.day + 1;
    }
  };
  out.snap = function () {
    trackPayback();
    const net = netMonthRevenue();
    out.rows.push({ day: state.dayNum, cash: Math.round(state.cash), lvl: curLevel(), pts: pointCount(), rating: +(state.ratings[state.ratings.length - 1] || 0), pop: Math.round(state.pop), net: Math.round(net), bills: Math.round(monthlyBills().total) });
  };
  return out;
})()
`;


module.exports = { makeGame, BOT, mulberry, ROOT, FILES };
