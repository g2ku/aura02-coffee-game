// ============================================================
//  Aura02 Coffee — реальные расходы и рычаги (этап 16): склад и списания, эквайринг, износ оборудования,
//  прибавки бариста, индексация аренды и переезд, копилка на налог, НДС, коммуналка по сезонам.
//  Грузится после econ.js. Числа — COSTS в data.js.
//  Деньги: всё, кроме платежей месяца и НДС, списывается в тот же день и пишется в state.ledger (waste, acq, maint),
//  поэтому отчёт месяца сходится с кассой. Склад оплачивается «по факту»: использованное — в себестоимости, пропавшее — в списаниях.
// ============================================================

// Старые сохранения: расходы этапа 16 включаются с этого дня; прибавка и индексация — не раньше чем через полный срок
function migrateOps() {
  if (state.opsVer === 1 || !PLAYING.includes(state.screen)) return;
  const f = freshOps();
  Object.assign(state, f, { opsVer: 1, nextRaise: state.dayNum + COSTS.raise.every, nextIndex: state.dayNum + COSTS.index.every });
}

// ---------- Оплаты: эквайринг и акция Kaspi QR ----------
const payMix = (promo = state.kaspi) => (promo ? COSTS.pay.promo : COSTS.pay.normal);
const feeRate = (promo = state.kaspi) => payMix(promo).card * COSTS.pay.cardFee + payMix(promo).qr * COSTS.pay.qrFee;
const kaspiPrice = (promo = state.kaspi) => 1 - (promo ? payMix(true).qr * COSTS.pay.promoDiscount : 0); // средняя скидка на чек
const kaspiTraffic = () => (state.kaspi ? COSTS.pay.promoTraffic : 0);
// Комиссия с денег, полученных за стойкой во время дня (тапы): списываем сразу
function payFee(rev) {
  const fee = Math.max(0, rev) * feeRate();
  state.cash -= fee;
  state.ledger.acq = (state.ledger.acq || 0) + fee;
  return fee;
}

// ---------- Коммуналка по сезонам ----------
// day — любой день месяца, за который платим
function utilityMul(day = state.dayNum + 1) {
  const mid = Math.max(1, Math.ceil(Math.max(1, day) / CONFIG.monthDays) * CONFIG.monthDays - CONFIG.monthDays / 2);
  const k = seasonId(mid);
  let m = COSTS.utilitiesCity[curCity().id]?.[k] ?? COSTS.utilities[k];
  if (m > 1) m = 1 + (m - 1) * (1 - Math.min(1, upFx("heatSave")));
  return { mul: m, season: SEASONS[k] };
}

