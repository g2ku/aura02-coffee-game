// ============================================================
//  Aura02 Coffee — этап 24: реализм (помещения, чек открытия и окупаемость, владелец, требования РК)
//  Грузится после advice.js (index.html, tools/bot-lib.js). Конфиги — PREMISES, OWNER, COMPLIANCE в data.js.
// ============================================================

// ---------- Помещения ----------
const premiseOf = (id) => PREMISES.find((p) => p.id === id) || PREMISES[1]; // по умолчанию — стандартное 42 м²
const premiseSqm = (monthly, p = premiseOf(state.choices?.premise)) => Math.round(monthly / Math.max(1, p.area) / 100) * 100;
function premiseLine(p, monthly) {
  return `${p.area} м² · ~${moneyShort(premiseSqm(monthly, p))}/м² · ${p.power} · ${p.hood ? "вытяжка ✓" : "без вытяжки"} · договор ${p.lease} мес.`;
}

// ---------- Миграция этапа 24 ----------
function migrateReal24() {
  if (state.real24Ver === 1) return;
  state.real24Ver = 1;
  if (!PLAYING.includes(state.screen)) return;
  if (!state.choices?.premise) state.choices = { ...(state.choices || {}), premise: "std" };
  if (!(state.invested > 0)) {
    const spent = budget().spent;
    state.invested = Math.max(1_000_000, Math.round(spent || 4_000_000));
  }
  const o = state.owner || {};
  state.owner = { pay: o.pay ?? 0, fatigue: o.fatigue ?? 0, sickDays: o.sickDays ?? 0, offDay: o.offDay ?? -1 };
  const c = state.comp || { done: {}, fined: {}, due: {} };
  const done = { ...(c.done || {}) };
  if (state.dayNum > 10) {
    for (const it of COMPLIANCE) if (it.dueDay <= state.dayNum && !done[it.id]) done[it.id] = 1;
  }
  state.comp = { done, fined: { ...(c.fined || {}) }, due: { ...(c.due || {}) } };
}

// ---------- Чек открытия и окупаемость ----------
function openingBreakdown() {
  const sum = (keys) => keys.reduce((a, k) => { const o = chosen(k); return a + (o ? costUp(o) : 0); }, 0);
  const prem = premiseOf(state.choices?.premise);
  const loc = chosen("location");
  const lines = [
    { icon: "🏠", name: `Помещение (${prem.area} м²): депозит и ремонт`, v: sum(["location"]) },
    { icon: "⚙️", name: "Кофемашина, кофемолка и мебель", v: sum(["machine", "grinder", "furniture"]) },
    { icon: "📦", name: "Первый запас (зерно, молоко, стаканы, витрина)", v: sum(["beans", "milk", "cups", "pastry"]) },
    { icon: "📣", name: "Реклама открытия", v: sum(["promo"]) },
  ].filter((x) => x.v > 0 || x.icon === "🏠");
  const total = lines.reduce((s, x) => s + x.v, 0);
  const b = budget();
  const monthly = monthlyBills(1).total;
  const cushion3m = monthly * 3;
  const cushionMonths = monthly > 0 ? Math.max(0, b.left / monthly) : 0;
  const startCompCost = COMPLIANCE.filter((x) => x.fromDay <= 3).reduce((s, x) => s + compCost(x), 0);
  return { lines, total, cushion: b.left, monthly, cushion3m, cushionMonths, startCompCost, prem, loc };
}

function openingReceiptHtml() {
  const d = openingBreakdown();
  return `
    <div class="panel receipt">
      <div class="kv"><h3>🧾 Чек открытия</h3><b class="gold">${money(d.total)}</b></div>
      ${d.lines.map((x) => `<div class="kv"><span>${x.icon} ${x.name}</span><b>${money(x.v)}</b></div>`).join("")}
      <div class="kv total"><span>Подушка на счёте (запас на аренду и закупки)</span><b class="${d.cushion < d.monthly ? "neg" : "pos"}">${money(d.cushion)}</b></div>
      <p class="muted">Её хватит примерно на <b>${dec(d.cushionMonths)} мес.</b> платежей (на старте рекомендуется подушка на 3 месяца ≈ ${moneyShort(d.cushion3m)}). В первые 2 недели ещё потребуются разрешения и касса ≈ ${moneyShort(d.startCompCost)}.</p>
    </div>`;
}

