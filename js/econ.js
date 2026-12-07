// ============================================================
//  Aura02 Coffee — юнит-экономика (этап 15): «Разбор чашки», отчёт месяца по статьям, бухгалтер
//  Грузится после ui.js. Числа и тексты — ECON / ACCOUNTANT в data.js, себестоимость — itemParts() в core.js.
// ============================================================

// ---------- Разбор чашки ----------
// Этап 19б: «Разбор чашки» — крупная чашка, цена одной полосой по сегментам, слово «норма / многовато / дорого»
const CUP_SEG = { bean: ["Зерно", "#8a5a3a"], milk: ["Молоко", "#f0e1c8"], cup: ["Стакан", "#d4a373"], small: ["Мелочи", "#6f9a73"], tax: ["Налог", "#c96f4a"], left: ["Остаётся", "#f0c766"] };
function cupCard(it, price) {
  const bump = effectSum("cupCost") / 100;
  const parts = itemParts(it).map((p) => ({ ...p, v: Math.round(p.v) }));
  if (bump) parts.push({ id: "bump", name: "Подорожание у поставщика", v: Math.round(itemCost(it) * bump) });
  const cost = parts.reduce((s, p) => s + p.v, 0);
  const tax = Math.round(price * CONFIG.taxRate);
  const left = Math.round(price) - cost - tax;
  const share = cost / price * 100;
  const sum = (ids) => parts.filter((p) => ids.includes(p.id)).reduce((s, p) => s + p.v, 0);
  const segs = [["bean", sum(["bean"])], ["milk", sum(["milk"])], ["cup", sum(["cup"])], ["small", cost - sum(["bean", "milk", "cup"])], ["tax", tax], ["left", Math.max(0, left)]].filter((x) => x[1] > 0);
  const total = segs.reduce((s, x) => s + x[1], 0) || 1;
  let cls = shareClass(share), word = cls === "pos" ? "норма" : cls === "warn" ? "многовато" : "дорого";
  let verdict = `себестоимость ${Math.round(share)}% — ${word}`;
  // этап 21: низкая доля себестоимости не значит «всё хорошо», если цена выше того, что гости готовы платить
  const exp = itemExpected(it), over = price / exp - 1;
  if (over > 0.12) {
    verdict = cls === "pos" ? "себестоимость низкая, но дорого для гостей" : `себестоимость ${Math.round(share)}% и дорого для гостей`;
    cls = over > 0.3 ? "neg" : "warn";
  }
  const mark = cls === "pos" ? "✓" : cls === "warn" ? "!" : "✕";
  const pct = (v) => `${(v / price * 100).toFixed(0)}%`;
  return `
    <div class="cup-card">
      <div class="cup-top">
        <span class="cup-big">${drinkIco(it, "")}</span>
        <div><small class="muted">${it.name} · цена</small><b class="cup-price gold">${money(price)}</b>
          <span class="cup-verdict ${cls}"><i>${mark}</i> ${verdict}</span>
          ${over > 0.12 ? `<small class="muted block">Гости ждут около ${money(Math.round(exp / 50) * 50)}.</small>` : ""}</div>
      </div>
      <div class="cup-bar" role="img" aria-label="Из чего состоит цена: ${segs.map((x) => `${CUP_SEG[x[0]][0]} ${pct(x[1])}`).join(", ")}">${segs.map((x) => `<i style="flex:${x[1] / total};background:${CUP_SEG[x[0]][1]}"></i>`).join("")}</div>
      <div class="cup-legend">${segs.map((x) => `<div><i style="background:${CUP_SEG[x[0]][1]}"></i><span>${CUP_SEG[x[0]][0]}</span><b>${money(x[1])}</b></div>`).join("")}</div>
      <div class="kv total"><span>Остаётся на аренду и зарплаты</span><b class="${left > 0 ? "pos" : "neg"}">${left < 0 ? "−" : ""}${money(Math.abs(left))}</b></div>
      <p class="muted">До ${ECON.shareGood}% цены на сырьё — норма, до ${ECON.shareBad}% — многовато, выше — дорого. Налог ${CONFIG.taxRate * 100}% с выручки.</p>
    </div>`;
}