// ---------- Прибавки: опытный бариста дороже, но быстрее и лучше ----------
const teamPay = () => ((state.team || []).length ? state.team.reduce((s, m) => s + (m.pay || 0), 0) / state.team.length : 0); // средняя прибавка, %
const payMul = () => 1 + teamPay() / 100;
const expSteps = () => teamPay() / COSTS.raise.full;
const raiseTarget = () => (state.team || []).find((m) => m.name === state.raiseWho) || state.team?.[0];
// Раз в полгода — просьба о прибавке, раз в год — индексация аренды
function opsEvent() {
  if (state.nextIndex && state.dayNum >= state.nextIndex) {
    state.nextIndex = state.dayNum + COSTS.index.every;
    state.rentOffer = randInt(COSTS.index.from, COSTS.index.to);
    return EVENTS.find((e) => e.id === "rent_index");
  }
  if (state.nextRaise && state.dayNum >= state.nextRaise) {
    state.nextRaise = state.dayNum + COSTS.raise.every;
    const m = [...(state.team || [])].sort((a, b) => (a.pay || 0) - (b.pay || 0) || a.mood - b.mood)[0];
    if (m) { state.raiseWho = m.name; return EVENTS.find((e) => e.id === "raise"); }
  }
  return null;
}
// Тексты событий этапа 16
function opsEventView(e) {
  if (e.id === "raise") {
    const m = raiseTarget();
    if (!m) return e;
    const per = monthlyBills().salaries / Math.max(1, state.team.length) / payMul();
    const add = (p) => money(Math.round(per * p / 100 * (1 + COSTS.payrollTax) / 1000) * 1000);
    const hints = [
      `≈ +${add(COSTS.raise.full)} в месяц · настроение +${COSTS.raise.mood}, быстрее и качественнее`,
      `≈ +${add(COSTS.raise.half)} в месяц · настроение не меняется`,
      `Бесплатно · настроение ${COSTS.raise.refuseMood}, риск ухода ${COSTS.raise.quit}%`,
    ];
    return { ...e, title: `${m.name} просит прибавку`, text: `«Я тут уже давно, цены растут. Можно прибавку?» ${moodFace(m.mood)}`, choices: e.choices.map((c, i) => ({ ...c, hint: hints[i] })) };
  }
  if (e.id === "rent_index") {
    const p = state.rentOffer, rent = monthlyBills().rent;
    const hints = [
      `🎲 Шанс сбить повышение вдвое: ${bargainChance()}%`,
      `+${money(Math.round(rent * p / 100 / 1000) * 1000)} в месяц`,
      "Аренда вырастет, а переехать можно в «Финансах»",
    ];
    return { ...e, text: `Год прошёл: с этого месяца аренда +${p}% на всех точках.`, choices: e.choices.map((c, i) => ({ ...c, hint: hints[i] })) };
  }
  return null;
}
// Решение по событиям этапа 16: возвращает { team, rentPct, lines }
function opsChoice(c) {
  const lines = [];
  let team = state.team, rentPct = state.rentPct || 0;
  if (c.raise) {
    const m = raiseTarget();
    if (m) {
      if (c.raise === "no") {
        if (roll(COSTS.raise.quit)) {
          const used = new Set(team.map((x) => x.name));
          const free = STAFF_NAMES.filter((n) => !used.has(n));
          const name = free[randInt(0, free.length - 1)] || "Новичок";
          team = team.map((x) => (x === m ? { name, mood: 60 } : x));
          lines.push(`<span class="neg">👋 ${m.name} ушёл(ла). На замену вышел(а) ${name} — без опыта.</span>`);
        } else {
          team = team.map((x) => (x === m ? { ...x, mood: Math.max(0, x.mood + COSTS.raise.refuseMood) } : x));
          lines.push(`${m.name} остаётся, но обиделся(ась) ${moodFace(m.mood + COSTS.raise.refuseMood)}`);
        }
      } else {
        const p = COSTS.raise[c.raise];
        team = team.map((x) => (x === m ? { ...x, pay: (x.pay || 0) + p, mood: Math.min(100, x.mood + (c.raise === "full" ? COSTS.raise.mood : 0)) } : x));
        lines.push(`💵 Зарплата ${m.name} +${p}%`);
      }
    }
  }
  if (c.rent) {
    let p = state.rentOffer;
    if (c.rent === "talk") {
      const ok = roll(bargainChance());
      if (ok) p = Math.round(p / 2);
      notify(ok ? "success" : "error");
      lines.push(ok ? "🗣️ Договорились на половину повышения." : "🗣️ Не уступили.");
    }
    rentPct += p;
    state.branches = branchList().map((b) => ({ ...b, rentPct: (b.rentPct || 0) + p }));
    lines.push(`<span class="neg">🏠 Аренда +${p}%</span>`);
    if (c.rent === "move") lines.push("🚚 Другие помещения — в «Финансах», раздел «Помещение».");
  }
  return { team, rentPct, lines };
}

// ---------- Переезд главной точки ----------
const moveOptions = () => SETUP_STEPS[0].groups[0].options.filter((o) => o.id !== mainDistId() && !branchList().some((b) => b.locId === o.id));
const moveCost = (o) => Math.round((costUp(o) * COSTS.move.costMul + COSTS.move.fee) / 10_000) * 10_000;
function moveMain(id) {
  const o = moveOptions().find((x) => x.id === id);
  if (!o || moveCost(o) > state.cash) return false;
  const cost = moveCost(o);
  state.cash -= cost;
  state.ledger = { ...state.ledger, upgrades: state.ledger.upgrades + cost };
  state.choices = { ...state.choices, location: id };
  state.rentPct = 0;
  state.pop = Math.max(15, state.pop * COSTS.move.popKeep);
  state.moveSel = "";
  state.toast = `🚚 Переехали: «${o.name}». Часть постоянных гостей придётся набирать заново.`;
  return true;
}

