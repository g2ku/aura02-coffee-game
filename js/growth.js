// ============================================================
//  Aura02 Coffee — темп мид-гейма (этап 11): цели филиала, траты позднего этапа, налоговая стена, закрытие точки
//  Грузится после franchise.js. Баланс и тексты — BRANCH_GOALS, LATE в data.js.
//
//  Как это устроено:
//   • Цели филиала (BRANCH_GOALS): у каждой точки b.goals = [id…]; проверяются раз в день из checkGoals(), награда — деньги, XP, зёрна.
//   • Траты (LATE): state.late = { flag, adsUntil/adsPct, roast, ch, hood{main} }; у филиала b.train (0–3) и b.hood (0/1).
//     Эффекты идут в уже существующие ключи: flagFx → pFx главной, lateNetFx → netFx (вся сеть), обучение и район — в branchFx.
//   • «Налоговая стена»: openRisk() — предупреждение при открытии точки; рассрочка налога — в payTax() (sim.js).
//   • Закрыть точку: closeBranch() возвращает часть вложенного, за вычетом выходного пособия управляющему.
// ============================================================
const r50 = (v) => Math.round(v / 50_000) * 50_000;
const lateK = () => curCity().rent || 1;
const lateOpen = () => pointCount() >= LATE.unlockPts || curLevel() >= LATE.unlockLvl;
const flagStage = () => state.late?.flag || 0;
const flagPrice = (st) => r50(st.cost * lateK());
function flagFx(key) { let s = 0; for (const st of LATE.flag) if (st.n <= flagStage()) s += st.fx[key] || 0; return s; }
const flagDecor = () => ({ fl1: flagStage() >= 1, fl2: flagStage() >= 2, fl3: flagStage() >= 3 });
const adsActive = () => !!state.late && state.dayNum < (state.late.adsUntil || 0);
const adsLeft = () => Math.max(0, (state.late?.adsUntil || 0) - state.dayNum);
const adsPrice = (a) => r50(a.cost * (0.4 + 0.15 * pointCount()));
const blendOf = () => LATE.blends.find((x) => x.id === state.late?.roast) || null;
// Эффекты для всей сети: реклама (временная), бленд обжарочного цеха, благотворительность
function lateNetFx(key) {
  const L = state.late;
  if (!L) return 0;
  let s = 0;
  if (key === "trafficPct" && state.dayNum < (L.adsUntil || 0)) s += L.adsPct || 0;
  s += blendOf()?.fx[key] || 0;
  for (let i = 0; i < (L.ch || 0); i++) s += LATE.charity[i]?.fx[key] || 0;
  return s;
}
const trainPrice = (b) => { const c = LATE.train.costs[b.train || 0]; return c == null ? null : r50(c * lateK()); };
const hoodPrice = () => r50(LATE.hood.cost * lateK());
const roastPrice = () => r50(LATE.roast.cost * lateK());
const charityPrice = () => { const c = LATE.charity[state.late?.ch || 0]; return c ? r50(c.cost * lateK()) : null; };

// ---------- Миграция ----------
function migrateLate() {
  const d = freshState().late, o = state.late || {};
  state.late = { ...d, ...o, hood: { ...(o.hood || {}) } };
  migrateMain();
  if (!PLAYING.includes(state.screen) || state.lateVer === 1) return;
  state.lateVer = 1;
  state.branches = branchList().map((b, i) => ({
    paid: openCost(b.locId, i), goals: [], plusRun: 0, train: 0, hood: 0, ...b,
    // старым филиалам (старше 45 дней) цели засчитываем молча, без наград — они уже давно играют
    ...(b.goals ? {} : (state.dayNum - (b.opened || 0) > 45 ? { goals: BRANCH_GOALS.map((g) => g.id) } : {})),
  }));
}