// ---------- Этап 17: цена долга, мягкий первый месяц, «Новые цены 2026» ----------
function loanPriceText(L, amount) {
  const over = Math.round(amount * L.rate * L.months / 12);
  return `Берёшь ${money(amount)} → вернёшь ${money(amount + over)} за ${L.months} мес. (по ${money((amount + over) / L.months)}), переплата ${over ? money(over) : "0 ₸"}.`;
}
function softCard() {
  if (state.hintsOff || state.dayNum >= COSTS.grace.days || state.dayNum < 1 || state.dayNum > state.graceUntil || state.realNews) return "";
  const tip = SOFT_TIPS[Math.min(SOFT_TIPS.length - 1, Math.floor(state.dayNum / 7))];
  return `<div class="panel accountant"><b>${aimg("ui_accountant", ACCOUNTANT.icon, "inl")} ${ACCOUNTANT.name}</b><p>«${tip}»</p></div>`;
}
function realNewsCard() {
  const n = state.realNews;
  if (!n) return "";
  return `<div class="panel"><h3>${UPDATE_NEWS.title}</h3>
    <p>${UPDATE_NEWS.text}</p>
    <div class="kv"><span>Разовая компенсация</span><b class="pos">+${money(n.comp)}</b></div>
    <div class="kv"><span>Платежи в месяц теперь</span><b>${money(n.bills)}</b></div>
    <div class="kv"><span>Аренда за полцены ещё</span><b>${daysWord(Math.max(0, state.graceUntil - state.dayNum))}</b></div>
    <button class="btn small primary" data-action="real-news-ok">Понятно</button></div>`;
}

// ---------- Отчёт месяца по статьям ----------
// Все суммы округлены до тенге; итоги складываются из округлённых строк, поэтому отчёт сходится на глаз.
function statement(r) {
  const R = (v) => Math.round(v || 0);
  const b = r.bills || {};
  // Этап 21: награды игры (уровни, цели, задания, заказы-события, бонус за вход) — это не прибыль кофейни. Они идут отдельной строкой «Бонусы игры».
  const revenue = R(r.revenue) + R(r.branchRevenue), tips = R(r.tips), other = R(r.offline), bonus = R(r.eventIncome);
  const cogs = R((r.cogs || 0) + (r.branchCogs || 0));
  const gross = revenue - cogs;
  const rows = [
    { id: "waste", name: "🗑️ Списания", v: R(r.waste) },
    { id: "rent", name: "🏠 Аренда", v: R(b.rent) + R(b.branchRent) },
    { id: "salaries", name: "👥 Зарплаты", v: R(b.salaries) + R((b.branches || 0) - (b.branchRent || 0)) },
    { id: "owner", name: "🧑‍💼 Зарплата владельца", v: R(b.ownerPay) },
    { id: "payroll", name: "📑 Налоги и взносы с зарплат", v: R(b.payroll) },
    { id: "utilities", name: "💡 Коммуналка, интернет, касса", v: R(b.utilities) },
    { id: "acquiring", name: "💳 Эквайринг", v: R(r.acq) },
    { id: "maintenance", name: "🛠️ Обслуживание и ремонт техники", v: R((r.maint || 0) + (b.branchMaint || 0)) },
    { id: "loans", name: "🏦 Платежи по долгам", v: R(b.loans) },
    { id: "unexpected", name: "💸 Непредвиденное, планы дня, события", v: R((r.unexpected || 0) + (r.events || 0)) },
    { id: "team", name: "🎁 Премии и забота о команде", v: R(r.team) },
    { id: "style", name: "🎨 Стиль, декор, дегустации", v: R(r.style) },
    { id: "vat", name: "🧾 НДС", v: R(r.vat) },
    { id: "tax", name: "🧾 Налог и пеня", v: R((r.taxAccrued || 0) + (r.penalty || 0)) },
    { id: "investor", name: "💼 Доля инвестора", v: R(r.investorCut) },
  ];
  const expenses = rows.reduce((s, x) => s + x.v, 0);
  const net = gross + tips + other - expenses;
  // Мост от прибыли к кассе: вложения, налог (начислен ≠ уплачен), долги, копилка, изменение склада
  const stockDelta = R(r.stockBuy) - R(r.stockUsed) - R(r.stockWaste);
  const bridge = [
    { name: "🎁 Бонусы игры", v: bonus },
    { name: stockDelta > 0 ? "📦 Закуплено в запас на склад" : "📦 Расходовано со склада", v: -stockDelta },
    { name: "📈 Вложения в развитие", v: -R(r.upgrades) },
    { name: "🧾 Налог начислен, но ещё не списан", v: R((r.taxAccrued || 0) + (r.penalty || 0)) },
    { name: "🧾 Уплачен налог со счёта", v: -R(r.taxPaid) },
    { name: "🏦 Получено в долг", v: R(r.loanIn) },
    { name: "🏦 Досрочное погашение долга", v: -R(r.loanOut) },
    { name: "🔨 Продажа улучшений", v: R(r.sold) },
    { name: r.reserve > 0 ? "🐷 Отложено в копилку на налог" : "🐷 Из копилки на налог", v: -R(r.reserve) },
  ].filter((x) => x.v);
  let delta = null, rest = 0;
  if (r.cashStart != null) {
    delta = R(r.cashEnd) - R(r.cashStart);
    rest = delta - net - bridge.reduce((s, x) => s + x.v, 0);
    if (rest) bridge.push({ name: Math.abs(rest) <= 50 ? "Округление" : "Прочее движение денег", v: rest });
  }
  return { revenue, tips, other, bonus, cogs, gross, rows, expenses, net, bridge, delta, rest };
}
const shareOf = (v, st) => (st.revenue > 0 ? v / st.revenue * 100 : 0);