function paybackStats() {
  const invested = Math.max(1_000_000, state.invested || budget().spent || 4_000_000);
  const closed = (state.reports || []).reduce((s, r) => s + statement(r).net, 0);
  const L = state.ledger || {};
  let cur = 0;
  if ((L.days || 0) > 0) {
    const op = (L.revenue || 0) + (L.tips || 0) + (L.offline || 0) + (L.branchRevenue || 0)
      - (L.cogs || 0) - (L.branchCogs || 0) - (L.unexpected || 0) - (L.events || 0)
      - (L.team || 0) - (L.style || 0) - (L.waste || 0) - (L.acq || 0) - (L.maint || 0) - (L.taxAccrued || 0);
    const bills = (monthlyBills().total + (typeof vatEstimate === "function" ? vatEstimate() : 0)) * (L.days / CONFIG.monthDays);
    cur = op - bills;
  }
  const returned = Math.round(closed + cur);
  const pct = clamp(Math.round(returned / invested * 100), 0, 100);
  const done = returned >= invested;
  const dailyPace = state.dayNum >= 5 ? returned / state.dayNum : 0;
  const daysLeft = !done && dailyPace > 500 ? Math.min(3650, Math.ceil((invested - returned) / dailyPace)) : null;
  const estDate = daysLeft ? dateText(state.dayNum + daysLeft) : "";
  return { invested, returned, pct, done, dailyPace, daysLeft, estDate };
}

function paybackStrip() {
  if (!(state.dayNum >= 1)) return "";
  const p = paybackStats();
  const note = p.done ? "окупилась ✓" : p.returned < 0 ? "пока в минусе" : p.daysLeft ? `~${p.daysLeft} дн. (${p.estDate})` : "темп копится";
  const bCls = !p.done && p.returned >= 0 ? ' class="warn"' : "";
  return `
    <button class="pay-strip payback-strip ${p.returned < 0 ? "short" : ""}" data-action="open-finance" aria-label="Окупаемость вложений ${p.pct}%">
      <span class="pay-top"><span>💎 Окупаемость вложений</span><b${bCls}>${p.done ? "100% ✓" : `${p.pct}%`} · ${note}</b></span>
      <span class="meter thin"><i style="width:${p.pct}%"></i></span>
      <small>вложено ${moneyShort(p.invested)} · возвращено ${p.returned >= 0 ? moneyShort(p.returned) : "0 ₸ (итог " + moneyShort(p.returned) + ")"}</small>
    </button>`;
}

// ---------- Владелец: зарплата, усталость, подмена, болезнь ----------
const ownerState = () => ({ pay: 0, fatigue: 0, sickDays: 0, offDay: -1, ...(state.owner || {}) });
const ownerOffToday = (d = state.dayNum + 1) => ownerState().offDay === d;

function ownerQualityMod() {
  const o = ownerState();
  if (o.sickDays > 0) return -8;
  if (o.fatigue >= OWNER.burnoutAt) return -6;
  if (o.fatigue >= OWNER.tiredAt) return -3;
  return 0;
}

function ownerCapMul() {
  const o = ownerState();
  if (!ownerWorks() || ownerOffToday()) return 1;
  if (o.sickDays > 0) return 0.72;
  if (o.fatigue >= OWNER.burnoutAt) return 0.85;
  return 1;
}

function ownerEventWeightMul(type) {
  const o = ownerState();
  if (o.fatigue < OWNER.burnoutAt && o.sickDays <= 0) return 1;
  return type === "good" ? 0.55 : type === "bad" ? 1.25 : 1;
}