// ---------- Цели и проекты главной точки (этап 11.5) ----------
const mpState = () => state.mp || freshState().mp;
const projDone = () => mpState().proj || 0;
function projFx(key) { return MAIN_PROJECTS.slice(0, projDone()).reduce((s, p) => s + (p.fx[key] || 0), 0); }
const projDecor = () => Object.fromEntries(MAIN_PROJECTS.slice(0, projDone()).map((p) => [p.id, true]));
const projPrice = (p) => r50(p.cost * lateK());
const nextProj = () => MAIN_PROJECTS[projDone()] || null;
function buyProj() {
  const p = nextProj();
  if (!p || curLevel() < p.level || projPrice(p) > state.cash) return false;
  const price = projPrice(p);
  state.cash -= price;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + price };
  state.mp = { ...mpState(), proj: projDone() + 1 };
  addXp(10, { nosave: true });
  return true;
}
function mgProgress(g) {
  const m = mpState();
  const cur = g.kind === "cups" ? m.served : g.kind === "proj" ? m.proj : m.plusRun;
  return [Math.min(g.n, cur || 0), g.n];
}
const mainGoalsLeft = () => MAIN_GOALS.filter((g) => !(mpState().goals || []).includes(g.id));
function checkMainGoals() {
  let m = { ...freshState().mp, ...mpState() };
  const last = (state.history || [])[state.history.length - 1];
  if (last && last.day > m.day) m = { ...m, day: last.day, served: m.served + (last.served || 0), plusRun: last.profit > 0 ? m.plusRun + 1 : 0 };
  state.mp = m;
  const done = new Set(m.goals), msgs = [];
  for (const g of MAIN_GOALS) {
    const [c, n] = mgProgress(g);
    if (done.has(g.id) || c < n) continue;
    done.add(g.id);
    state.cash += g.cash;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + g.cash };
    addXp(g.xp, { nosave: true });
    addBeans(g.beans);
    msgs.push(`🎯 «${g.name}» · +${money(g.cash)} · +${g.xp} XP · +${g.beans} ✨`);
  }
  state.mp = { ...state.mp, goals: [...done] };
  return msgs;
}
// Старые сохранения: чашки восстанавливаем по отчётам; уже пройденные пороги засчитываем молча, без наград
function migrateMain() {
  state.mp = { ...freshState().mp, ...(state.mp || {}) };
  if (!PLAYING.includes(state.screen) || state.mpVer === 1) return;
  state.mpVer = 1;
  const counted = (state.reports || []).reduce((s, r) => s + (r.served || 0), 0) + (state.ledger?.served || 0);
  const last = (state.history || [])[state.history.length - 1];
  const m = { ...state.mp, served: Math.max(state.mp.served, counted), day: last?.day || 0 };
  const old = (state.branches || []).length > 0 && state.dayNum > 60; // давно играют сетью — стартовые цели им не нужны
  m.goals = MAIN_GOALS.filter((g) => m.goals.includes(g.id) || old || (g.kind === "cups" && m.served >= g.n)).map((g) => g.id);
  state.mp = m;
}

// «На что копим»: вторая точка (цена самого дешёвого свободного района + запас на 1,5 месяца платежей)
function savingTarget() {
  const free = DISTRICTS.filter((d) => d.id !== mainDistId()).sort((a, b) => openCost(a.id) - openCost(b.id))[0];
  const cost = openCost(free.id);
  return { d: free, cost, total: cost + openRisk(free.id, cost).need };
}
function savingPanel() {
  if (pointCount() > 1 || state.dayNum < 8) return "";
  const t = savingTarget(), lv = BRANCH.levels[0];
  const pct = clamp(Math.round(state.cash / t.total * 100), 0, 100);
  return `<div class="panel">
    <div class="kv"><h3>🏦 Копим на вторую точку</h3><b class="gold">${pct}%</b></div>
    <span class="meter"><i style="width:${pct}%"></i></span>
    <p class="muted">${money(Math.max(0, state.cash))} из ${money(t.total)}: открытие «${esc(t.d.short)}» ${money(t.cost)} и запас на платежи.${curLevel() < lv ? ` И нужен ${lv}-й уровень (сейчас ${curLevel()}).` : pct >= 100 ? " Пора на карту!" : ""}</p>
  </div>`;
}
function mainGoalsPanel() {
  if (!atMain() || state.dayNum < 5) return "";
  const left = mainGoalsLeft(), p = nextProj();
  if (!left.length && !p) return "";
  return `<div class="panel">
    <div class="kv"><h3>🎯 Цели кофейни</h3><span class="muted">выполнено ${MAIN_GOALS.length - left.length}</span></div>
    ${left.slice(0, 3).map((g) => {
      const [c, n] = mgProgress(g);
      return `<div class="goal"><div class="kv"><span>${g.icon} ${g.name}</span><b class="muted">${fmt(c)}/${fmt(n)}</b></div>
        <span class="muted">${g.desc} Награда: ${money(g.cash)} · ${g.xp} XP · ${g.beans} ✨</span><span class="meter"><i style="width:${clamp(c / n * 100, 0, 100)}%"></i></span></div>`;
    }).join("")}
    ${p ? `<div class="kv"><span>${p.icon} ${p.name} <span class="muted">${projDone() + 1}/${MAIN_PROJECTS.length}</span><br/><small class="muted">${p.desc}</small></span>
      ${curLevel() < p.level ? `<b class="muted">🔒 ур. ${p.level}</b>` : buyBtn(projPrice(p), "mp-proj", null)}</div>` : ""}
  </div>`;
}