// Одна реплика бухгалтера: самая плохая статья месяца
function accountantLine(st) {
  if (st.revenue <= 0) return ACCOUNTANT.empty;
  const items = [{ id: "cogs", name: "себестоимость", v: st.cogs }, ...st.rows.map((x) => ({ ...x, name: x.name.replace(/^\S+ /, "").toLowerCase() }))]
    .map((x) => ({ ...x, p: shareOf(x.v, st) }));
  const fill = (t, x) => t.replace("{p}", Math.round(x.p)).replace("{name}", x.name || "");
  const bad = items.filter((x) => ACCOUNTANT.rules[x.id] && x.p > ACCOUNTANT.rules[x.id].limit)
    .sort((a, b) => b.p / ACCOUNTANT.rules[b.id].limit - a.p / ACCOUNTANT.rules[a.id].limit)[0];
  if (bad) return fill(ACCOUNTANT.rules[bad.id].text, bad);
  if (st.net < 0) return fill(ACCOUNTANT.loss, items.sort((a, b) => b.p - a.p)[0]);
  return fill(ACCOUNTANT.fine, { p: shareOf(st.net, st) });
}

// Этап 19б: кольцо «куда ушли деньги» — 6 групп в цветах C
const RING_GROUPS = [
  ["Сырьё и списания", "#d4a373", (st, r) => st.cogs + r("waste")],
  ["Зарплаты и команда", "#c96f4a", (st, r) => r("salaries") + r("owner") + r("payroll") + r("team")],
  ["Аренда и коммуналка", "#6f9a73", (st, r) => r("rent") + r("utilities")],
  ["Налоги, банк, долги", "#7a4b2c", (st, r) => r("tax") + r("vat") + r("acquiring") + r("loans")],
  ["Техника и прочее", "#e8d5b5", (st, r) => r("maintenance") + r("unexpected") + r("style") + r("investor")],
  ["Остаётся тебе", "#f0c766", (st) => Math.max(0, st.net)],
];
function moneyPie(st) {
  const row = (id) => st.rows.find((x) => x.id === id).v;
  const list = RING_GROUPS.map(([name, color, f]) => ({ name, color, v: f(st, row) })).filter((x) => x.v > 0);
  const total = list.reduce((s, x) => s + x.v, 0);
  if (!total) return "";
  let at = 0;
  const arcs = list.map((x) => {
    const len = x.v / total * 100, seg = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${x.color}" stroke-width="5" stroke-dasharray="${Math.max(0, len - 0.8)} ${100 - Math.max(0, len - 0.8)}" stroke-dashoffset="${25 - at}"/>`;
    at += len;
    return seg;
  }).join("");
  return `
    <div class="panel"><h3>Куда ушли деньги</h3>
      <div class="pie-wrap">
        <div class="pie-box"><svg viewBox="0 0 42 42" class="pie" role="img" aria-label="Куда ушли деньги">${arcs}</svg><span class="pie-mid"><small>выручка</small><b>${moneyShort(st.revenue)}</b></span></div>
        <div class="pie-legend">${list.map((x) => `<div><i style="background:${x.color}"></i><span>${x.name}</span><b>${Math.round(x.v / (st.revenue || total) * 100)}%</b></div>`).join("")}</div>
      </div>
      <p class="muted">Проценты — доля выручки, как в таблице ниже${st.net < 0 ? ". Прибыли нет: расходы больше выручки" : ""}.</p>
    </div>`;
}