// ---------- Склад: молоко и выпечка ----------
const stockSum = (list) => list.reduce((s, b) => s + b.q, 0);
const useAvg = (kind) => { const a = state.stock.use[kind]; return a.length >= COSTS.stock.minHistory ? a.reduce((x, y) => x + y, 0) / a.length : null; };
const milkPerCup = (s) => s.mix.reduce((a, x) => a + x.share * (MENU_ITEMS.find((i) => i.id === x.id)?.ml || 0), 0) / 1000; // литров на чашку в среднем
const milkShare = (s) => s.mix.reduce((a, x) => a + (MENU_ITEMS.find((i) => i.id === x.id)?.ml > 0 ? x.share : 0), 0);
const milkLitreCost = () => costCup(chosen("milk") || {}) / ECON.milkDose * 1000 * cupEcon();
const pastryUnitCost = (s = shopStats()) => s.pastry.cost * (1 - bonus("economy") / 100);
// Заказ «как обычно»: на сколько хватит среднего расхода за неделю, минус то, что уже лежит
const usualTarget = (kind) => {
  const avg = useAvg(kind), C = COSTS.stock;
  return avg == null ? null : Math.ceil(kind === "milk" ? avg * C.milkEvery * C.milkMargin : avg * C.pastryMargin);
};
const usualOrder = (kind) => (usualTarget(kind) == null ? null : Math.max(0, Math.ceil(usualTarget(kind) - stockSum(state.stock[kind]))));
// Утро: поставка. Возвращает, сколько есть на день (Infinity — склад ещё не считаем: нет истории продаж)
function stockMorning(d) {
  const S = state.stock, C = COSTS.stock, out = {};
  for (const kind of ["milk", "pastry"]) {
    if (useAvg(kind) == null) { out[kind] = Infinity; continue; }
    const manual = state.order[kind];
    const due = kind === "pastry" || d - S.milkDay >= C.milkEvery || (manual == null && !stockSum(S.milk));
    if (due) {
      const q = manual ?? usualOrder(kind);
      if (q > 0) S[kind] = [...S[kind], { q, exp: d + (kind === "milk" ? C.milkLife : C.pastryLife) - 1 }];
      if (kind === "milk") S.milkDay = d;
    }
    out[kind] = stockSum(S[kind]);
  }
  return out;
}
// Вечер: списываем израсходованное (сначала старое) и просроченное. use: { milkNeed, milkUsed, pastryNeed, pastryUsed }
function stockEvening(d, use) {
  const S = state.stock;
  const unit = { milk: milkLitreCost(), pastry: pastryUnitCost() };
  const last = { day: d, milk: 0, pastry: 0, waste: 0, out: use.out || {} };
  for (const kind of ["milk", "pastry"]) {
    let left = use[kind + "Used"];
    const rest = [];
    for (const b of S[kind]) {
      const take = Math.min(b.q, left);
      left -= take;
      const q = b.q - take;
      if (q <= 0.001) continue;
      if (b.exp <= d) last[kind] += q;
      else rest.push({ q, exp: b.exp });
    }
    S[kind] = rest;
    if (use[kind + "Need"] > 0) S.use[kind] = [...S.use[kind], use[kind + "Need"]].slice(-COSTS.stock.history);
    last.waste += last[kind] * unit[kind];
  }
  S.last = last;
  return last.waste;
}

// ---------- Износ оборудования ----------
const wearItems = () => Object.entries(COSTS.wear.items);
const serviceCost = (id) => Math.round(COSTS.wear.items[id].service * diff().costs / 1000) * 1000;
const repairCost = (id) => Math.round(COSTS.wear.items[id].repair * diff().costs / 1000) * 1000;
function addMaint(v) { state.ledger.maint = (state.ledger.maint || 0) + v; }
// Плановое ТО кнопкой
function serviceNow(id) {
  const cost = serviceCost(id);
  if (!state.wear[id] || state.cash < cost) return false;
  state.cash -= cost;
  addMaint(cost);
  state.wear = { ...state.wear, [id]: 0 };
  return true;
}
// Утро: не сломалось ли что-то изношенное. Возвращает { cap — множитель мощности, cost, events }
function wearMorning() {
  const W = COSTS.wear;
  const out = { cap: 1, cost: 0, events: [] };
  if (state.dayNum + 1 <= (state.graceUntil || 0)) return out; // первый месяц без поломок
  for (const [id, it] of wearItems()) {
    const w = state.wear[id] || 0;
    if (w < W.risk || !roll((w - W.risk) / (100 - W.risk) * W.riskMax * 100)) continue;
    const cost = repairCost(id);
    out.cost += cost;
    out.cap = Math.min(out.cap, id === "machine" ? W.brokenCap : W.grinderCap);
    out.events.push(`🔧 ${it.name} сломалась от износа! Ремонт ${money(cost)}, работаем вполсилы.`);
    state.wear = { ...state.wear, [id]: 0 };
  }
  return out;
}
// Вечер: чашки изнашивают технику; мастер по графику приходит сам, если включено
function wearEvening(cups) {
  let cost = 0;
  const events = [];
  const wear = { ...state.wear };
  for (const [id, it] of wearItems()) {
    wear[id] = Math.min(100, (wear[id] || 0) + cups / it.life * 100);
    if (state.autoTo && wear[id] >= COSTS.wear.autoAt) {
      cost += serviceCost(id);
      wear[id] = 0;
      events.push(`🛠️ Плановое ТО: ${it.name.toLowerCase()} — ${money(serviceCost(id))}.`);
    }
  }
  state.wear = wear;
  return { cost, events };
}

