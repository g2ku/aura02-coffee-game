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
  if (dOk && fOk) return { score: 2, pastryPct: 18, trafficPct: 6, label: rule.label };
  if (dOk || fOk) return { score: 1, pastryPct: 9, trafficPct: 2, label: rule.label };
  return { score: 0, pastryPct: 4, trafficPct: 0, label: rule.label };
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
      <p class="muted">Подбери пару под ${w ? `${w.icon} ${w.name.toLowerCase()}` : "погоду"} и ${typeof isWeekend === "function" && isWeekend(nextD) ? "выходной" : "будний день"} — удачное комбо даёт до +18% продаж еды и +6% гостей!</p>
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
  const myPts = Math.round((day.totals?.served || 0) + (day.rating || 3.5) * 28 + (day.craft?.result?.hits === 3 ? 45 : 0) + (day.bestPeakCombo || 0) * 4);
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
};