// Подсказки «куда тратить» в первые дни после открытия второй точки
function spendHints() {
  const br = branchList();
  if (br.length !== 1 || state.hintsOff) return "";
  const b = br[0];
  if (state.dayNum - b.opened > SPEND_HINT_DAYS) return "";
  const list = [];
  const up = BRANCH_UPS.filter((u) => u.levels[b.ups?.[u.id] || 0] != null).sort((x, y) => x.levels[b.ups?.[x.id] || 0] - y.levels[b.ups?.[y.id] || 0])[0];
  if (up) list.push({ icon: up.icon, text: `«${up.name}» на новой точке — цель с наградой`, price: up.levels[b.ups?.[up.id] || 0], action: "br-open", id: b.id });
  if (lateOpen() && !b.train) list.push({ icon: "🎓", text: "Курс для управляющего: качество и гости", price: trainPrice(b), action: "br-open", id: b.id });
  if (lateOpen() && !b.hood) list.push({ icon: "🌳", text: "Вклад в район новой точки", price: hoodPrice(), action: "open-invest" });
  if (lateOpen() && LATE.flag[flagStage()] && curLevel() >= LATE.flag[flagStage()].level) list.push({ icon: "👑", text: "Флагман: перестроить главную", price: flagPrice(LATE.flag[flagStage()]), action: "open-invest" });
  if (!list.length) return "";
  return `<div class="panel">
    <h3>💡 Куда вложить деньги</h3>
    <p class="muted">Вторая точка открыта. Пока она разгоняется:</p>
    ${list.slice(0, 3).map((h) => `<div class="kv net-row" data-action="${h.action}" ${h.id ? `data-id="${h.id}"` : ""}><span>${h.icon} ${h.text}</span><b class="${h.price <= state.cash ? "gold" : "muted"}">${money(h.price)} ›</b></div>`).join("")}
  </div>`;
}

// ---------- Цели филиала ----------
const branchCap = (b) => withAt(b.id, () => shopStats().maxDaily) * BRANCH.share;
const bUps = (b) => Object.values(b.ups || {}).reduce((a, x) => a + x, 0);
function bgProgress(b, id) {
  switch (id) {
    case "g_up1": return [Math.min(1, bUps(b)), 1];
    case "g_up3": return [Math.min(3, bUps(b)), 3];
    case "g_pop50": case "g_pop90": {
      const k = id === "g_pop50" ? 0.5 : 0.9, cap = branchCap(b);
      return [Math.round(Math.min(b.pop || 0, cap * k)), Math.round(cap * k)];
    }
    case "g_train": return [Math.min(1, b.train || 0), 1];
    case "g_hood": return [b.hood ? 1 : 0, 1];
    case "g_mgr": return [Math.min(4, b.mgr?.sk || 0), 4];
    case "g_week": return [Math.min(7, b.plusRun || 0), 7];
    case "g_rate": return [(b.ratings || []).length >= 5 ? +(b.rating || 0).toFixed(1) : 0, 4.5];
  }
  return [0, 1];
}
const bgDone = (b, id) => { const [c, m] = bgProgress(b, id); return c >= m; };
const branchGoalsLeft = () => branchList().reduce((s, b) => s + BRANCH_GOALS.filter((g) => !(b.goals || []).includes(g.id)).length, 0);
function checkBranchGoals() {
  const msgs = [];
  if (!branchList().length) return msgs;
  state.branches = branchList().map((b0) => {
    let b = b0;
    if (b.lastProfit != null && b.plusDay !== state.dayNum) {
      const plus = b.lastProfit - branchCosts(b).total / CONFIG.monthDays > 0;
      b = { ...b, plusDay: state.dayNum, plusRun: plus ? (b.plusRun || 0) + 1 : 0 };
    }
    const done = new Set(b.goals || []);
    for (const g of BRANCH_GOALS) {
      if (done.has(g.id) || !bgDone(b, g.id)) continue;
      done.add(g.id);
      state.cash += g.cash;
      state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + g.cash };
      addXp(g.xp, { nosave: true });
      addBeans(g.beans);
      msgs.push(`🎯 ${pointById(b.id).short}: «${g.name}» · +${money(g.cash)} · +${g.xp} XP · +${g.beans} ✨`);
    }
    return { ...b, goals: [...done] };
  });
  return msgs;
}

