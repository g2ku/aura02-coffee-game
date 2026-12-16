// ============================================================
//  Aura02 Coffee — этап 28: Рыночные волны недели и контракты/кейтеринг
//  Грузится после people.js (index.html, tools/bot-lib.js). Данные — MARKET_WAVES, CONTRACTS в data.js.
// ============================================================

const WAVE_START_DAY = 12;
const WAVE_DAYS = 7;
const CONTRACT_START_DAY = 8;

// ---------- Рыночные волны недели ----------
function curWave(dayNum = state.dayNum) {
  if (typeof MARKET_WAVES === "undefined" || !MARKET_WAVES.length) return null;
  const d = Math.max(0, dayNum || 0);
  if (d < WAVE_START_DAY) return null;
  const wk = Math.floor((d - WAVE_START_DAY) / WAVE_DAYS);
  const seed = strHash(`${state.city || "almaty"}|${state.difficulty || "normal"}|w${wk}`);
  let idx = seed % MARKET_WAVES.length;
  if (wk > 0) {
    const prevIdx = strHash(`${state.city || "almaty"}|${state.difficulty || "normal"}|w${wk - 1}`) % MARKET_WAVES.length;
    if (idx === prevIdx) idx = (idx + 1) % MARKET_WAVES.length;
  }
  const w = MARKET_WAVES[idx];
  const dayIn = (d - WAVE_START_DAY) % WAVE_DAYS;
  return { ...w, wk, daysLeft: WAVE_DAYS - dayIn };
}

function waveFx(key, dayNum = state.dayNum, ctx = null) {
  const w = curWave(dayNum);
  if (!w || !w.fx) return key === "rivalMul" || key === "fatigueMul" ? 1 : 0;
  const f = w.fx;
  if (key === "trafficPct") {
    let v = f.trafficPct || 0;
    if (f.bloggerCheck) {
      const avg = typeof recentRating === "function" ? recentRating() : 4.2;
      if (avg >= 4.4) v += 8;
      else if (avg < 4.0) v -= 14;
    }
    if (f.complianceCheck && typeof complianceOverdueCount === "function") {
      v += complianceOverdueCount(dayNum) === 0 ? 8 : -10;
    }
    return v;
  }
  if (key === "checkPct") {
    let v = f.checkPct || 0;
    if (f.specialtyCheck && ctx) v += (ctx.quality || 0) >= 75 ? 6 : -4;
    return v;
  }
  if (key === "rivalMul") return f.rivalMul || 1;
  if (key === "fatigueMul") return f.fatigueMul || 1;
  if (key === "noBulk") return f.noBulk ? 1 : 0;
  return f[key] || 0;
}

function waveHubCard() {
  const w = curWave(state.dayNum);
  if (!w) return "";
  const cls = w.type === "bad" ? "bad" : w.type === "good" ? "good" : "";
  return `
    <div class="panel wave-card ${cls}">
      <div class="kv"><b>${w.icon} Неделя: ${esc(w.name)}</b><span class="muted">ещё ${daysWord(w.daysLeft)}</span></div>
      <p>${esc(w.desc)}</p>
      <small class="muted">${esc(w.tip)}</small>
    </div>`;
}

// ---------- Этап 39: сезонное управление (SEASON_MGMT в data.js) ----------
// Возвращает { pct, rows }: pct — добавка к потоку гостей (минус за неподготовленность, летом плюс за полную подготовку)
function seasonMgmt(d = (state.dayNum || 0) + 1, s = null) {
  const cfg = typeof SEASON_MGMT !== "undefined" ? SEASON_MGMT[seasonId(d)] : null;
  if (!cfg || d < 3) return null;
  s = s || shopStats();
  const rate = avgRating((state.ratings || []).slice(-7)) || 0;
  const rows = cfg.checks.map((c) => {
    let ok = true;
    if (c.drinks) ok = c.drinks.filter((id) => isUnlocked("drink", id) && state.menu?.[id] !== false).length >= c.need;
    if (c.quality) ok = (s.quality || 0) >= c.quality;
    if (c.rating) ok = rate >= c.rating;
    if (c.food) ok = typeof foodTier === "function" && foodTier() > 0;
    if (c.terrace) ok = !!upLevel("terrace") && terraceOpen(d);
    return { ...c, ok };
  });
  const done = rows.reduce((a, r) => a + (r.ok ? r.w : 0), 0);
  const pct = Math.round(-cfg.miss * (1 - done) + (done >= 0.999 ? cfg.bonus || 0 : 0));
  return { pct, rows, title: cfg.title, done };
}
function seasonMgmtCard() {
  const m = seasonMgmt();
  if (!m) return "";
  const cls = m.pct < -10 ? "bad" : m.pct >= 0 ? "good" : "";
  return `
    <div class="panel wave-card ${cls}">
      <div class="kv"><b>${SEASONS[seasonId((state.dayNum || 0) + 1)].icon} ${esc(m.title)}</b><span class="${m.pct < 0 ? "neg" : "pos"}">${m.pct > 0 ? "+" : ""}${m.pct}% гостей</span></div>
      ${m.rows.map((r) => `<small class="${r.ok ? "pos" : "muted"}">${r.ok ? "✅" : "⬜"} ${esc(r.label)}</small>`).join("")}
    </div>`;
}