// ---------- Налоги: копилка и НДС ----------
// Выручка сети за последний год (месяцы из отчётов + идущий месяц)
const yearRevenue = () => (state.reports || []).slice(-11).reduce((s, r) => s + r.revenue + (r.branchRevenue || 0), 0) + state.ledger.revenue + (state.ledger.branchRevenue || 0);
const vatOn = (startDay) => !!state.vatDay && startDay >= state.vatDay && !diff().noVat;
// НДС за месяц: платим с наценки (закупочный НДС идёт в зачёт)
const vatFor = (L) => (vatOn(L.startDay) ? Math.round(COSTS.vat.rate / (1 + COSTS.vat.rate) * Math.max(0, L.revenue + (L.branchRevenue || 0) - L.cogs - (L.branchCogs || 0))) : 0);
// Сколько НДС спишется в конце идущего месяца (по темпу уже отработанных дней)
const vatEstimate = () => (state.ledger.days ? Math.round(vatFor(state.ledger) / state.ledger.days * CONFIG.monthDays) : 0);
// После отчёта месяца: перешли порог — предупреждаем и даём время
function vatCheck() {
  if (state.vatDay || diff().noVat || pointCount() < COSTS.vat.minPoints || yearRevenue() < COSTS.vat.threshold) return "";
  state.vatDay = state.dayNum + 1 + COSTS.vat.notice;
  return `🧾 Выручка сети за год перешла ${money(COSTS.vat.threshold)} — с дня ${state.vatDay} сеть платит НДС ${COSTS.vat.rate * 100}% с наценки. Есть месяц, чтобы проверить цены и закупки.`;
}
// Копилка на налог по настройке «откладывать каждый день»
function autoReserve(tax) {
  const put = Math.floor(Math.min(tax * state.taxAuto, Math.max(0, state.cash)));
  if (put > 0) moveReserve(put);
}
const taxShortNow = () => Math.max(0, state.taxOwed - state.taxReserve);
const taxWarnText = () => (daysToTax() <= COSTS.taxWarn && taxShortNow() > 0
  ? `⏰ Налог через ${daysWord(daysToTax())}, в копилке не хватает ${money(taxShortNow())}. Иначе — пеня 20%.` : "");