// Строка отчёта: сумма, доля выручки и изменение к прошлому месяцу. good: 1 — рост хорош, −1 — рост плох
function stLine(name, v, st, prev, good, cls = "") {
  const d = prev == null ? 0 : v - prev;
  const sub = [st.revenue > 0 ? `${shareOf(v, st).toFixed(1).replace(".", ",")}% выручки` : "", d ? `<span class="${d * good > 0 ? "pos" : "neg"}">${d > 0 ? "▲ +" : "▼ −"}${fmt(Math.abs(d))}</span>` : ""].filter(Boolean).join(" · ");
  return `<div class="st-line ${cls}"><div class="kv"><span>${name}</span><b class="${v < 0 ? "neg" : ""}">${v < 0 ? "−" : ""}${money(Math.abs(v))}</b></div>${sub ? `<small>${sub}</small>` : ""}</div>`;
}
// Этап 23: льготную аренду показываем прямо в отчёте
function graceNote(r, st) {
  const off = Math.round(r.bills?.graceOff || 0);
  if (!off) return "";
  return `<p class="note grace">${ADVICE.graceReport.replace("{off}", money(off)).replace("{net}", signMoney(st.net - off))}</p>`;
}
// Окно «каникулы кончились» (после отчёта в последний льготный день)
function graceEndScreen() {
  const now = monthlyBills(state.graceUntil), full = monthlyBills(state.graceUntil + 1), T = ADVICE.graceEnd;
  const vat = vatEstimate();
  const b = breakEven(full);
  return `
    <section class="screen">
      <p class="step">День ${state.dayNum + 1}</p>
      <h2>${T.title}</h2>
      <p>${T.text}</p>
      <div class="panel">
        <div class="kv"><span>Аренда в месяц</span><b>${money(Math.round(now.rent))} → ${money(Math.round(full.rent))}</b></div>
        <div class="kv total"><span>Все платежи в месяц</span><b class="gold">${money(Math.round(full.total + vat))}</b></div>
        <p class="muted">Было ${money(Math.round(now.total + vat))}.${b ? ` Чтобы не уйти в минус, теперь нужно продавать ${b.cups} ${plural(b.cups, "чашку", "чашки", "чашек")} в день.` : ""}</p>
      </div>
    </section>
    <div class="bar"><div class="bar-in"><button class="btn primary" data-action="proceed">${T.ok}</button></div></div>`;
}
function statementPanels(r) {
  const st = statement(r);
  const prevR = (state.reports || []).find((x) => x.month === r.month - 1);
  const p = prevR ? statement(prevR) : null;
  const rows = st.rows.filter((x) => x.v || p?.rows.find((y) => y.id === x.id).v);
  const cogsPct = shareOf(st.cogs, st);
  return `
    <div class="panel accountant acc-port"><span class="acc-face">${aimg("ui_accountant", ACCOUNTANT.icon, "port")}</span><div><b>${ACCOUNTANT.name}</b><p>«${accountantLine(st)}»</p></div></div>
    ${moneyPie(st)}
    ${graceNote(r, st)}
    <div class="panel">${breakEvenLine(r)}</div>
    <details class="panel mr-details"><summary>Подробно: отчёт по статьям и касса</summary>
    <div class="statement">
      <h3>Отчёт по статьям</h3>
      <p class="muted">${p ? "▲ — больше, чем в прошлом месяце, ▼ — меньше." : "Сравнение появится со следующего месяца."}</p>
      ${stLine("Выручка", st.revenue, st, p?.revenue, 1, "head")}
      ${stLine(`☕ Себестоимость${cogsPct > ECON.shareBad ? ` <span class="neg">— дорого</span>` : ""}`, st.cogs, st, p?.cogs, -1)}
      ${stLine("Валовая прибыль", st.gross, st, p?.gross, 1, "head")}
      ${st.tips || p?.tips ? stLine("🙌 Чаевые", st.tips, st, p?.tips, 1) : ""}
      ${st.other || p?.other ? stLine("🏙️ Выручка точек, пока тебя не было", st.other, st, p?.other, 1) : ""}
      ${rows.map((x) => stLine(x.name, x.v, st, p?.rows.find((y) => y.id === x.id).v, -1)).join("")}
      ${stLine("Чистая прибыль кофейни", st.net, st, p?.net, 1, "head total")}
      ${st.bonus ? `<div class="st-line bonus"><div class="kv"><span>🎁 Бонусы игры</span><b>${signMoney(st.bonus)}</b></div><small>награды, заказы-события и подарки — в прибыль кофейни не входят</small></div>` : ""}
    </div>
    <div class="mr-cash">
      <h3>💵 Касса за месяц</h3>
      ${st.delta == null ? `<p class="muted">Этот месяц начался до обновления — сверка с кассой появится в следующем отчёте.</p>` : `
        <div class="kv"><span>Было на счету</span><b>${money(Math.round(r.cashStart))}</b></div>
        <div class="kv"><span>Чистая прибыль</span><b>${signMoney(st.net)}</b></div>
        ${st.bridge.map((x) => `<div class="kv"><span>${x.name}${x.name === "Прочее движение денег" ? `<small class="muted block">Закупки впрок и подарки: деньги, которые пришли или ушли мимо прибыли.</small>` : ""}</span><b>${signMoney(x.v)}</b></div>`).join("")}
        <div class="kv total"><span>Стало на счету</span><b class="${r.cashEnd < 0 ? "neg" : "gold"}">${money(Math.round(r.cashEnd))}</b></div>`}
      <div class="kv"><span>В копилке на налог</span><b>${money(r.reserveEnd)}</b></div>
      ${r.note ? `<p class="note bad">${r.note}</p>` : ""}
    </div></details>`;
}