// ---------- Этап 39: публика дня (GUEST_MIX в data.js) ----------
const GUEST_MIX_FROM = 4;
// Публика своего времени года: у строки GUEST_MIX без seasons — круглый год
const guestMixPool = (dayNum) => GUEST_MIX.filter((m) => !m.seasons || m.seasons.includes(seasonId(dayNum)));
function guestMixRaw(dayNum) {
  if (typeof GUEST_MIX === "undefined" || !GUEST_MIX.length || dayNum < GUEST_MIX_FROM) return null;
  const h = strHash(`gm|${state.city || "almaty"}|${state.difficulty || "normal"}|${dayNum}`);
  const pool = guestMixPool(dayNum);
  if (h % 100 >= GUEST_MIX_CHANCE || !pool.length) return null;
  return { pool, idx: Math.floor(h / 100) % pool.length };
}
function guestMix(dayNum = (state.dayNum || 0) + 1) {
  const r = guestMixRaw(dayNum);
  if (!r) return null;
  let idx = r.idx;
  const p = guestMixRaw(dayNum - 1);
  if (p && r.pool[idx].id === p.pool[p.idx].id) idx = (idx + 1) % r.pool.length; // одна и та же публика два дня подряд — скучно
  return r.pool[idx];
}
// ctx.quality — для гостей, которым важно качество (needQ): не дотянул — вместо плюса минус (failFx)
function mixFx(key, dayNum = (state.dayNum || 0) + 1, ctx = null) {
  const m = guestMix(dayNum);
  if (!m) return 0;
  if (m.needQ && ctx && (ctx.quality || 0) < m.needQ) return (m.failFx || {})[key] || 0;
  return (m.fx || {})[key] || 0;
}
function mixHubCard() {
  const m = guestMix();
  if (!m) return "";
  const cls = m.type === "bad" ? "bad" : m.type === "good" ? "good" : "";
  return `
    <div class="panel wave-card ${cls}">
      <div class="kv"><b>${m.icon} Завтра в зале: ${esc(m.name)}</b><span class="muted">${m.seasons && m.seasons.length === 1 ? `${SEASONS[m.seasons[0]].icon} ${SEASONS[m.seasons[0]].name.toLowerCase()}` : "1 день"}</span></div>
      <p>${esc(m.desc)}</p>
    </div>`;
}

// ---------- Заказы и контракты ----------
const contractById = (id) => (typeof CONTRACTS !== "undefined" ? CONTRACTS.find((c) => c.id === id) || null : null);
const contractsOpen = () => (state.dayNum || 0) >= CONTRACT_START_DAY && typeof CONTRACTS !== "undefined" && CONTRACTS.length > 0;

function contractOffers(dayNum = state.dayNum) {
  if (!contractsOpen()) return [];
  const slot = Math.floor(dayNum / 3);
  const lastId = state.contractLast || "";
  const pool = CONTRACTS.filter((c) => c.id !== lastId);
  const h1 = strHash(`co|${slot}|${state.city || "almaty"}|1`) % pool.length;
  const h2 = (h1 + 1 + (strHash(`co|${slot}|2`) % Math.max(1, pool.length - 1))) % pool.length;
  return [pool[h1], pool[h2]].filter(Boolean);
}

function takeContract(id) {
  if (state.contract || !contractsOpen()) return false;
  const c = contractById(id);
  if (!c) return false;
  state.contract = { id: c.id, startDay: state.dayNum, untilDay: state.dayNum + c.days, prog: 0 };
  state.toast = `📋 Контракт «${c.name}» принят! Успей за ${daysWord(c.days)} (+${money(c.reward)}).`;
  return true;
}