function ownerDailyTick(dayNum, load) {
  const o = { ...ownerState() };
  const works = ownerWorks() && o.offDay !== dayNum;
  if (o.offDay === dayNum) {
    o.fatigue = Math.max(0, o.fatigue - OWNER.restDrop);
  } else {
    const [a, b] = works ? OWNER.workFatigue : OWNER.mgrFatigue;
    const base = rand(a, b) * clamp(0.6 + load * 0.55, 0.5, 1.35);
    const stress = o.pay <= 0 ? OWNER.noPayStress : 0;
    const teamSave = typeof baristaFx === "function" ? clamp(baristaFx("ownerFatiguePct") / 100, -0.5, 0) : 0;
    o.fatigue = Math.round(clamp(o.fatigue + (base + stress) * (1 + teamSave), 0, 100));
  }
  const events = [];
  if (o.sickDays > 0) {
    o.sickDays--;
    if (o.sickDays === 0) events.push("🩺 Самочувствие пришло в норму — ты снова в строю.");
  } else if (o.fatigue >= 75 && o.offDay !== dayNum && roll(OWNER.sickChance)) {
    o.sickDays = OWNER.sickDays;
    events.push(`🤒 Выгорание и усталость (${o.fatigue}/100) — ты приболел на ${daysWord(OWNER.sickDays)}.`);
  }
  state.owner = o;
  return events;
}

function ownerSetPay(amt) {
  if (!OWNER.salaries.includes(amt)) return false;
  state.owner = { ...ownerState(), pay: amt };
  return true;
}

function ownerTakeRest() {
  const d = state.dayNum + 1;
  const o = ownerState();
  if (o.offDay === d) return false;
  state.owner = { ...o, offDay: d, fatigue: Math.max(0, o.fatigue - 10) };
  if (ownerWorks()) {
    state.effects = [...state.effects, { kind: "capacity", value: -25, daysLeft: 1, source: "owner_off", icon: "🛌", title: "Твой выходной" }];
  }
  return true;
}

function ownerHireSub() {
  const d = state.dayNum + 1;
  const o = ownerState();
  if (o.offDay === d || state.cash < OWNER.subCost) return false;
  state.cash -= OWNER.subCost;
  state.ledger = { ...state.ledger, team: (state.ledger.team || 0) + OWNER.subCost };
  state.owner = { ...o, offDay: d, fatigue: Math.max(0, o.fatigue - OWNER.subDrop), sickDays: 0 };
  return true;
}

function ownerCard() {
  const o = ownerState(), works = ownerWorks(), off = ownerOffToday();
  const status = o.sickDays > 0 ? `🤒 Болеет (ещё ${daysWord(o.sickDays)})` : off ? "🛌 Выходной на завтра" : o.fatigue >= OWNER.burnoutAt ? "🔥 Выгорание" : o.fatigue >= OWNER.tiredAt ? "😮‍💨 Усталость" : "🙂 Бодрый настрой";
  const fxNote = o.sickDays > 0 ? "качество −8" + (works ? ", скорость −28%" : "") : o.fatigue >= OWNER.burnoutAt ? "качество −6, меньше хороших событий" + (works ? ", скорость −15%" : "") : o.fatigue >= OWNER.tiredAt ? "качество −3" : "без штрафов";
  return `
    <div class="panel owner-card">
      <div class="kv"><span><b>☕ ${esc(state.name || "Владелец")} (ты)</b> · ${works ? "за стойкой" : "управляешь"}</span><b class="${o.fatigue >= OWNER.tiredAt || o.sickDays > 0 ? "neg" : ""}">${status}</b></div>
      <div class="kv"><span class="muted">Усталость (${fxNote})</span><b>${o.fatigue}/100</b></div>
      <span class="meter ${o.fatigue >= OWNER.tiredAt ? "low" : ""}"><i style="width:${o.fatigue}%"></i></span>
      <p class="muted" style="margin-top:8px">Твоя зарплата в месяц${o.pay === 0 ? " (0 ₸ усиливает стресс)" : ""}:</p>
      <div class="seg" role="radiogroup" aria-label="Зарплата владельца">
        ${OWNER.salaries.map((v) => `<button class="${o.pay === v ? "on" : ""}" role="radio" aria-checked="${o.pay === v}" data-action="owner-pay" data-v="${v}">${v === 0 ? "0 ₸" : moneyShort(v).replace("\u00a0₸", "")}</button>`).join("")}
      </div>
      <div class="row wrap" style="margin-top:8px">
        <button class="btn small ghost" data-action="owner-rest" ${off ? 'disabled data-why="Уже назначен выходной"' : ""}>🛌 Взять выходной${works ? " (−25% скорости)" : ""}</button>
        <button class="btn small ghost" data-action="owner-sub" ${off ? 'disabled data-why="На завтра уже подмена"' : state.cash < OWNER.subCost ? `disabled data-why="Не хватает ${money(OWNER.subCost - state.cash)}"` : ""}>🔄 Подмена на день · ${money(OWNER.subCost)}</button>
      </div>
    </div>`;
}

