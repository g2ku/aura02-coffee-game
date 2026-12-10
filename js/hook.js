// ============================================================
//  Aura02 Coffee — этап 29: Вовлечение «ещё один денёк!»
//  • Топ-10 кофеен города (CITY_LADDER) с обгонами и наградами
//  • Огненная серия успешных дней (streak)
//  • Интерактивный конструктор авторских VIP-заказов прямо во время дня (CRAFT_ORDERS)
//  • Тизер «Что ждёт завтра» в итогах дня
//  Грузится после waves.js (index.html, tools/bot-lib.js).
// ============================================================

// ---------- Огненная серия (Streak) ----------
const streakCount = () => state.streak || 0;
const streakTipBonusPct = () => Math.min(36, streakCount() * 4);

function streakTickDay(day) {
  const ok = (day.profit || 0) > 0 && (day.rating || 0) >= 4.1;
  const prev = state.streak || 0;
  if (ok) {
    const next = prev + 1;
    state.streak = next;
    state.bestStreak = Math.max(state.bestStreak || 0, next);
    if (next === 3 || next === 5 || next === 10 || (next > 10 && next % 5 === 0)) {
      return `🔥 Огненная серия ${next} дн. подряд! Чаевые +${streakTipBonusPct()}%.`;
    }
    return "";
  }
  state.streak = 0;
  return prev >= 3 ? `💨 Огненная серия (${prev} дн.) прервалась — завтра начнём новую!` : "";
}

// ---------- Топ-10 кофеен города (CITY_LADDER) ----------
function cityScore() {
  const cups = (state.history || []).reduce((a, h) => a + (h.served || 0), 0);
  const avgR = (state.ratings || []).length
    ? state.ratings.slice(-14).reduce((a, x) => a + x, 0) / Math.min(14, state.ratings.length)
    : 3.5;
  const pts = typeof pointCount === "function" ? pointCount() - 1 : 0;
  const frs = typeof regFriends === "function" ? regFriends().length : 0;
  const craft = state.craftPerfect || 0;
  const contr = state.contractsDone || 0;
  const duelP = state.duelPrestige || 0;
  const lotP = state.lotPrestige || 0;
  const cupP = state.cupPrestige || 0;
  return Math.round(cups * 0.14 + Math.max(0, avgR - 3.2) * 140 + pts * 750 + frs * 85 + craft * 65 + contr * 120 + duelP + lotP + cupP);
}

function cityRankInfo() {
  const sc = cityScore();
  if (typeof CITY_LADDER === "undefined" || !CITY_LADDER.length) return { score: sc, rank: 11, next: null, pct: 100 };
  let rank = 11;
  let next = CITY_LADDER[0];
  let prevScore = 0;
  for (const r of CITY_LADDER) {
    if (sc >= r.score) {
      rank = r.rank;
      prevScore = r.score;
      next = null;
    } else {
      next = r;
      break;
    }
  }
  const pct = next ? clamp(Math.round(((sc - prevScore) / Math.max(1, next.score - prevScore)) * 100), 0, 99) : 100;
  return { score: sc, rank, next, pct };
}

function checkLadderProgress() {
  if (typeof CITY_LADDER === "undefined") return [];
  const sc = cityScore();
  let best = state.ladderRank || 11;
  const msgs = [];
  for (const r of CITY_LADDER) {
    if (sc >= r.score && r.rank < best) {
      best = r.rank;
      state.cash += r.reward;
      state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + r.reward };
      if (r.beans && typeof addBeans === "function") addBeans(r.beans);
      if (r.xp && typeof addXp === "function") addXp(r.xp, { nosave: true });
      msgs.push(`🏆 Ты обогнал «${r.name}»! Теперь #${r.rank} в городе (+${money(r.reward)}${r.beans ? `, +${r.beans}✨` : ""}).`);
    }
  }
  state.ladderRank = best;
  return msgs;
}

