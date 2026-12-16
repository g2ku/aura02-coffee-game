// ============================================================
//  Aura02 Coffee — этап 30: Новые живые механики
//  • «9 бар: настройка помола» — аркадная мини-игра на тайминг перед сменой
//  • «Комбо дня» — синергия «Напиток + Еда» под погоду и день недели
//  • «Кофейная дуэль» — 3-дневный баттл со ставкой против соперника из Топ-10
//  Грузится после hook.js (index.html, tools/bot-lib.js).
// ============================================================

// ---------- 1. Мини-игра «9 бар: настройка помола» ----------
const dialInToday = () => (state.dialIn && state.dialIn.day === (state.dayNum || 0) + 1 ? state.dialIn : null);
const dialInQuality = () => dialInToday()?.q || 0;

const DialGame = {
  open: false, el: null, raf: 0, pos: 10, dir: 1, last: 0, stopped: false,
  goldHalf: 7, greenHalf: 18, speed: 78,
};

function openDialGame() {
  if (DialGame.open) return;
  const wear = state.wear?.grinder || 0;
  DialGame.open = true;
  DialGame.stopped = false;
  DialGame.pos = 12;
  DialGame.dir = 1;
  DialGame.last = performance.now();
  // чем изношеннее кофемолка, тем быстрее бегает стрелка и уже золотая зона
  DialGame.goldHalf = clamp(Math.round(8.5 - wear * 0.04), 4.5, 8.5);
  DialGame.greenHalf = clamp(Math.round(20 - wear * 0.08), 11, 20);
  DialGame.speed = Math.round(72 + wear * 0.55);

  const el = document.createElement("div");
  el.className = "lvl-overlay dial-overlay";
  el.innerHTML = `
    <div class="lvl-card dial-card" role="dialog" aria-label="Настройка помола 9 бар">
      <div class="lvl-kicker">Перед сменой · кофемолка</div>
      <h2>🎛️ Помол 9 бар</h2>
      <p class="muted">Поймай бегунок в центре шкалы, чтобы эспрессо сегодня был идеальным.${wear >= 40 ? ` Износ кофемолки ${Math.round(wear)}% — шкала уже!` : ""}</p>
      <div class="dial-bar">
        <div class="dial-green" style="left:${50 - DialGame.greenHalf}%;width:${DialGame.greenHalf * 2}%"></div>
        <div class="dial-gold" style="left:${50 - DialGame.goldHalf}%;width:${DialGame.goldHalf * 2}%"></div>
        <div class="dial-needle" id="dialNeedle" style="left:12%"></div>
      </div>
      <div class="dial-legend"><small>недоэкстракт</small><small class="gold"><b>9 бар</b></small><small>пережжён</small></div>
      <div id="dialRes" class="dial-res"></div>
      <div class="lvl-btns" id="dialBtns">
        <button class="btn primary" id="dialStop">⏹ СТОП!</button>
        <button class="btn small ghost" id="dialCancel">Закрыть</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  DialGame.el = el;

  el.querySelector("#dialStop").onclick = stopDialGame;
  el.querySelector("#dialCancel").onclick = closeDialGame;
  const tick = (now) => {
    if (!DialGame.open || DialGame.stopped) return;
    const dt = Math.min(0.05, (now - DialGame.last) / 1000);
    DialGame.last = now;
    DialGame.pos += DialGame.dir * DialGame.speed * dt;
    if (DialGame.pos >= 98) { DialGame.pos = 98; DialGame.dir = -1; }
    if (DialGame.pos <= 2) { DialGame.pos = 2; DialGame.dir = 1; }
    const nd = el.querySelector("#dialNeedle");
    if (nd) nd.style.left = `${DialGame.pos.toFixed(1)}%`;
    DialGame.raf = requestAnimationFrame(tick);
  };
  DialGame.raf = requestAnimationFrame(tick);
}

function stopDialGame() {
  if (!DialGame.open || DialGame.stopped) return;
  DialGame.stopped = true;
  cancelAnimationFrame(DialGame.raf);
  const dist = Math.abs(DialGame.pos - 50);
  const tier = dist <= DialGame.goldHalf ? "perfect" : dist <= DialGame.greenHalf ? "good" : "miss";
  const cfg = DIAL_IN[tier];
  state.dialIn = { day: (state.dayNum || 0) + 1, tier, q: cfg.q, label: cfg.label };
  if (tier === "perfect") { Sound.good(); notify("success"); }
  else if (tier === "good") Sound.click();
  else Sound.bad();
  if (typeof addXp === "function") addXp(cfg.xp, { nosave: true });
  save();

  const res = DialGame.el?.querySelector("#dialRes");
  const btns = DialGame.el?.querySelector("#dialBtns");
  if (res) {
    res.innerHTML = `<p class="note ${tier === "miss" ? "bad" : ""}"><b>${cfg.label}</b><br/>Качество кофе на день: <b>${cfg.q > 0 ? "+" : ""}${cfg.q}</b> · +${cfg.xp} XP</p>`;
  }
  if (btns) {
    const canRetry = tier === "miss" && state.cash >= DIAL_IN.retryCost;
    btns.innerHTML = `
      ${canRetry ? `<button class="btn primary" id="dialRetry">🔄 Перенастроить · ${money(DIAL_IN.retryCost)}</button>` : ""}
      <button class="btn ${canRetry ? "ghost" : "primary"}" id="dialDone">Готово</button>`;
    const rBtn = btns.querySelector("#dialRetry");
    if (rBtn) rBtn.onclick = () => {
      if (state.cash < DIAL_IN.retryCost) return;
      state.cash -= DIAL_IN.retryCost;
      state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + DIAL_IN.retryCost };
      save();
      closeDialGame();
      openDialGame();
    };
    btns.querySelector("#dialDone").onclick = () => { closeDialGame(); render(); };
  }
}

function closeDialGame() {
  cancelAnimationFrame(DialGame.raf);
  DialGame.open = false;
  DialGame.stopped = true;
  if (DialGame.el) { DialGame.el.remove(); DialGame.el = null; }
}

function dialHubStrip() {
  if ((state.dayNum || 0) < 1) return "";
  const d = dialInToday();
  if (d) {
    return `<div class="panel dial-strip ${d.tier === "miss" ? "bad" : "ok"}"><div class="kv"><span>🎛️ Помол на смену: <b>${d.label}</b></span><b class="${d.q >= 0 ? "pos" : "neg"}">${d.q > 0 ? "+" : ""}${d.q} кач.</b></div></div>`;
  }
  return `<button class="panel dial-strip ready" data-action="open-dial"><div class="kv"><b>🎛️ Настроить помол «9 бар»</b><span class="gold">мини-игра →</span></div><small class="muted">Поймай идеальную экстракцию перед сменой: до +6 к качеству кофе и +20 XP!</small></button>`;
}

// ---------- 2. Комбо дня (Напиток + Еда) ----------
function comboToday() {
  const c = state.comboPair;
  if (!c || !c.drink || !c.food) return null;
  return c;
}

function comboEval(drinkId, foodId, dayNum = (state.dayNum || 0) + 1, weather = null) {
  if (!drinkId || !foodId || typeof COMBO_SYNERGY === "undefined") return { score: 0, pastryPct: 0, trafficPct: 0, label: "" };
  const w = weather || state.nextWeather || (typeof weatherFor === "function" ? weatherFor(dayNum) : null);
  const wk = typeof isWeekend === "function" ? isWeekend(dayNum) : false;
  const rule = COMBO_SYNERGY.find((r) => r.cond(w, wk)) || COMBO_SYNERGY[2];
  const dOk = rule.drinks.includes(drinkId);
  const fOk = rule.foods.includes(foodId);
  if (dOk && fOk) return { score: 2, pastryPct: 10, trafficPct: 2, label: rule.label };
  if (dOk || fOk) return { score: 1, pastryPct: 4, trafficPct: 0, label: rule.label };
  return { score: 0, pastryPct: -4, trafficPct: -1, label: rule.label };
}

function comboFx(key, dayNum = (state.dayNum || 0) + 1) {
  const c = comboToday();
  if (!c) return 0;
  return comboEval(c.drink, c.food, dayNum)[key] || 0;
}

function comboHubCard() {
  if ((state.dayNum || 0) < 2) return "";
  const drinks = (typeof MENU_ITEMS !== "undefined" ? MENU_ITEMS : []).filter((m) => isUnlocked("drink", m.id) && state.menu?.[m.id] !== false).slice(0, 8);
  const foods = typeof unlockedFoodItems === "function" ? unlockedFoodItems().slice(0, 8) : [];
  if (!drinks.length || !foods.length) return "";
  const cur = state.comboPair || { drink: drinks[0].id, food: foods[0].id };
  const dObj = drinks.find((x) => x.id === cur.drink) || drinks[0];
  const fObj = foods.find((x) => x.id === cur.food) || foods[0];
  const nextD = (state.dayNum || 0) + 1;
  const w = state.nextWeather || (typeof weatherFor === "function" ? weatherFor(nextD) : null);
  return `
    <details class="panel combo-card" data-fold="combo" ${typeof UI_OPEN !== "undefined" && UI_OPEN.combo ? "open" : ""}>
      <summary class="kv"><span>✨ <b>Комбо дня:</b> ${esc(dObj.name)} + ${esc(fObj.name)}</span><span class="gold">настроить</span></summary>
      <p class="muted">Подбери пару под ${w ? `${w.icon} ${w.name.toLowerCase()}` : "погоду"} и ${typeof isWeekend === "function" && isWeekend(nextD) ? "выходной" : "будний день"} — удачное комбо даёт до +10% продаж еды и +2% гостей, а неудачное отпугивает.</p>
      <small class="muted">Напиток:</small>
      <div class="combo-chips">${drinks.map((m) => `<button class="chip ${m.id === dObj.id ? "active" : ""}" data-action="set-combo" data-k="drink" data-id="${m.id}">${m.icon} ${esc(m.name)}</button>`).join("")}</div>
      <small class="muted">Еда к напитку:</small>
      <div class="combo-chips">${foods.map((f) => `<button class="chip ${f.id === fObj.id ? "active" : ""}" data-action="set-combo" data-k="food" data-id="${f.id}">${f.icon} ${esc(f.name)}</button>`).join("")}</div>
    </details>`;
}

// ---------- 3. Кофейная дуэль на 3 дня ----------
function duelAvailable() {
  if (typeof DUEL_CFG === "undefined" || (state.dayNum || 0) < 5) return false;
  if (state.duel) return false;
  if (state.duelCdUntil && state.dayNum < state.duelCdUntil) return false;
  const info = typeof cityRankInfo === "function" ? cityRankInfo() : null;
  return !!(info && info.next);
}

function startDuel() {
  if (!duelAvailable() || state.cash < DUEL_CFG.stake) return false;
  const info = cityRankInfo();
  const r = info.next;
  state.cash -= DUEL_CFG.stake;
  state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + DUEL_CFG.stake };
  state.duel = {
    rivalRank: r.rank, rivalName: r.name, rivalIcon: r.icon,
    day: 0, days: DUEL_CFG.days, myScore: 0, rvScore: 0,
  };
  state.toast = `⚔️ Дуэль с «${r.name}» началась! 3 дня на очки — победитель забирает ${money(DUEL_CFG.winPrize)} и +${DUEL_CFG.winPrestige} престижа!`;
  return true;
}

function duelTickDay(day) {
  const du = state.duel;
  if (!du) return "";
  const myPts = Math.round((day.totals?.served || 0) + (day.rating || 3.5) * 28 + (craftIsPerfect(day.craft?.result) ? 45 : 0) + (day.bestPeakCombo || 0) * 4);
  // соперник держится близко к среднему уровню игрока — интрига до 3-го дня!
  const baseRv = Math.max(120, Math.round(myPts * rand(0.84, 1.09)));
  du.day += 1;
  du.myScore += myPts;
  du.rvScore += baseRv;
  if (du.day >= du.days) {
    const won = du.myScore >= du.rvScore;
    const finalScore = `${du.myScore} : ${du.rvScore}`;
    const name = du.rivalName;
    state.duel = null;
    state.duelCdUntil = (state.dayNum || 0) + DUEL_CFG.cooldown;
    if (won) {
      state.cash += DUEL_CFG.winPrize;
      state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + DUEL_CFG.winPrize };
      state.duelPrestige = (state.duelPrestige || 0) + DUEL_CFG.winPrestige;
      state.duelsWon = (state.duelsWon || 0) + 1;
      if (typeof addBeans === "function") addBeans(DUEL_CFG.winBeans);
      if (typeof addXp === "function") addXp(DUEL_CFG.winXp, { nosave: true });
      return `🏆 ПОБЕДА в дуэли против «${name}» (${finalScore})! Приз +${money(DUEL_CFG.winPrize)}, +${DUEL_CFG.winPrestige} престижа и +${DUEL_CFG.winBeans} ✨!`;
    }
    return `⚔️ Дуэль против «${name}» проиграна (${finalScore}). Ставка ${money(DUEL_CFG.stake)} ушла сопернику — реванш через ${DUEL_CFG.cooldown} дн.!`;
  }
  state.duel = { ...du };
  const lead = du.myScore >= du.rvScore ? "ты впереди!" : "соперник впереди!";
  return `⚔️ Дуэль (день ${du.day}/${du.days}): ${du.myScore} : ${du.rvScore} против «${du.rivalName}» — ${lead}`;
}

function duelHubCard() {
  const du = state.duel;
  if (du) {
    const myLead = du.myScore >= du.rvScore;
    return `
      <div class="panel duel-card">
        <div class="kv"><b>⚔️ Дуэль · день ${du.day + 1}/${du.days}</b><span class="${myLead ? "pos" : "neg"}">${myLead ? "впереди" : "догоняй!"}</span></div>
        <div class="duel-score">
          <div><small>Ты</small><b class="gold">${du.myScore}</b></div>
          <span class="muted">vs</span>
          <div><small>${du.rivalIcon} ${esc(du.rivalName)}</small><b>${du.rvScore}</b></div>
        </div>
        <small class="muted">Очки дают чашки, рейтинг, час пик и идеальные VIP-заказы. Приз: +${moneyShort(DUEL_CFG.winPrize)} и +${DUEL_CFG.winPrestige} престижа.</small>
      </div>`;
  }
  if (!duelAvailable()) return "";
  const r = cityRankInfo().next;
  if (!r) return "";
  const cant = state.cash < DUEL_CFG.stake;
  return `
    <div class="panel duel-invite">
      <div class="kv"><b>⚔️ Бросить вызов ${r.icon} #${r.rank} ${esc(r.name)}</b><span class="muted">3 дня</span></div>
      <p class="muted">Ставка ${money(DUEL_CFG.stake)} → при победе ${money(DUEL_CFG.winPrize)}, +${DUEL_CFG.winPrestige} престижа и +${DUEL_CFG.winBeans} ✨.</p>
      <button class="btn small primary" data-action="start-duel" ${cant ? "disabled" : ""}>⚔️ Начать дуэль · ${money(DUEL_CFG.stake)}</button>
    </div>`;
}

const funActions = {
  "open-dial": () => { Sound.click(); openDialGame(); },
  "set-combo": (el) => {
    Sound.click(); haptic();
    const cur = state.comboPair || {};
    state.comboPair = { ...cur, [el.dataset.k]: el.dataset.id };
    save(); keepScroll({});
  },
  "start-duel": () => {
    if (!startDuel()) return;
    Sound.good(); notify("success"); keepScroll({});
  },
  "open-auction": () => { Sound.click(); openAuction(); },
  "open-cup": () => { Sound.click(); openBaristaCup(); },
};

// ---------- 4. Аукцион редких микролотов зерна (Этап 31) ----------
function activeMicrolot(dayNum = state.dayNum) {
  const m = state.microlot;
  return m && (m.untilDay || 0) >= (dayNum || 0) ? m : null;
}

function microlotFx(key, dayNum = state.dayNum) {
  const m = activeMicrolot(dayNum);
  return m ? (m[key] || 0) : 0;
}

function auctionSlotLot(dayNum = state.dayNum) {
  if (typeof MICROLOTS === "undefined" || !MICROLOTS.length || (dayNum || 0) < 6) return null;
  const slot = Math.floor(dayNum / 5);
  if (state.auctionDoneSlot === slot) return null;
  if (activeMicrolot(dayNum)) return null;
  const idx = strHash(`auc|${slot}|${state.city || "almaty"}`) % MICROLOTS.length;
  return { ...MICROLOTS[idx], slot };
}

const AucModal = { open: false, el: null, lot: null, bid: 0, round: 0, aiCap: 0, leader: "", log: [] };

function openAuction() {
  const lot = auctionSlotLot();
  if (!lot || AucModal.open) return;
  AucModal.open = true;
  AucModal.lot = lot;
  AucModal.bid = lot.start;
  AucModal.round = 1;
  AucModal.aiCap = Math.round((lot.maxAi * rand(0.78, 1.05)) / 5000) * 5000;
  AucModal.leader = "Зерно и Дым";
  AucModal.log = [`🔨 Старт торгов: «Зерно и Дым» ставит ${money(lot.start)}.`];
  renderAuctionModal();
}

function renderAuctionModal() {
  const { lot, bid, round, leader, log } = AucModal;
  if (!AucModal.el) {
    const el = document.createElement("div");
    el.className = "lvl-overlay auc-overlay";
    document.body.appendChild(el);
    AucModal.el = el;
  }
  const nextBid = bid + lot.step;
  const finished = AucModal.round > 3 || leader === "won" || leader === "pass";
  const canBid = !finished && state.cash >= nextBid;
  AucModal.el.innerHTML = `
    <div class="lvl-card auc-card" role="dialog" aria-label="Аукцион микролота">
      <div class="lvl-kicker">Аукцион зерна · раунд ${Math.min(3, round)}/3</div>
      <h2>${lot.icon} ${esc(lot.name)}</h2>
      <p class="muted">Ноты: ${esc(lot.origin)}. На ${daysWord(lot.days)}: <b>+${lot.q} к качеству</b>, <b>+${lot.checkPct}% к чеку</b> и <b>+${lot.prestige} престижа</b>.</p>
      <div class="hud two" style="width:100%">
        <div><small>Текущая ставка</small><b class="gold">${money(bid)}</b></div>
        <div><small>Лидер</small><b>${leader === "won" ? "🏆 Ты!" : leader === "pass" ? "Соперник" : esc(leader)}</b></div>
      </div>
      <div class="auc-log">${log.slice(-4).map((x) => `<p class="muted">${x}</p>`).join("")}</div>
      <div class="lvl-btns">
        ${!finished ? `<button class="btn primary" id="aucBid" ${canBid ? "" : "disabled"}>🔨 Перебить · ${money(nextBid)}</button>
          <button class="btn small ghost" id="aucPass">Пас (выйти)</button>`
        : `<button class="btn primary" id="aucClose">Готово</button>`}
      </div>
    </div>`;
  const bBtn = AucModal.el.querySelector("#aucBid");
  if (bBtn) bBtn.onclick = () => {
    const nb = AucModal.bid + lot.step;
    if (state.cash < nb) return;
    Sound.click();
    AucModal.bid = nb;
    AucModal.log.push(`☕ Ты ставишь ${money(nb)}!`);
    // проверяем, перебьют ли соперники
    const aiNext = nb + lot.step;
    if (AucModal.round < 3 && aiNext <= AucModal.aiCap) {
      const rival = AucModal.round === 1 ? "Самал Ростерс" : "Золотой Квадрат";
      AucModal.bid = aiNext;
      AucModal.leader = rival;
      AucModal.round += 1;
      AucModal.log.push(`⚔️ «${rival}» перебивает: ${money(aiNext)}!`);
      renderAuctionModal();
    } else {
      // победа!
      state.cash -= nb;
      state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + nb };
      state.microlot = { id: lot.id, icon: lot.icon, name: lot.name, q: lot.q, checkPct: lot.checkPct, untilDay: (state.dayNum || 0) + lot.days };
      state.lotPrestige = (state.lotPrestige || 0) + lot.prestige;
      state.auctionDoneSlot = lot.slot;
      if (typeof addXp === "function") addXp(35, { nosave: true });
      AucModal.leader = "won";
      AucModal.log.push(`🏆 Продано! Микролот «${lot.name}» твой на ${daysWord(lot.days)}!`);
      Sound.good(); notify("success");
      save();
      renderAuctionModal();
    }
  };
  const pBtn = AucModal.el.querySelector("#aucPass");
  if (pBtn) pBtn.onclick = () => {
    Sound.click();
    state.auctionDoneSlot = lot.slot;
    AucModal.leader = "pass";
    AucModal.log.push(`Уступил лот сопернику — сэкономил бюджет.`);
    save();
    renderAuctionModal();
  };
  const cBtn = AucModal.el.querySelector("#aucClose");
  if (cBtn) cBtn.onclick = () => {
    if (AucModal.el) { AucModal.el.remove(); AucModal.el = null; }
    AucModal.open = false;
    render();
  };
}

function auctionHubStrip() {
  const m = activeMicrolot();
  if (m) {
    const left = Math.max(1, m.untilDay - (state.dayNum || 0) + 1);
    return `<div class="panel auc-strip active"><div class="kv"><span>${m.icon} <b>Микролот: ${esc(m.name)}</b></span><b class="pos">+${m.q} кач. · +${m.checkPct}% чек</b></div><small class="muted">Ещё ${daysWord(left)} в хоппере</small></div>`;
  }
  const lot = auctionSlotLot();
  if (!lot) return "";
  return `<button class="panel auc-strip ready" data-action="open-auction"><div class="kv"><b>🔨 Аукцион: ${lot.icon} ${esc(lot.name)}</b><span class="gold">от ${moneyShort(lot.start)} →</span></div><small class="muted">Перебей соперников за редкое зерно (+${lot.q} качество, +${lot.checkPct}% чек на ${daysWord(lot.days)})</small></button>`;
}

// ---------- 5. Книга открытых рецептов (VIP + Комбо) ----------
function recipeBookCount() {
  return (state.craftBook?.length || 0) + (state.comboBook?.length || 0);
}
const recipeTipBonusPct = () => Math.min(20, recipeBookCount());

function recipeBookPanel() {
  const crN = state.craftBook?.length || 0;
  const cmN = state.comboBook?.length || 0;
  const total = crN + cmN;
  const maxCr = typeof CRAFT_ORDERS !== "undefined" ? CRAFT_ORDERS.length : 12;
  return `
    <div class="panel">
      <div class="kv"><h3>📖 Книга хит-рецептов</h3><b class="pos">+${recipeTipBonusPct()}% чаевых</b></div>
      <p class="muted">Идеальные VIP-заказы: <b>${crN}/${maxCr}</b> · Угаданные комбо дня: <b>${cmN}</b>. Каждый новый рецепт навсегда добавляет +1% к чаевым (до +20%).</p>
    </div>`;
}

// ---------- 6. Городской чемпионат бариста (Этап 32) ----------
function cupAvailable(dayNum = state.dayNum) {
  if (typeof BARISTA_CUP === "undefined" || (dayNum || 0) < BARISTA_CUP.minDay) return false;
  const season = Math.floor(dayNum / BARISTA_CUP.period);
  return state.cupDoneSeason !== season;
}

const CupModal = { open: false, el: null, step: 0, who: -1, score: 0, log: [] };

function openBaristaCup() {
  if (!cupAvailable() || CupModal.open || state.cash < BARISTA_CUP.fee) return;
  CupModal.open = true;
  CupModal.step = 0; // 0 = выбор участника, 1..3 = раунды, 4 = итоги
  CupModal.who = (state.team || []).length ? 0 : -1;
  CupModal.score = 0;
  CupModal.log = [];
  renderCupModal();
}

function renderCupModal() {
  if (!CupModal.el) {
    const el = document.createElement("div");
    el.className = "lvl-overlay cup-overlay";
    document.body.appendChild(el);
    CupModal.el = el;
  }
  const team = state.team || [];
  const whoName = CupModal.who >= 0 && team[CupModal.who] ? team[CupModal.who].name : "Владелец (ты)";
  let body = "";
  if (CupModal.step === 0) {
    body = `
      <div class="lvl-kicker">Чемпионат · ${esc(curCity().name)}</div>
      <h2>🏆 Кубок бариста</h2>
      <p class="muted">Взнос ${money(BARISTA_CUP.fee)}. 3 раунда перед жюри! 1-е место даёт <b>+${money(BARISTA_CUP.first.prize)}</b>, <b>+${BARISTA_CUP.first.prestige} престижа</b> и вечный титул 🥇 Чемпион (+4 качества).</p>
      <div class="cup-picks">
        <button class="chip ${CupModal.who === -1 ? "active" : ""}" data-cup-who="-1">☕ Владелец (ты)</button>
        ${team.map((m, i) => `<button class="chip ${CupModal.who === i ? "active" : ""}" data-cup-who="${i}">${esc(m.name)} (${m.mood}%)${m.champ ? " 🥇" : ""}</button>`).join("")}
      </div>
      <div class="lvl-btns">
        <button class="btn primary" id="cupStart">🏆 Участвовать · ${money(BARISTA_CUP.fee)}</button>
        <button class="btn small ghost" id="cupClose">Позже</button>
      </div>`;
  } else if (CupModal.step >= 1 && CupModal.step <= 3) {
    const r = BARISTA_CUP.rounds[CupModal.step - 1];
    body = `
      <div class="lvl-kicker">${esc(r.name)} · ${esc(whoName)}</div>
      <h2>Баллы: ${CupModal.score}</h2>
      <div class="auc-log">${CupModal.log.slice(-3).map((x) => `<p class="muted">${x}</p>`).join("") || "<p class='muted'>Жюри готово пробовать!</p>"}</div>
      <div class="lvl-btns">
        ${r.opts.map((o, i) => `<button class="btn ${i === 0 ? "primary" : "ghost"}" data-cup-opt="${i}">${o.label}</button>`).join("")}
      </div>`;
  } else {
    const sc = CupModal.score;
    const place = sc >= 104 ? 1 : sc >= 90 ? 2 : 4;
    body = `
      <div class="lvl-kicker">Итоги Кубка бариста</div>
      <h2>${place === 1 ? "🥇 1-Е МЕСТО!" : place === 2 ? "🥈 ПРИЗЁР!" : "👏 Отличный опыт"}</h2>
      <p><b>${esc(whoName)}</b> набрал <b>${sc} баллов</b> от жюри.</p>
      <div class="auc-log">${CupModal.log.map((x) => `<p class="muted">${x}</p>`).join("")}</div>
      <div class="lvl-btns"><button class="btn primary" id="cupClose">Забрать награду</button></div>`;
  }
  CupModal.el.innerHTML = `<div class="lvl-card cup-card" role="dialog" aria-label="Кубок бариста">${body}</div>`;

  CupModal.el.querySelectorAll("[data-cup-who]").forEach((b) => {
    b.onclick = () => { Sound.click(); CupModal.who = +b.dataset.cupWho; renderCupModal(); };
  });
  const sBtn = CupModal.el.querySelector("#cupStart");
  if (sBtn) sBtn.onclick = () => {
    if (state.cash < BARISTA_CUP.fee) return;
    Sound.click();
    state.cash -= BARISTA_CUP.fee;
    state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + BARISTA_CUP.fee };
    const s = shopStats();
    const m = CupModal.who >= 0 ? (state.team || [])[CupModal.who] : null;
    const baseBonus = Math.round((s.quality - 55) * 0.35 + (m ? (m.mood - 50) * 0.15 : 6));
    CupModal.score = Math.max(0, baseBonus);
    CupModal.log = [`☕ Старт с форой мастерства: +${CupModal.score} б.`];
    CupModal.step = 1;
    save();
    renderCupModal();
  };
  CupModal.el.querySelectorAll("[data-cup-opt]").forEach((b) => {
    b.onclick = () => {
      Sound.click();
      const r = BARISTA_CUP.rounds[CupModal.step - 1];
      const o = r.opts[+b.dataset.cupOpt];
      const pts = Math.round(o.base + rand(-o.spread * 0.45, o.spread));
      CupModal.score += pts;
      CupModal.log.push(`${o.label}: жюри поставило +${pts} б.`);
      CupModal.step += 1;
      if (CupModal.step === 4) finishBaristaCup();
      renderCupModal();
    };
  });
  const cBtn = CupModal.el.querySelector("#cupClose");
  if (cBtn) cBtn.onclick = () => {
    if (CupModal.el) { CupModal.el.remove(); CupModal.el = null; }
    CupModal.open = false;
    render();
  };
}

function finishBaristaCup() {
  const season = Math.floor((state.dayNum || 0) / BARISTA_CUP.period);
  state.cupDoneSeason = season;
  const sc = CupModal.score;
  if (sc >= 104) {
    const f = BARISTA_CUP.first;
    state.cash += f.prize;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + f.prize };
    state.cupPrestige = (state.cupPrestige || 0) + f.prestige;
    state.cupsWon = (state.cupsWon || 0) + 1;
    if (CupModal.who >= 0 && state.team?.[CupModal.who]) {
      state.team = state.team.map((m, i) => (i === CupModal.who ? { ...m, champ: true, mood: clamp(m.mood + 20, 0, 100) } : m));
    } else {
      state.ownerChamp = true;
    }
    if (typeof addBeans === "function") addBeans(f.beans);
    if (typeof addXp === "function") addXp(f.xp, { nosave: true });
    CupModal.log.push(`🏆 Приз: +${money(f.prize)}, +${f.prestige} престижа, +${f.beans} ✨ и титул 🥇 Чемпион!`);
    Sound.good(); notify("success");
  } else if (sc >= 90) {
    const p = BARISTA_CUP.podium;
    state.cash += p.prize;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + p.prize };
    state.cupPrestige = (state.cupPrestige || 0) + p.prestige;
    if (CupModal.who >= 0 && state.team?.[CupModal.who]) {
      state.team = state.team.map((m, i) => (i === CupModal.who ? { ...m, mood: clamp(m.mood + 15, 0, 100) } : m));
    }
    if (typeof addBeans === "function") addBeans(p.beans);
    if (typeof addXp === "function") addXp(p.xp, { nosave: true });
    CupModal.log.push(`🥈 Приз: +${money(p.prize)}, +${p.prestige} престижа и +${p.beans} ✨!`);
    Sound.good();
  } else {
    if (typeof addXp === "function") addXp(25, { nosave: true });
    CupModal.log.push(`+25 XP за участие. В следующий раз заберём кубок!`);
  }
  save();
}

function cupHubStrip() {
  if (!cupAvailable()) return "";
  const cant = state.cash < BARISTA_CUP.fee;
  return `<button class="panel cup-strip" data-action="open-cup" ${cant ? "disabled" : ""}><div class="kv"><b>🏆 Кубок бариста открыт!</b><span class="gold">${moneyShort(BARISTA_CUP.fee)} →</span></div><small class="muted">3 раунда перед жюри: приз до ${moneyShort(BARISTA_CUP.first.prize)} и титул 🥇 Чемпион (+4 качества навсегда)</small></button>`;
}

// ---------- 7. Живой «Пульс зала» во время рабочего дня ----------
function cafePulseLine(d) {
  if (!d || d.peak) return "";
  if (state.dayShown >= d.hours.length) return `<div class="cafe-pulse">🌙 <span>Кофейня закрыта, гости расходятся</span></div>`;
  const hr = Math.max(0, (state.dayShown || 1) - 1);
  const h = d.hours?.[hr];
  if (!h) return "";
  const lines = [];
  if (h.lost >= 4) lines.push("«Ого, очередь до двери — но запах кофе держит!»", "«Ребята, вторая кофемашина бы не помешала!»");
  if (activeMicrolot()) lines.push(`«Ммм, ${activeMicrolot().name} сегодня просто космос!»`, "«Что за зерно в хоппере? Вкус как в лучшей кофейне!»");
  if (dialInToday()?.tier === "perfect") lines.push("«Идеальный эспрессо — крема как бархат!»");
  if (comboToday()) lines.push("«Взял комбо дня — идеальное сочетание!»");
  if (d.weather?.id === "rain" || d.weather?.id === "snow") lines.push("«На улице непогода, а у вас так тепло и уютно…»");
  lines.push("«Отличная музыка в зале!»", "«Пенка просто шёлковая, вернусь завтра!»", "«Уютное место, фоткаю капучино в сторис!»", "«Бариста сегодня в ударе!»");
  const idx = strHash(`${state.dayNum}|${hr}|pulse`) % lines.length;
  return `<div class="cafe-pulse">💬 <span>${lines[idx]}</span></div>`;
}

// ---------- 8. Компактная панель активностей дня и отдача в итогах (Этап 33) ----------
function hubActionDock() {
  if ((state.dayNum || 0) < 1) return "";
  const tiles = [];
  const d = dialInToday();
  if (d) {
    tiles.push(`<div class="act-tile ${d.tier === "miss" ? "bad" : "done"}"><span>🎛️ Помол</span><b>${d.q > 0 ? "+" : ""}${d.q} кач.</b></div>`);
  } else {
    tiles.push(`<button class="act-tile ready" data-action="open-dial"><span>🎛️ Помол 9 бар</span><b class="gold">сыграть →</b></button>`);
  }
  const ml = activeMicrolot();
  const lot = auctionSlotLot();
  if (ml) {
    tiles.push(`<div class="act-tile done"><span>${ml.icon} Микролот</span><b>+${ml.q} кач. · +${ml.checkPct}%</b></div>`);
  } else if (lot) {
    tiles.push(`<button class="act-tile ready" data-action="open-auction"><span>🔨 Аукцион</span><b class="gold">${esc(lot.name.split(" ")[0])} →</b></button>`);
  }
  if (cupAvailable()) {
    const cant = state.cash < BARISTA_CUP.fee;
    tiles.push(`<button class="act-tile ready" data-action="open-cup" ${cant ? "disabled" : ""}><span>🏆 Кубок бариста</span><b class="gold">${moneyShort(BARISTA_CUP.fee)} →</b></button>`);
  }
  if (state.duel) {
    const du = state.duel;
    tiles.push(`<button class="act-tile hot" data-action="open-ladder"><span>⚔️ Дуэль ${du.day + 1}/${du.days}</span><b>${du.myScore} : ${du.rvScore}</b></button>`);
  } else if (duelAvailable()) {
    tiles.push(`<button class="act-tile" data-action="open-ladder"><span>⚔️ Бросить вызов</span><b class="muted">Топ-10 →</b></button>`);
  }
  if (!tiles.length) return "";
  return `<div class="act-dock" aria-label="Активности дня">${tiles.join("")}</div>`;
}

function dayTacticsSummary(day) {
  const rows = [];
  const d = state.dialIn && state.dialIn.day === day.dayNum ? state.dialIn : null;
  if (d) rows.push(`<div class="kv"><span>🎛️ Помол 9 бар (${d.label})</span><b class="${d.q >= 0 ? "pos" : "neg"}">${d.q > 0 ? "+" : ""}${d.q} кач.</b></div>`);
  const cm = comboToday();
  if (cm) {
    const ev = comboEval(cm.drink, cm.food, day.dayNum, day.weather);
    const badge = ev.score === 2 ? "🔥 ИДЕАЛЬНО (+10% еды, +2% гостей)" : ev.score === 1 ? "👍 Хорошо (+4% еды)" : "Мимо (−4% еды, −1% гостей)";
    rows.push(`<div class="kv"><span>✨ Комбо дня</span><b class="${ev.score === 2 ? "pos" : "muted"}">${badge}</b></div>`);
  }
  const ml = activeMicrolot(day.dayNum);
  if (ml) rows.push(`<div class="kv"><span>${ml.icon} Микролот «${esc(ml.name)}»</span><b class="pos">+${ml.q} кач. · +${ml.checkPct}% чек</b></div>`);
  return rows.join("");
}