function ownerAlertCard() {
  const o = ownerState();
  if (o.offDay === state.dayNum + 1 || (o.fatigue < OWNER.warnAt && o.sickDays <= 0)) return "";
  return `
    <div class="panel why">
      <h3>${o.sickDays > 0 ? "🤒 Ты заболел — нужна передышка" : "😮‍💨 Усталость владельца " + o.fatigue + "/100"}</h3>
      <p class="muted">${o.sickDays > 0 ? "Качество кофе упало. Вызови подмену на день или отдохни." : "При выгорании падает качество и чаще случаются проблемы. Загляни в «Команду»."}</p>
      <div class="row wrap">
        <button class="btn small primary" data-action="owner-sub" ${state.cash < OWNER.subCost ? "disabled" : ""}>🔄 Подмена · ${money(OWNER.subCost)}</button>
        <button class="btn small ghost" data-action="open-team">👥 В команду</button>
      </div>
    </div>`;
}

// ---------- Требования и проверки РК ----------
const compState = () => state.comp || { done: {}, fined: {}, due: {} };
const compCost = (it) => it.cost + (it.perStaff ? it.perStaff * hiredCount() : 0);
const compDueAt = (it, c = compState()) => c.due?.[it.id] || it.dueDay;

function compActiveList(day = state.dayNum + 1) {
  const c = compState();
  return COMPLIANCE.filter((it) => {
    if (day < it.fromDay) return false;
    const doneAt = c.done?.[it.id];
    if (!doneAt) return true;
    return !!(it.renew && day >= doneAt + it.renew);
  });
}

function compUrgentList(day = state.dayNum + 1) {
  const c = compState();
  return compActiveList(day).filter((it) => compDueAt(it, c) - day <= 3);
}

function compPassBonus() {
  const active = compActiveList(state.dayNum + 1);
  if (!active.length) return 15;
  const c = compState();
  if (active.some((it) => compDueAt(it, c) < state.dayNum + 1)) return -25;
  return 0;
}

function compCheckDeadlines(dayNum) {
  const c = compState();
  const due = { ...(c.due || {}) }, fined = { ...(c.fined || {}) };
  let totalFine = 0;
  const list = [], events = [];
  for (const it of compActiveList(dayNum)) {
    const dl = due[it.id] || it.dueDay;
    if (dayNum > dl) {
      totalFine += it.fine;
      fined[it.id] = (fined[it.id] || 0) + 1;
      due[it.id] = dayNum + 14;
      list.push([`${it.icon} Штраф: ${it.name}`, it.fine]);
      events.push(`⚖️ Просрочка «${it.name}» — штраф ${money(it.fine)}. Срок продлён на 14 дн.`);
    }
  }
  state.comp = { ...c, due, fined };
  return { totalFine, list, events };
}