// ---------- Покупки ----------
function lateCharge(price, xp = 20) {
  if (price == null || price > state.cash) return false;
  state.cash -= price;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + price };
  state.late = { ...state.late, spent: (state.late.spent || 0) + price };
  addXp(xp, { nosave: true });
  return true;
}
function buyFlag() {
  const st = LATE.flag[flagStage()];
  if (!st || curLevel() < st.level || !lateOpen() || !lateCharge(flagPrice(st), 40 * st.n)) return false;
  state.late = { ...state.late, flag: st.n };
  return true;
}
function buyAds(id) {
  const a = LATE.ads.find((x) => x.id === id);
  if (!a || !lateOpen() || adsActive() || !lateCharge(adsPrice(a), 10)) return false;
  state.late = { ...state.late, adsUntil: state.dayNum + a.days, adsPct: a.pct, adsName: a.name };
  return true;
}
function buyTrain(b) {
  if (!lateOpen() || !lateCharge(trainPrice(b), 15)) return false;
  state.branches = branchList().map((x) => (x.id === b.id ? { ...x, train: (x.train || 0) + 1 } : x));
  return true;
}
function buyHood(id) {
  const has = id === "main" ? state.late?.hood?.main : branchList().find((b) => b.id === id)?.hood;
  if (has || !lateOpen() || !lateCharge(hoodPrice(), 20)) return false;
  if (id === "main") state.late = { ...state.late, hood: { ...state.late.hood, main: 1 } };
  else state.branches = branchList().map((x) => (x.id === id ? { ...x, hood: 1 } : x));
  return true;
}
function buyCharity() {
  if (!lateOpen() || !lateCharge(charityPrice(), 30)) return false;
  state.late = { ...state.late, ch: (state.late.ch || 0) + 1 };
  return true;
}
// Обжарочный цех: первая покупка строит цех и выбирает бленд, дальше — смена бленда
const roastBlock = () => (pointCount() < LATE.roast.pts ? `Нужно ${LATE.roast.pts} точки в сети` : "");
function buyRoast(id) {
  if (!LATE.blends.some((x) => x.id === id) || state.late?.roast === id || !lateOpen()) return false;
  const first = !state.late.roast;
  if (first && roastBlock()) return false;
  if (!lateCharge(first ? roastPrice() : LATE.roast.change, first ? 50 : 10)) return false;
  state.late = { ...state.late, roast: id };
  return true;
}

// ---------- Налоговая стена: предупреждение при открытии точки ----------
function openRisk(distId, cost = openCost(distId)) {
  const L = distLoc(distId);
  const add = (L?.monthly || 0) * (distById(distId)?.premium?.monthly || 1) + BRANCH.staffMonthly + mgrPay({ sk: 3 }, null);
  const need = Math.round((monthlyBills().total + add) * 1.5 / 50_000) * 50_000;
  const after = state.cash - cost;
  const dt = CONFIG.taxPeriod - (state.dayNum % CONFIG.taxPeriod);
  const taxShort = Math.max(0, state.taxOwed - state.taxReserve);
  const taxSoon = dt <= 45 && taxShort > 0 ? taxShort : 0;
  const risky = after < need + taxSoon;
  return { risky, after, need, taxSoon, dt };
}

// ---------- Закрыть точку ----------
function branchRefund(b) {
  const ups = BRANCH_UPS.reduce((s, u) => s + u.levels.slice(0, b.ups?.[u.id] || 0).reduce((a, x) => a + x, 0), 0);
  const gross = r50(0.4 * (b.paid || 0) + 0.3 * ups);
  return { gross, fee: BRANCH.mgrChange, net: gross - BRANCH.mgrChange };
}
function closeBranch(id) {
  const b = branchList().find((x) => x.id === id);
  if (!b) return false;
  const r = branchRefund(b);
  if (state.cash + r.net < 0) return false;
  state.cash += r.net;
  state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + r.net };
  state.branches = branchList().filter((x) => x.id !== id);
  if (state.at === id) state.at = "main";
  state.brSel = ""; state.brClose = false; state.netSel = ""; state.openSel = null;
  return true;
}