// ---------- Экраны ----------
const qtyText = (kind, q) => (kind === "milk" ? `${Math.round(q)} л` : `${Math.round(q)} шт`);
function stockCard(kind, title) {
  const manual = state.order[kind], usual = usualOrder(kind), avg = useAvg(kind), target = usualTarget(kind);
  const step = kind === "milk" ? COSTS.stock.milkStep : COSTS.stock.pastryStep;
  const last = state.stock.last, have = stockSum(state.stock[kind]);
  const shown = manual ?? usual ?? target ?? 0; // что привезут: свой заказ или «как обычно»
  const cap = Math.max(target || 0, have, 1);
  const unit = kind === "milk" ? "л" : "шт";
  return `
    <div class="up">
      <div class="stock-top"><b>${title}</b><span class="muted">${manual == null ? "заказ как обычно" : "свой заказ"}</span></div>
      <div class="stepper wide" role="group" aria-label="Заказ: ${title}">
        <button class="pm" data-action="order-step" data-id="${kind}" data-v="${-step}" aria-label="Меньше на ${qtyText(kind, step)}" ${shown <= 0 ? "disabled" : ""}>−</button>
        <b>${Math.round(shown)} ${unit}</b>
        <button class="pm" data-action="order-step" data-id="${kind}" data-v="${step}" aria-label="Больше на ${qtyText(kind, step)}">+</button>
      </div>
      <div class="gauge" role="img" aria-label="На складе ${qtyText(kind, have)}${target ? ` из ~${qtyText(kind, target)}` : ""}"><i style="width:${clamp(have / cap * 100, 0, 100)}%"></i></div>
      <div class="gauge-cap"><span>на складе ${qtyText(kind, have)}${target ? ` из ~${Math.round(target)}` : ""}</span><span>расход в день: ${avg == null ? "ещё считаем" : qtyText(kind, avg)}</span></div>
      <p class="muted">${kind === "milk" ? `Поставка раз в ${COSTS.stock.milkEvery} дня, годно ${COSTS.stock.milkLife} дня.` : "Свежая каждое утро, вечером пропадает."}${manual == null && usual != null ? ` Привезут ${qtyText(kind, usual)} (с учётом остатка).` : ""}</p>
      ${last && last[kind] >= 0.5 ? `<p class="muted">Вчера списали ${qtyText(kind, last[kind])}.</p>` : ""}
      ${last?.out?.[kind] ? `<p class="note bad">Вчера не хватило — увеличь заказ.</p>` : ""}
      <button class="btn small ${manual == null ? "ghost" : "primary"}" data-action="order-usual" data-id="${kind}" ${manual == null ? 'disabled data-why="Уже как обычно — по продажам прошлой недели"' : ""}>Как обычно</button>
    </div>`;
}
function wearCard(id, it) {
  const w = Math.round(state.wear[id] || 0), cost = serviceCost(id);
  const bad = w >= COSTS.wear.risk;
  return `
    <div class="up">
      <div class="kv"><span><b>${it.icon} ${it.name}</b></span><b class="${bad ? "neg" : ""}">износ ${w}%</b></div>
      <div class="gauge ${bad ? "hot" : ""}" role="img" aria-label="Износ ${w}%, поломки после ${COSTS.wear.risk}%"><i style="width:${w}%"></i><b class="mark" style="left:${COSTS.wear.risk}%"></b></div>
      <div class="gauge-cap"><span>${bad ? "Может сломаться в любой день" : `черта ${COSTS.wear.risk}% — дальше поломки`}</span><span>ремонт ${money(repairCost(id))}</span></div>
      <button class="btn small ${bad ? "primary" : "ghost"}" data-action="service" data-id="${id}" ${!w ? 'disabled data-why="Техника как новая"' : state.cash < cost ? `disabled data-why="Не хватает ${money(cost - state.cash)}"` : ""}>🛠️ Сделать ТО · ${money(cost)}</button>
    </div>`;
}
const opsScreens = {
  supply() {
    const s = shopStats();
    return `
      <section class="screen">
        <p class="step">Склад и оборудование</p>
        <h2>Закупки и техника</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="group">
          <h3>📦 Склад главной точки</h3>
          <p class="muted">Лишнее пропадает — это «Списания» в отчёте. Мало — гости уходят.</p>
          ${stockCard("milk", "🥛 Молоко")}
          ${s.pastry.rate > 0 ? stockCard("pastry", "🥐 Выпечка") : ""}
        </div>
        <div class="group">
          <h3>🛠️ Оборудование</h3>
          ${wearItems().map(([id, it]) => wearCard(id, it)).join("")}
          <div class="kv"><span>Мастер по графику<br/><span class="muted">приходит при износе ${COSTS.wear.autoAt}%</span></span><button class="switch ${state.autoTo ? "on" : ""}" data-action="auto-to" role="switch" aria-checked="${!!state.autoTo}" aria-label="Мастер по графику"><i></i></button></div>
        </div>
        <div class="panel">
          <h3>💳 Эквайринг</h3>
          <div class="kv"><span>Безналичные оплаты</span><b>${Math.round((1 - payMix().cash) * 100)}%</b></div>
          <div class="kv"><span>Комиссия банка от выручки</span><b>${(feeRate() * 100).toFixed(2).replace(".", ",")}%</b></div>
          <p class="muted">Акция «скидка ${COSTS.pay.promoDiscount * 100}% за Kaspi QR»: комиссия ${(feeRate(true) * 100).toFixed(2).replace(".", ",")}% вместо ${(feeRate(false) * 100).toFixed(2).replace(".", ",")}%, гостей +${COSTS.pay.promoTraffic}%, но средний чек −${((1 - kaspiPrice(true)) * 100).toFixed(0)}%.</p>
          <div class="kv"><span>Акция Kaspi QR</span><button class="switch ${state.kaspi ? "on" : ""}" data-action="kaspi" role="switch" aria-checked="${!!state.kaspi}" aria-label="Акция Kaspi QR"><i></i></button></div>
        </div>
      </section>
      ${bar(backBtn())}`;
  },
};