function ladderHubStrip() {
  if (typeof CITY_LADDER === "undefined" || (state.dayNum || 0) < 1) return "";
  const info = cityRankInfo();
  const st = streakCount();
  const stHtml = st >= 2 ? `<span class="streak-pill">🔥 ${st} дн.</span>` : "";
  if (!info.next) {
    return `<button class="panel ladder-strip top1" data-action="open-ladder"><div class="kv"><b>👑 #1 в городе · ${esc(curCity().name)}</b>${stHtml}</div><small class="muted">Престиж ${fmt(info.score)} · ты на вершине кофейного Олимпа!</small></button>`;
  }
  return `
    <button class="panel ladder-strip" data-action="open-ladder">
      <div class="kv"><b class="wrap">🏆 ${info.rank <= 10 ? `#${info.rank} в городе` : "Путь в Топ-10"} → ${info.next.icon} #${info.next.rank} ${esc(info.next.name)}</b>${stHtml || `<span class="gold">${info.pct}%</span>`}</div>
      <span class="meter"><i style="width:${info.pct}%"></i></span>
      <div class="kv"><small class="muted">Ещё ${fmt(Math.max(1, info.next.score - info.score))} престижа</small><small class="pos">Награда +${moneyShort(info.next.reward)}</small></div>
    </button>`;
}

// ---------- Авторский VIP-заказ за стойкой (CRAFT_ORDERS) ----------
function rollCraftOrder(dayNum) {
  if (typeof CRAFT_ORDERS === "undefined" || !CRAFT_ORDERS.length || dayNum < 2) return null;
  if (Math.random() > 0.6) return null;
  const seen = new Set(state.craftSeen || []);
  const pool = CRAFT_ORDERS.filter((o) => !seen.has(o.id));
  const list = pool.length ? pool : CRAFT_ORDERS;
  const pick = list[Math.floor(Math.random() * list.length)];
  const hour = randInt(3, 8);
  return { id: pick.id, hour, pick: {}, started: false, left: craftTime(), done: false, result: null };
}

function craftOrderById(id) {
  return typeof CRAFT_ORDERS !== "undefined" ? CRAFT_ORDERS.find((o) => o.id === id) || null : null;
}

function craftPart(group, id) {
  return CRAFT_PARTS?.[group]?.find((p) => p.id === id) || null;
}

const craftTime = () => CRAFT_CFG.time[state.difficulty] || CRAFT_CFG.time.normal;
// total нет у заказов из старых сохранений — там было три шага
const craftIsPerfect = (r) => !!r && !r.late && r.hits === (r.total || 3);
const craftRunning = (d = state.day) => state.screen === "day" && craftWaiting(d) && !!d.craft.started && !d.craft.result;

function craftCardHtml(day) {
  const cr = day?.craft;
  if (!cr || cr.done) return "";
  const ord = craftOrderById(cr.id);
  if (!ord) return "";
  if (cr.result) {
    const r = cr.result, win = craftIsPerfect(r), n = r.total || 3;
    const points = (v) => numRu(Math.abs(v));
    return `
      <div class="panel craft-card ${win ? "perfect" : r.late ? "late" : ""}">
        <div class="kv"><b>${ord.icon} ${esc(ord.guest)}</b><span class="${win ? "pos" : r.late ? "neg" : "gold"}">${r.late ? "⏰ Не успел" : win ? `🌟 ШЕДЕВР ${n}/${n}` : `${r.hits === n - 1 ? "👍 Почти" : "😅 Мимо"} ${r.hits}/${n}`}</span></div>
        <p class="craft-say">«${esc(r.late ? "Всё, я опаздываю. Не ждать же вечно!" : win ? ord.win : ord.fail)}»</p>
        ${r.late ? `<p class="neg"><b>Гость ушёл без заказа</b> · ⭐ −${points(CRAFT_CFG.rating.late)} к рейтингу дня</p>`
          : r.tip ? `<p class="pos"><b>+${money(r.tip)} чаевых</b>${r.fast ? " · ⚡ за скорость" : ""} · +${r.xp} XP${win ? ` · ⭐ +${points(CRAFT_CFG.rating.perfect)} к рейтингу дня` : ""}</p>`
          : `<p class="muted">Без чаевых · +${r.xp} XP за попытку</p>`}
        <button class="btn primary" data-action="craft-done">Продолжить день →</button>
      </div>`;
  }
  const full = craftTime();
  if (!cr.started) return `
    <div class="panel craft-card">
      <div class="kv"><b>${ord.icon} VIP-заказ: ${esc(ord.guest)}</b><span class="gold">⏱ ${full} с</span></div>
      <p class="muted">Гость торопится и назовёт заказ один раз: ${CRAFT_GROUPS.length} шагов на время. Успеешь без ошибок — чаевые и рейтинг. Не успеешь — уйдёт недовольным.</p>
      <div class="row wrap">
        <button class="btn primary" data-action="craft-start">Принять заказ</button>
        <button class="btn small ghost" data-action="craft-skip">Отказаться</button>
      </div>
    </div>`;
  const p = cr.pick || {}, part = (g) => craftPart(g, p[g]);
  const left = clamp(cr.left ?? full, 0, full);
  return `
    <div class="panel craft-card running">
      <div class="kv"><b>${ord.icon} ${esc(ord.guest)}</b><b class="craft-sec" id="craftSec">${Math.ceil(left)} с</b></div>
      <span class="meter craft-time"><i id="craftBar" style="width:${left / full * 100}%"></i></span>
      <p class="craft-say">«${esc(ord.say)}»</p>
      <div class="craft-cup-wrap">
        <div class="craft-cup" aria-hidden="true">
          ${["fin", "top", "milk", "base"].map((g) => `<div class="cc-layer" style="background:${part(g)?.color || "transparent"}">${part(g)?.icon || ""}</div>`).join("")}
        </div>
        <div class="craft-steps">
          ${CRAFT_GROUPS.map(([g, name]) => `<div class="cr-row" role="group" aria-label="${name}"><small class="muted">${name}</small><div class="cr-btns n${CRAFT_PARTS[g].length}">${CRAFT_PARTS[g].map((x) => `<button class="cr-btn ${p[g] === x.id ? "on" : ""}" data-action="craft-pick" data-g="${g}" data-id="${x.id}" aria-pressed="${p[g] === x.id}"><i>${x.icon}</i>${x.name}</button>`).join("")}</div></div>`).join("")}
        </div>
      </div>
    </div>`;
}
// Кнопка подачи — в нижней панели: на таймере её не надо искать прокруткой
function craftServeBtn(day) {
  const p = day.craft.pick || {}, left = CRAFT_GROUPS.filter(([g]) => !craftPart(g, p[g])).length;
  return `<button class="btn primary" data-action="craft-serve" ${left ? "disabled" : ""}>${left ? `Осталось выбрать: ${left}` : "☕ Подать заказ"}</button>`;
}

// Таймер заказа: остаток живёт в сохранении, поэтому перезапуск игры время не возвращает
let craftTimer = 0, craftLast = 0;
function craftTimerSync() {
  if (!craftRunning()) { clearInterval(craftTimer); craftTimer = 0; return; }
  if (craftTimer) return;
  craftLast = performance.now();
  craftTimer = setInterval(craftTick, 100);
}
function craftTick() {
  if (!craftRunning()) return craftTimerSync();
  const now = performance.now(), dt = Math.min(500, now - craftLast) / 1000;
  craftLast = now;
  if (LevelFx.open || RegFx.open) return; // поверх открыто окно — гость подождёт
  const cr = state.day.craft, full = craftTime(), was = Math.ceil(cr.left ?? full);
  cr.left = Math.max(0, (cr.left ?? full) - dt);
  if (cr.left <= 0) {
    if (submitCraftOrder(true)) { Sound.bad(); notify("error"); save(); render(); }
    return;
  }
  const barEl = document.getElementById("craftBar"), secEl = document.getElementById("craftSec"), sec = Math.ceil(cr.left);
  if (barEl) barEl.style.width = `${cr.left / full * 100}%`;
  if (secEl && sec !== was) secEl.textContent = `${sec} с`;
  document.querySelector(".craft-card.running")?.classList.toggle("hurry", cr.left <= 5);
  if (sec !== was) { if (sec <= 5) { Sound.click(); haptic(); } save(); }
}

// late — время вышло, гость ушёл
function submitCraftOrder(late = false) {
  const d = state.day;
  const cr = d?.craft;
  if (!cr || cr.done || cr.result || !cr.started) return false;
  const ord = craftOrderById(cr.id), C = CRAFT_CFG;
  const p = cr.pick || {}, total = CRAFT_GROUPS.length;
  if (!ord || (!late && !CRAFT_GROUPS.every(([g]) => craftPart(g, p[g])))) return false;
  const hits = CRAFT_GROUPS.filter(([g]) => p[g] === ord.want[g]).length;
  const win = !late && hits === total, near = !late && hits === total - 1;
  const fast = win && (cr.left ?? 0) >= craftTime() * C.fastLeft;
  const tipMult = (1 + (streakTipBonusPct() + (typeof recipeTipBonusPct === "function" ? recipeTipBonusPct() : 0)) / 100) * (fast ? C.fastMul : 1);
  const tip = Math.round((win ? C.tip.perfect : near ? C.tip.near : 0) * tipMult / 100) * 100;
  const xp = late ? 0 : win ? C.xp.perfect : near ? C.xp.near : C.xp.miss;
  if (tip > 0) {
    state.cash += tip;
    state.ledger = { ...state.ledger, tips: (state.ledger.tips || 0) + tip };
    d.tips = (d.tips || 0) + tip;
    d.profit = (d.profit || 0) + tip;
    d.cashAfter = (d.cashAfter || state.cash) + tip;
  }
  if (win || late) d.rating = clamp(Math.round(((d.rating || 4) + (win ? C.rating.perfect : C.rating.late)) * 10) / 10, 1, 5);
  if (win) {
    state.craftPerfect = (state.craftPerfect || 0) + 1;
    if (!Array.isArray(state.craftBook)) state.craftBook = [];
    if (!state.craftBook.includes(ord.id)) state.craftBook = [...state.craftBook, ord.id];
  }
  state.craftSeen = [...(state.craftSeen || []), ord.id].slice(-6);
  cr.result = { hits, total, tip, xp, fast, late };
  d.hours[Math.min(d.hours.length - 1, cr.hour)].events.push(
    late ? `⏰ VIP-гость «${ord.guest}» не дождался заказа и ушёл.`
      : win ? `🌟 VIP-заказ «${ord.guest}» подан идеально! +${money(tip)} чаевых.` : `☕ VIP-заказ «${ord.guest}»: ${hits}/${total}${tip ? ` (+${money(tip)})` : ""}.`
  );
  if (xp && typeof addXp === "function") addXp(xp, { float: true, nosave: true });
  return true;
}

// ---------- Крючок «Что ждёт завтра» в итогах дня ----------
function dayHookPanel(day) {
  const info = cityRankInfo();
  const st = streakCount();
  const nextW = typeof weatherFor === "function" ? weatherFor((state.dayNum || 0) + 1) : null;
  const nextWave = typeof curWave === "function" ? curWave((state.dayNum || 0) + 1) : null;
  const teasers = [];
  if (nextW) teasers.push(`${nextW.icon} Завтра: ${nextW.name.toLowerCase()}`);
  if (nextWave && nextWave.daysLeft === WAVE_DAYS) teasers.push(`⚡ Завтра новая волна: «${nextWave.name}»`);
  if (state.contract) {
    const c = typeof contractById === "function" ? contractById(state.contract.id) : null;
    if (c) teasers.push(`📋 Контракт «${c.name}»: осталось ${daysWord(Math.max(1, state.contract.untilDay - state.dayNum))}`);
  }
  return `
    <div class="panel hook-summary">
      <div class="kv"><b>${st >= 2 ? `🔥 Серия ${st} дн. (+${streakTipBonusPct()}% чаевых)` : "🏆 Путь в Топ-10 города"}</b><span class="gold">${info.rank <= 10 ? `#${info.rank}` : "старт"}</span></div>
      ${info.next ? `<div class="kv"><small class="muted">До ${info.next.icon} #${info.next.rank} «${esc(info.next.name)}»</small><b>${info.pct}%</b></div>
        <span class="meter"><i style="width:${info.pct}%"></i></span>` : `<p class="pos">👑 Ты №1 в городе! Держи марку!</p>`}
      ${teasers.length ? `<p class="muted hook-teaser">${teasers.join(" · ")}</p>` : ""}
    </div>`;
}

// ---------- Экран «Топ-10 кофеен города» ----------
const hookScreens = {
  ladder() {
    const info = cityRankInfo();
    const myName = state.name || "Aura02 Coffee";
    return `
      <section class="screen">
        <p class="step">Рейтинг · ${esc(curCity().name)}</p>
        <h2>🏆 Топ-10 кофеен города</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="hud two">
          <div><small>Твоё место</small><b class="gold">${info.rank <= 10 ? "#" + info.rank : "вне Топ-10"}</b></div>
          <div><small>Твой престиж</small><b>${fmt(info.score)}</b></div>
        </div>
        <div class="panel">
          <p class="muted">Престиж растёт за чашки, рейтинг, филиалы, закрытые контракты, друзей-гостей, дуэли и идеальные VIP-заказы за стойкой.</p>
          ${info.next ? `<p class="note">Следующая цель: <b>${info.next.icon} #${info.next.rank} ${esc(info.next.name)}</b> — ещё ${fmt(Math.max(1, info.next.score - info.score))} очков (награда +${money(info.next.reward)}).</p>` : `<p class="note">👑 Ты обогнал всех в этом городе!</p>`}
        </div>
        ${Soc.online ? `<button class="btn small primary" data-action="open-friends">🌍 Рейтинг живых игроков</button>` : ""}
        ${typeof duelHubCard === "function" ? duelHubCard() : ""}
        ${typeof cupHubStrip === "function" ? cupHubStrip() : ""}
        ${typeof recipeBookPanel === "function" ? recipeBookPanel() : ""}
        <div class="ladder-list">
          ${[...CITY_LADDER].reverse().map((r) => {
            const beat = info.score >= r.score;
            const isNext = info.next && info.next.rank === r.rank;
            return `
              <div class="panel lad-row ${beat ? "beat" : ""} ${isNext ? "next" : ""}">
                <div class="kv">
                  <span><b>#${r.rank} ${r.icon} ${esc(r.name)}</b>${beat ? ' <span class="pos">✓ обогнал</span>' : isNext ? ' <span class="gold">← цель</span>' : ""}</span>
                  <span class="muted">${fmt(r.score)}</span>
                </div>
                <p class="muted">«${esc(r.quote)}»</p>
                <small class="${beat ? "muted" : "pos"}">${beat ? `Награда получена (${moneyShort(r.reward)})` : `Награда за обгон: +${money(r.reward)} · +${r.beans} ✨`}</small>
              </div>`;
          }).join("")}
          <div class="panel lad-row mine">
            <div class="kv"><b>☕ ${esc(myName)} (ты)</b><b class="gold">${fmt(info.score)}</b></div>
            <small class="muted">Идеальных VIP-заказов: ${state.craftPerfect || 0} · Контрактов: ${state.contractsDone || 0} · Лучшая серия: ${state.bestStreak || 0} дн.</small>
          </div>
        </div>
      </section>
      ${bar(backBtn())}`;
  },
};

const hookActions = {
  "open-ladder": () => { Sound.click(); window.scrollTo(0, 0); go({ screen: "ladder", toast: "" }); },
  "craft-start": () => {
    const cr = state.day?.craft;
    if (!cr || cr.done || cr.result || cr.started) return;
    haptic(); Sound.alert();
    Object.assign(cr, { started: true, left: craftTime(), pick: {} });
    save(); render();
    document.querySelector(".craft-card")?.scrollIntoView({ block: "start" });
  },
  "craft-pick": (el) => {
    const cr = state.day?.craft;
    if (!cr || cr.done || cr.result || !cr.started) return;
    Sound.click(); haptic();
    cr.pick = { ...(cr.pick || {}), [el.dataset.g]: el.dataset.id };
    render();
  },
  "craft-serve": () => {
    if (!submitCraftOrder()) return;
    if (craftIsPerfect(state.day.craft.result)) { Sound.good(); notify("success"); } else Sound.click();
    save(); render();
  },
  "craft-skip": () => {
    if (!state.day?.craft || state.day.craft.started) return;
    Sound.click();
    state.day.craft.done = true;
    save(); render();
  },
  "craft-done": () => {
    if (!state.day?.craft) return;
    Sound.click();
    state.day.craft.done = true;
    save(); render();
  },
};