// ============================================================
//  Экраны
// ============================================================
const lateLock = (why) => `<p class="muted">🔒 ${esc(why)}</p>`;
const buyBtn = (price, action, id, label = "") => `<button class="btn small ${price > state.cash ? "ghost" : "primary"}" data-action="${action}" ${id != null ? `data-id="${id}"` : ""} ${price > state.cash ? "disabled" : ""}>${label || ""}${money(price)}</button>`;

// Строка «на что ушли деньги» — для карты и экрана вложений
function lateStrip() {
  const L = state.late || {}, chips = [];
  if (flagStage()) chips.push(`<span class="chip pos">👑 Флагман ${flagStage()}/${LATE.flag.length}</span>`);
  if (adsActive()) chips.push(`<span class="chip pos">📣 Реклама +${L.adsPct}% · ещё ${daysWord(adsLeft())}</span>`);
  if (blendOf()) chips.push(`<span class="chip pos">${blendOf().icon} Бленд «${esc(blendOf().name)}»</span>`);
  if (L.ch) chips.push(`<span class="chip pos">❤️ Благотворительность ${L.ch}/${LATE.charity.length}</span>`);
  const hoods = (L.hood?.main ? 1 : 0) + branchList().filter((b) => b.hood).length;
  if (hoods) chips.push(`<span class="chip pos">🌳 Районы: ${hoods}</span>`);
  return chips.length ? `<div class="chips late-strip">${chips.join("")}</div>` : "";
}

function branchGoalsPanel(b) {
  const done = new Set(b.goals || []);
  const left = BRANCH_GOALS.filter((g) => !done.has(g.id)).length;
  return `<div class="panel">
    <div class="kv"><h3>🎯 Цели точки</h3><span class="muted">${BRANCH_GOALS.length - left}/${BRANCH_GOALS.length}</span></div>
    ${BRANCH_GOALS.map((g) => {
      const ok = done.has(g.id), [c, m] = bgProgress(b, g.id);
      return `<div class="goal ${ok ? "done" : ""}"><div class="kv"><span>${g.icon} ${g.name}</span><b class="${ok ? "pos" : "muted"}">${ok ? "✓" : `${c}/${m}`}</b></div>
        ${ok ? "" : `<span class="muted">${g.desc} Награда: ${money(g.cash)} · ${g.xp} XP · ${g.beans} ✨</span><span class="meter"><i style="width:${clamp(c / m * 100, 0, 100)}%"></i></span>`}</div>`;
    }).join("")}
  </div>`;
}
function branchTrainPanel(b) {
  const lvl = b.train || 0, price = trainPrice(b);
  return `<div class="panel">
    <div class="kv"><h3>🎓 Обучение управляющего</h3><span class="muted">${lvl}/${LATE.train.costs.length}</span></div>
    <p class="muted">Каждый уровень: +${LATE.train.fx.quality} к качеству, +${LATE.train.fx.trafficPct}% гостей на этой точке.</p>
    ${price == null ? `<p class="muted">Академию окончили ✓</p>` : !lateOpen() ? lateLock(`Откроется с ${LATE.unlockPts}-й точки`) : `<div class="kv"><span>${LATE.train.names[lvl]}</span>${buyBtn(price, "late-train", b.id)}</div>`}
    <div class="kv"><span>🌳 Вклад в район</span>${b.hood ? `<b class="pos">сделан ✓</b>` : lateOpen() ? buyBtn(hoodPrice(), "late-hood", b.id) : `<b class="muted">🔒</b>`}</div>
    <p class="muted">Скверик, лавочки и фестиваль у точки: +${LATE.hood.fx.trafficPct}% гостей навсегда.</p>
  </div>`;
}
function branchClosePanel(b) {
  const r = branchRefund(b);
  return `<div class="panel">
    <h3>Закрыть точку</h3>
    ${state.brClose ? `<p><b>Закрыть «${esc(pointById(b.id).name)}»?</b></p>
      <p class="muted">Вернём ${money(r.gross)} за помещение и оборудование, выходное пособие управляющему — ${money(r.fee)}. Итого ${r.net >= 0 ? "+" : "−"}${money(Math.abs(r.net))}. Район освободится, и точку можно открыть снова. Отменить нельзя.</p>
      <div class="row wrap"><button class="btn small danger" data-action="br-close-yes">Да, закрыть</button><button class="btn small ghost" data-action="br-close-x">Нет</button></div>`
    : `<p class="muted">Точка не оправдала надежд? Закрой её и вложи деньги в другой район. Вернётся около ${money(Math.max(0, r.net))}.</p>
      <button class="btn small ghost" data-action="br-close-ask">🚪 Закрыть точку…</button>`}
  </div>`;
}