// Панели в «Финансах»: копилка по дням, НДС, помещение
function opsFinancePanels() {
  const rev = yearRevenue(), pct = clamp(rev / COSTS.vat.threshold * 100, 0, 100);
  const u = utilityMul();
  const vatText = diff().noVat ? "На лёгкой сложности НДС нет."
    : state.vatDay ? (vatOn(state.ledger.startDay) ? `Сеть платит НДС ${COSTS.vat.rate * 100}% с наценки — раз в месяц.` : `НДС начнётся с дня ${state.vatDay}.`)
    : `Платить придётся, когда выручка за год перейдёт порог и точек будет хотя бы ${COSTS.vat.minPoints}.`;
  return `
    <div class="panel">
      <h3>🧾 НДС: порог для сети</h3>
      <div class="kv"><span>Выручка за год</span><b>${money(rev)}</b></div>
      <div class="meter big"><i style="width:${pct}%"></i></div>
      <div class="kv"><span class="muted">Порог ${money(COSTS.vat.threshold)}</span><b>${Math.round(pct)}%</b></div>
      <p class="muted">${vatText}</p>
      ${vatEstimate() ? `<div class="kv"><span>НДС в конце этого месяца ≈</span><b class="neg">${money(vatEstimate())}</b></div>` : ""}
    </div>
    <div class="panel">
      <h3>🏠 Помещение</h3>
      <div class="kv"><span>Аренда главной${state.rentPct ? ` (подорожала на ${state.rentPct}%)` : ""}</span><b>${money(monthlyBills().rent)}</b></div>
      <div class="kv"><span class="muted">Индексация аренды через</span><b class="muted">${daysWord(Math.max(0, state.nextIndex - state.dayNum))}</b></div>
      <div class="kv"><span>💡 Коммуналка: ${u.season.icon} ${u.season.name.toLowerCase()}</span><b>×${u.mul.toFixed(2).replace(".", ",")}</b></div>
      <p class="muted">Зимой дорожает отопление — поможет «Утеплить помещение» в «Развитии». Слишком дорогую аренду можно сменить переездом; убыточный филиал — закрыть на его странице.</p>
      ${moveOptions().map((o) => `
        <div class="up">
          <div class="kv"><span><b>${o.name}</b></span></div>
          <div class="kv"><span class="muted">Аренда ${money(costMonth(o))}/мес · гостей ~${o.fx.traffic}</span></div>
          ${state.moveSel === o.id
            ? `<p class="muted">Переезд ${money(moveCost(o))}, постоянных гостей останется около ${Math.round(COSTS.move.popKeep * 100)}%.</p>
               <div class="row wrap"><button class="btn small primary" data-action="move-yes" data-id="${o.id}" ${state.cash < moveCost(o) ? "disabled" : ""}>Переехать</button><button class="btn small ghost" data-action="move-ask" data-id="">Нет</button></div>`
            : `<button class="btn small ghost" data-action="move-ask" data-id="${o.id}">🚚 Переезд · ${money(moveCost(o))}</button>`}
        </div>`).join("")}
    </div>`;
}

const opsActions = {
  "open-supply": () => { window.scrollTo(0, 0); go({ screen: "supply", toast: "" }); },
  "order-step": (el) => {
    const kind = el.dataset.id;
    const from = state.order[kind] ?? usualOrder(kind) ?? usualTarget(kind) ?? 0; // свой заказ начинается с того, что привезут «как обычно»
    Sound.click();
    keepScroll({ order: { ...state.order, [kind]: Math.max(0, from + +el.dataset.v) } });
  },
  "order-usual": (el) => { Sound.good(); keepScroll({ order: { ...state.order, [el.dataset.id]: null } }); },
  service: (el) => { if (serviceNow(el.dataset.id)) { Sound.good(); keepScroll({ toast: "🛠️ ТО сделано, техника как новая." }); } },
  "auto-to": () => { Sound.click(); keepScroll({ autoTo: !state.autoTo }); },
  kaspi: () => { Sound.click(); keepScroll({ kaspi: !state.kaspi }); },
  "tax-auto": (el) => { Sound.click(); keepScroll({ taxAuto: +el.dataset.v }); },
  "move-ask": (el) => { Sound.click(); keepScroll({ moveSel: el.dataset.id }); },
  "move-yes": (el) => { if (moveMain(el.dataset.id)) { Sound.good(); window.scrollTo(0, 0); go({}); } },
};
