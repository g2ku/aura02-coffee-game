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
  return { id: pick.id, hour, pick: { base: "", milk: "", top: "" }, done: false, result: null };
}

function craftOrderById(id) {
  return typeof CRAFT_ORDERS !== "undefined" ? CRAFT_ORDERS.find((o) => o.id === id) || null : null;
}

function craftPart(group, id) {
  return CRAFT_PARTS?.[group]?.find((p) => p.id === id) || null;
}

function craftCardHtml(day) {
  const cr = day?.craft;
  if (!cr || cr.done) return "";
  const ord = craftOrderById(cr.id);
  if (!ord) return "";
  if (cr.result) {
    const r = cr.result;
    return `
      <div class="panel craft-card ${r.hits === 3 ? "perfect" : ""}">
        <div class="kv"><b>${ord.icon} ${esc(ord.guest)}</b><span class="${r.hits === 3 ? "pos" : "gold"}">${r.hits === 3 ? "🌟 ШЕДЕВР 3/3" : r.hits === 2 ? "👍 Хорошо 2/3" : "😅 Мимо " + r.hits + "/3"}</span></div>
        <p class="craft-say">«${esc(r.hits === 3 ? ord.win : ord.fail)}»</p>
        ${r.tip ? `<p class="pos"><b>+${money(r.tip)} чаевых</b> · +${r.xp} XP${r.hits === 3 ? " · ⭐ +0,2 к рейтингу дня" : ""}</p>` : `<p class="muted">+${r.xp} XP за попытку</p>`}
        <button class="btn primary" data-action="craft-done">Продолжить день →</button>
      </div>`;
  }
  const p = cr.pick || {};
  const bP = craftPart("base", p.base), mP = craftPart("milk", p.milk), tP = craftPart("top", p.top);
  const ready = !!(bP && mP && tP);
  return `
    <div class="panel craft-card">
      <div class="kv"><b>${ord.icon} VIP-заказ: ${esc(ord.guest)}</b><span class="gold">☕ собери</span></div>
      <p class="craft-say">«${esc(ord.say)}»</p>
      <div class="craft-cup-wrap">
        <div class="craft-cup" aria-label="Стакан напитка">
          <div class="cc-layer cc-top" style="background:${tP ? tP.color : "transparent"}">${tP ? tP.icon : ""}</div>
          <div class="cc-layer cc-mid" style="background:${mP ? mP.color : "transparent"}">${mP ? mP.icon : ""}</div>
          <div class="cc-layer cc-bot" style="background:${bP ? bP.color : "transparent"}">${bP ? bP.icon : ""}</div>
        </div>
        <div class="craft-steps">
          <div class="cr-row"><small class="muted">1. Основа</small><div class="cr-btns">${CRAFT_PARTS.base.map((x) => `<button class="cr-btn ${p.base === x.id ? "on" : ""}" data-action="craft-pick" data-g="base" data-id="${x.id}">${x.icon} ${x.name}</button>`).join("")}</div></div>
          <div class="cr-row"><small class="muted">2. Заливка</small><div class="cr-btns">${CRAFT_PARTS.milk.map((x) => `<button class="cr-btn ${p.milk === x.id ? "on" : ""}" data-action="craft-pick" data-g="milk" data-id="${x.id}">${x.icon} ${x.name}</button>`).join("")}</div></div>
          <div class="cr-row"><small class="muted">3. Фишка</small><div class="cr-btns">${CRAFT_PARTS.top.map((x) => `<button class="cr-btn ${p.top === x.id ? "on" : ""}" data-action="craft-pick" data-g="top" data-id="${x.id}">${x.icon} ${x.name}</button>`).join("")}</div></div>
        </div>
      </div>
      <div class="row wrap">
        <button class="btn primary" data-action="craft-serve" ${ready ? "" : "disabled"}>☕ Подать заказ</button>
        <button class="btn small ghost" data-action="craft-skip">Пропустить</button>
      </div>
    </div>`;
}

function submitCraftOrder() {
  const d = state.day;
  const cr = d?.craft;
  if (!cr || cr.done || cr.result) return false;
  const ord = craftOrderById(cr.id);
  const p = cr.pick || {};
  if (!ord || !p.base || !p.milk || !p.top) return false;
  let hits = 0;
  if (p.base === ord.want.base) hits++;
  if (p.milk === ord.want.milk) hits++;
  if (p.top === ord.want.top) hits++;
  const baseTip = hits === 3 ? 45_000 : hits === 2 ? 15_000 : 0;
  const tipMult = 1 + (streakTipBonusPct() + (typeof recipeTipBonusPct === "function" ? recipeTipBonusPct() : 0)) / 100;
  const tip = baseTip ? Math.round((baseTip * tipMult) / 1000) * 1000 : 0;
  const xp = hits === 3 ? 25 : hits === 2 ? 10 : 3;
  if (tip > 0) {
    state.cash += tip;
    state.ledger = { ...state.ledger, tips: (state.ledger.tips || 0) + tip };
    d.tips = (d.tips || 0) + tip;
    d.profit = (d.profit || 0) + tip;
    d.cashAfter = (d.cashAfter || state.cash) + tip;
  }
  if (hits === 3) {
    d.rating = Math.min(5, Math.round(((d.rating || 4) + 0.2) * 10) / 10);
    state.craftPerfect = (state.craftPerfect || 0) + 1;
    if (!Array.isArray(state.craftBook)) state.craftBook = [];
    if (!state.craftBook.includes(ord.id)) state.craftBook = [...state.craftBook, ord.id];
  }
  state.craftSeen = [...(state.craftSeen || []), ord.id].slice(-6);
  cr.result = { hits, tip, xp };
  d.hours[Math.min(d.hours.length - 1, cr.hour)].events.push(
    hits === 3 ? `🌟 VIP-заказ «${ord.guest}» подан идеально! +${money(tip)} чаевых.` : `☕ VIP-заказ «${ord.guest}»: ${hits}/3${tip ? ` (+${money(tip)})` : ""}.`
  );
  if (typeof addXp === "function") addXp(xp, { float: true, nosave: true });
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
  "craft-pick": (el) => {
    const cr = state.day?.craft;
    if (!cr || cr.done || cr.result) return;
    Sound.click(); haptic();
    cr.pick = { ...(cr.pick || {}), [el.dataset.g]: el.dataset.id };
    render();
  },
  "craft-serve": () => {
    if (!submitCraftOrder()) return;
    const hits = state.day.craft.result.hits;
    if (hits === 3) { Sound.good(); notify("success"); } else Sound.click();
    save(); render();
  },
  "craft-skip": () => {
    if (!state.day?.craft) return;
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