const growthScreens = {
  invest() {
    const L = state.late || {}, open = lateOpen();
    const nextFlag = LATE.flag[flagStage()];
    const rb = roastBlock();
    return `
      <section class="screen">
        <p class="step">Сеть</p>
        <h2>💼 Вложения сети</h2>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Вложено всего</small><b>${money(L.spent || 0)}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${lateStrip()}
        ${open ? "" : `<p class="note">🔒 Откроется со ${LATE.unlockPts}-й точки или с ${LATE.unlockLvl}-го уровня.</p>`}

        <div class="panel">
          <div class="kv"><h3>👑 Флагман</h3><span class="muted">${flagStage()}/${LATE.flag.length}</span></div>
          <p class="muted">Перестройка главной точки: видна на сцене, даёт гостей, чек и атмосферу.</p>
          ${LATE.flag.map((st) => `<div class="kv ${st.n > flagStage() + 1 ? "dim" : ""}"><span>${st.icon} ${st.name}<br/><small class="muted">${st.desc}${curLevel() < st.level && st.n > flagStage() ? ` С ${st.level}-го уровня.` : ""}</small></span>
            ${st.n <= flagStage() ? `<b class="pos">✓</b>` : st.n === flagStage() + 1 && open && curLevel() >= st.level ? buyBtn(flagPrice(st), "late-flag", null) : `<b class="muted">${money(flagPrice(st))}</b>`}</div>`).join("")}
          ${nextFlag ? "" : `<p class="note">Aura02 — флагман города 👑</p>`}
        </div>

        <div class="panel">
          <div class="kv"><h3>📣 Городская реклама</h3>${adsActive() ? `<b class="pos">+${L.adsPct}% · ещё ${daysWord(adsLeft())}</b>` : `<span class="muted">не идёт</span>`}</div>
          <p class="muted">Временный буст гостей во всех точках. Цена растёт с числом точек.</p>
          ${LATE.ads.map((a) => `<div class="kv"><span>${a.icon} ${a.name}<br/><small class="muted">+${a.pct}% гостей на ${a.days} дн.</small></span>${adsActive() || !open ? `<b class="muted">${money(adsPrice(a))}</b>` : buyBtn(adsPrice(a), "late-ads", a.id)}</div>`).join("")}
        </div>

        <div class="panel">
          <div class="kv"><h3>🔥 Обжарочный цех</h3><span class="muted">${blendOf() ? "работает" : money(roastPrice())}</span></div>
          <p class="muted">Свой бленд для всей сети. ${blendOf() ? `Сменить бленд — ${money(LATE.roast.change)}.` : `Построить цех — ${money(roastPrice())}, потом выбрать бленд.`}</p>
          ${rb && !blendOf() ? lateLock(rb) : ""}
          ${LATE.blends.map((bl) => `<div class="kv ${state.late.roast === bl.id ? "" : ""}"><span>${bl.icon} ${bl.name}<br/><small class="muted">${bl.desc}</small></span>
            ${state.late.roast === bl.id ? `<b class="pos">✓ в работе</b>` : !open || (rb && !blendOf()) ? `<b class="muted">🔒</b>` : buyBtn(blendOf() ? LATE.roast.change : roastPrice(), "late-roast", bl.id)}</div>`).join("")}
        </div>

        <div class="panel">
          <div class="kv"><h3>❤️ Благотворительность</h3><span class="muted">${L.ch || 0}/${LATE.charity.length}</span></div>
          <p class="muted">Репутация в городе: особые гости заходят чаще, оценки выше.</p>
          ${LATE.charity.map((c, i) => `<div class="kv ${i > (L.ch || 0) ? "dim" : ""}"><span>${c.name}<br/><small class="muted">+${Math.round((c.fx.regChance || 0) * 100)}% к шансу особого гостя, +${c.fx.ratingAdd} к оценке${c.fx.trafficPct ? `, +${c.fx.trafficPct}% гостей` : ""}</small></span>
            ${i < (L.ch || 0) ? `<b class="pos">✓</b>` : i === (L.ch || 0) && open ? buyBtn(charityPrice(), "late-charity", null) : `<b class="muted">${money(r50(c.cost * lateK()))}</b>`}</div>`).join("")}
        </div>

        <div class="panel">
          <h3>🌳 Вклад в район и 🎓 обучение</h3>
          <p class="muted">Район: +${LATE.hood.fx.trafficPct}% гостей точки навсегда. Обучение управляющего — в карточке точки (оно же даёт качество).</p>
          ${points().map((p) => {
            const has = p.main ? L.hood?.main : p.b.hood;
            return `<div class="kv"><span>${p.icon} ${esc(p.short)}${p.b ? `<br/><small class="muted">🎓 ${p.b.train || 0}/${LATE.train.costs.length}${trainPrice(p.b) != null ? "" : " ✓"}</small>` : ""}</span>
              <span class="row">${p.b && trainPrice(p.b) != null && open ? buyBtn(trainPrice(p.b), "late-train", p.id, "🎓 ") : ""}${has ? `<b class="pos">🌳 ✓</b>` : open ? buyBtn(hoodPrice(), "late-hood", p.id, "🌳 ") : `<b class="muted">🔒</b>`}</span></div>`;
          }).join("")}
        </div>
      </section>
      ${bar(`<button class="btn ghost" data-action="open-network">← К карте</button>`)}`;
  },
};