function contractNoteCombo(combo) {
  const cur = state.contract;
  if (!cur) return;
  const c = contractById(cur.id);
  if (!c || c.kind !== "peakCombo") return;
  if (combo > (cur.prog || 0)) state.contract = { ...cur, prog: combo };
}

function contractNoteRegular() {
  const cur = state.contract;
  if (!cur) return;
  const c = contractById(cur.id);
  if (!c || c.kind !== "regulars") return;
  state.contract = { ...cur, prog: (cur.prog || 0) + 1 };
}

function contractTickDay(day, s) {
  const cur = state.contract;
  if (!cur) return "";
  const c = contractById(cur.id);
  if (!c) { state.contract = null; return ""; }
  let prog = cur.prog || 0;
  if (c.kind === "cups") prog += day.totals?.served || 0;
  else if (c.kind === "food") prog += day.totals?.pastry || 0;
  else if (c.kind === "revenue") prog += Math.round(day.totals?.revenue || 0);
  else if (c.kind === "ratingDays" && (day.rating || 0) >= c.minRating) prog += 1;
  else if (c.kind === "lowLostDays" && (day.totals?.lost || 0) <= c.maxLost) prog += 1;
  else if (c.kind === "qualityDays" && (s?.quality || 0) >= c.minQuality) prog += 1;
  else if (c.kind === "peakCombo") prog = Math.max(prog, day.bestPeakCombo || 0);

  if (prog >= c.target) {
    state.cash += c.reward;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + c.reward };
    if (c.beans && typeof addBeans === "function") addBeans(c.beans);
    if (c.xp && typeof addXp === "function") addXp(c.xp, { nosave: true });
    state.contract = null;
    state.contractLast = c.id;
    state.contractsDone = (state.contractsDone || 0) + 1;
    return `✅ Контракт «${c.name}» выполнен! Премия +${money(c.reward)}${c.beans ? ` и +${c.beans} ✨` : ""}.`;
  }
  if (day.dayNum >= cur.untilDay) {
    state.cash -= c.penalty;
    state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + c.penalty };
    state.contract = null;
    state.contractLast = c.id;
    return `⚠️ Контракт «${c.name}» провален — неустойка −${money(c.penalty)}.`;
  }
  state.contract = { ...cur, prog };
  return "";
}

function contractFmtVal(c, v) {
  if (c.kind === "revenue") return moneyShort(v);
  if (c.kind === "peakCombo") return `×${v}`;
  return String(Math.round(v));
}

function contractHubCard() {
  if (!contractsOpen()) return "";
  const cur = state.contract;
  if (cur) {
    const c = contractById(cur.id);
    if (!c) return "";
    const left = Math.max(1, cur.untilDay - state.dayNum);
    const pct = clamp(Math.round(((cur.prog || 0) / c.target) * 100), 0, 100);
    return `
      <div class="panel contract-card active">
        <div class="kv"><b>${c.icon} Контракт: ${esc(c.name)}</b><span class="gold">ещё ${daysWord(left)}</span></div>
        <p class="muted">${esc(c.desc)}</p>
        <div class="kv"><span>Прогресс: <b>${contractFmtVal(c, cur.prog || 0)} / ${contractFmtVal(c, c.target)}</b></span><b class="pos">+${moneyShort(c.reward)}</b></div>
        <span class="meter"><i style="width:${pct}%"></i></span>
        <small class="muted">Неустойка при провале: ${money(c.penalty)}</small>
      </div>`;
  }
  const offers = contractOffers(state.dayNum);
  if (!offers.length) return "";
  return `
    <details class="panel contract-card">
      <summary class="kv"><span>📋 <b>Заказы и контракты</b> <small class="muted">· ${offers.length} на выбор</small></span><span class="pos">+${moneyShort(offers[0].reward)}</span></summary>
      <div class="contract-list">
        ${offers.map((c) => `
          <div class="co-row">
            <div class="kv"><b>${c.icon} ${esc(c.name)}</b><span class="muted">${daysWord(c.days)}</span></div>
            <p class="muted">${esc(c.desc)}</p>
            <div class="kv"><small class="pos">Награда +${moneyShort(c.reward)}${c.beans ? ` +${c.beans}✨` : ""}</small><small class="neg">Штраф −${moneyShort(c.penalty)}</small></div>
            <button class="btn small primary" data-action="take-contract" data-id="${c.id}">Взять контракт</button>
          </div>`).join("")}
      </div>
    </details>`;
}