function doCompliance(id) {
  const it = COMPLIANCE.find((x) => x.id === id);
  if (!it) return false;
  const cost = compCost(it);
  if (state.cash < cost) return false;
  const c = compState();
  const nextDue = it.renew ? state.dayNum + 1 + it.renew : c.due?.[it.id];
  state.cash -= cost;
  state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + cost };
  state.comp = {
    ...c,
    done: { ...(c.done || {}), [it.id]: Math.max(1, state.dayNum + 1) },
    due: nextDue ? { ...(c.due || {}), [it.id]: nextDue } : (c.due || {}),
  };
  addXp(12, { nosave: true });
  return true;
}

function compPanel() {
  const d = state.dayNum + 1, c = compState();
  const items = COMPLIANCE.filter((it) => d >= it.fromDay || c.done?.[it.id]);
  const active = compActiveList(d);
  return `
    <div class="panel">
      <div class="kv"><h3>⚖️ Требования и проверки</h3><b class="${active.length ? "muted" : "pos"}">${active.length ? `нужно ${active.length}` : "всё чисто ✓"}</b></div>
      <p class="muted">Реальные документы перед открытием и проверками: если просрочить, инспекция выпишет штраф, а при всех закрытых делах проверка проходит легче.</p>
      ${items.map((it) => {
        const isOpen = active.some((x) => x.id === it.id);
        const dl = compDueAt(it, c), left = dl - d, cost = compCost(it);
        if (!isOpen) return `<div class="kv"><span>${it.icon} ${it.name}</span><b class="pos">✓ готово</b></div>`;
        return `
          <div class="up">
            <div class="kv"><span><b class="wrap">${it.icon} ${it.name}</b></span><b class="${left <= 3 ? "neg" : "muted"}">${left <= 0 ? "срок горит!" : `до дня ${dl} (${daysWord(left)})`}</b></div>
            <p class="muted">${it.desc} Штраф за просрочку: ${money(it.fine)}.</p>
            <button class="btn small ${left <= 3 ? "primary" : "ghost"}" data-action="comp-do" data-id="${it.id}" ${state.cash < cost ? `disabled data-why="Не хватает ${money(cost - state.cash)}"` : ""}>Оформить · ${money(cost)}</button>
          </div>`;
      }).join("")}
    </div>`;
}

function compAlertCard() {
  const urg = compUrgentList(state.dayNum + 1);
  if (!urg.length) return "";
  const it = urg[0], dl = compDueAt(it), left = dl - (state.dayNum + 1), cost = compCost(it);
  return `
    <div class="panel why">
      <h3>${it.icon} ${left <= 0 ? "Срочно: " : "Скоро срок: "}${it.name}</h3>
      <p class="muted">${it.desc} Осталось ${daysWord(Math.max(0, left))} (до дня ${dl}), иначе штраф ${money(it.fine)}.</p>
      <div class="row wrap">
        <button class="btn small primary" data-action="comp-do" data-id="${it.id}" ${state.cash < cost ? "disabled" : ""}>Оформить · ${money(cost)}</button>
        <button class="btn small ghost" data-action="open-finance">⚖️ Все дела</button>
      </div>
    </div>`;
}

const realActions = {
  "owner-pay": (el) => { if (ownerSetPay(+el.dataset.v)) { Sound.click(); keepScroll({ toast: `☕ Твоя зарплата: ${money(+el.dataset.v)}/мес.` }); } },
  "owner-rest": () => { if (ownerTakeRest()) { Sound.good(); keepScroll({ toast: "🛌 Выходной назначен на завтра — усталость снизится." }); } },
  "owner-sub": () => { if (ownerHireSub()) { Sound.good(); keepScroll({ toast: `🔄 Подмена на завтра за ${money(OWNER.subCost)} — отдохнёшь и восстановишься.` }); } },
  "comp-do": (el) => {
    const it = COMPLIANCE.find((x) => x.id === el.dataset.id);
    if (!it || !doCompliance(it.id)) return;
    Sound.good(); notify("success");
    keepScroll({ toast: `✅ ${it.icon} «${it.name}» оформлено!` });
  },
};