const growthActions = {
  "open-invest": () => { Sound.click(); window.scrollTo(0, 0); go({ screen: "invest", toast: "" }); },
  "late-flag": () => { const st = LATE.flag[flagStage()]; if (!st || !buyFlag()) return; Sound.good(); notify("success"); questEvent("upgrade", 1, { nosave: true }); keepScroll({ toast: `${st.icon} ${st.name} — готово! Загляни на главный экран: кофейня изменилась.` }); },
  "late-ads": (el) => { const a = LATE.ads.find((x) => x.id === el.dataset.id); if (!a || !buyAds(a.id)) return; Sound.good(); notify("success"); keepScroll({ toast: `📣 Реклама запущена: +${a.pct}% гостей на ${a.days} дн.` }); },
  "late-train": (el) => { const b = branchList().find((x) => x.id === el.dataset.id); if (!b || !buyTrain(b)) return; Sound.good(); notify("success"); questEvent("upgrade", 1, { nosave: true }); keepScroll({ toast: `🎓 Управляющий прошёл обучение.` }); },
  "late-hood": (el) => { if (!buyHood(el.dataset.id)) return; Sound.good(); notify("success"); keepScroll({ toast: `🌳 Район благодарен: у точки новый скверик.` }); },
  "late-charity": () => { if (!buyCharity()) return; Sound.good(); notify("success"); keepScroll({ toast: `❤️ Город заметил: репутация выросла.` }); },
  "late-roast": (el) => { const first = !state.late.roast; if (!buyRoast(el.dataset.id)) return; Sound.good(); notify("success"); keepScroll({ toast: first ? `🔥 Обжарочный цех построен! Бленд выбран.` : `🔥 Бленд сменили.` }); },
  "br-close-ask": () => { Sound.click(); keepScroll({ brClose: true }); },
  "br-close-x": () => { Sound.click(); keepScroll({ brClose: false }); },
  "br-close-yes": () => {
    if (!closeBranch(state.brSel)) return;
    Sound.click(); notify("warning"); window.scrollTo(0, 0);
    go({ screen: "network", toast: "🚪 Точка закрыта. Район свободен — открой там что-то новое." });
  },
  "mp-proj": () => { const p = nextProj(); if (!p || !buyProj()) return; Sound.good(); notify("success"); questEvent("upgrade", 1, { nosave: true }); keepScroll({ toast: `${p.icon} ${p.name} — загляни на сцену!` }); },
  "open-pt-ok": () => { Sound.click(); keepScroll({ openOk: state.netSel }); },
};
