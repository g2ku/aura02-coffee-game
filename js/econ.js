// ============================================================
//  Aura02 Coffee — юнит-экономика (этап 15): «Разбор чашки», отчёт месяца по статьям, бухгалтер
//  Грузится после ui.js. Числа и тексты — ECON / ACCOUNTANT в data.js, себестоимость — itemParts() в core.js.
// ============================================================

// ---------- Разбор чашки ----------
function cupCard(it, price) {
  const bump = effectSum("cupCost") / 100;
  const parts = itemParts(it).map((p) => ({ ...p, v: Math.round(p.v) }));
  if (bump) parts.push({ id: "bump", name: "Подорожание у поставщика", v: Math.round(itemCost(it) * bump) });
  const cost = parts.reduce((s, p) => s + p.v, 0);
  const tax = Math.round(price * CONFIG.taxRate);
  const left = Math.round(price) - cost - tax;
  const share = cost / price * 100;
  const pct = (v) => `${(v / price * 100).toFixed(1).replace(".", ",")}%`;
  return `
    <div class="cup-card">
      <div class="kv"><span><b>Разбор чашки</b> · цена</span><b class="gold">${money(price)}</b></div>
      ${parts.map((p) => `<div class="kv"><span>${p.name}</span><b>${money(p.v)} <i>${pct(p.v)}</i></b></div>`).join("")}
      <div class="kv total"><span>Себестоимость</span><b class="${shareClass(share)}">${money(cost)} · ${Math.round(share)}%</b></div>
      <div class="kv"><span>Налог с выручки ${CONFIG.taxRate * 100}%</span><b>${money(tax)} <i>${pct(tax)}</i></b></div>
      <div class="kv total"><span>Остаётся на аренду и зарплаты</span><b class="${left > 0 ? "pos" : "neg"}">${money(left)}</b></div>
      <p class="muted">Доля себестоимости: до ${ECON.shareGood}% — зелёная, до ${ECON.shareBad}% — жёлтая, выше — красная.</p>
    </div>`;
}

// ---------- Этап 17: кассовый разрыв, цена долга, мягкий первый месяц, «Новые цены 2026» ----------
function loanPriceText(L, amount) {
  const over = Math.round(amount * L.rate * L.months / 12);
  return `Берёшь ${money(amount)} → вернёшь ${money(amount + over)} за ${L.months} мес. (по ${money((amount + over) / L.months)}), переплата ${over ? money(over) : "0 ₸"}.`;
}
function gapCard(need, dm) {
  if (state.dayNum < GAP.fromDay || state.cash >= need) return "";
  return `<div class="panel"><h3>⚠️ ${GAP.title}</h3>
    <p class="note bad">${GAP.text.replace("{need}", money(need)).replace("{short}", money(need - state.cash)).replace("{days}", daysWord(dm))}</p>
    <p class="muted">${GAP.hint}</p>
    <button class="btn small ghost" data-action="open-loans">🏦 Посмотреть кредит и отсрочку у поставщика</button></div>`;
}
function softCard() {
  if (state.hintsOff || state.dayNum >= COSTS.grace.days || state.dayNum < 1 || state.dayNum > state.graceUntil || state.realNews) return "";
  const tip = SOFT_TIPS[Math.min(SOFT_TIPS.length - 1, Math.floor(state.dayNum / 7))];
  return `<div class="panel accountant"><b>${ACCOUNTANT.icon} ${ACCOUNTANT.name}</b><p>«${tip}»</p>
    <p class="muted">Первый месяц мягкий: аренда за полцены и техника не ломается. С дня ${state.graceUntil + 1} — как в жизни.</p></div>`;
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
  const revenue = R(r.revenue) + R(r.branchRevenue), tips = R(r.tips), other = R(r.eventIncome);
  const cogs = R((r.cogs || 0) + (r.branchCogs || 0));
  const gross = revenue - cogs;
  const rows = [
    { id: "waste", name: "🗑️ Списания", v: R(r.waste) },
    { id: "rent", name: "🏠 Аренда", v: R(b.rent) + R(b.branchRent) },
    { id: "salaries", name: "👥 Зарплаты", v: R(b.salaries) + R((b.branches || 0) - (b.branchRent || 0)) },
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
  // Мост от прибыли к кассе: вложения, налог (начислен ≠ уплачен), долги, копилка
  const bridge = [
    { name: "📈 Вложения в развитие", v: -R(r.upgrades) },
    { name: "🧾 Налог начислен, но ещё не списан", v: R((r.taxAccrued || 0) + (r.penalty || 0)) },
    { name: "🧾 Уплачен налог со счёта", v: -R(r.taxPaid) },
    { name: "🏦 Получено в долг", v: R(r.loanIn) },
    { name: "🏦 Досрочное погашение долга", v: -R(r.loanOut) },
    { name: "🔨 Продажа улучшений", v: R(r.sold) },
    { name: "🐷 В копилку на налог (минус) / из копилки", v: -R(r.reserve) },
  ].filter((x) => x.v);
  let delta = null, rest = 0;
  if (r.cashStart != null) {
    delta = R(r.cashEnd) - R(r.cashStart);
    rest = delta - net - bridge.reduce((s, x) => s + x.v, 0);
    if (rest) bridge.push({ name: Math.abs(rest) <= 50 ? "Округление" : "Прочее движение денег", v: rest });
  }
  return { revenue, tips, other, cogs, gross, rows, expenses, net, bridge, delta, rest };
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

const PIE_COLORS = ["#d4a373", "#c98f5a", "#ef8a7a", "#7fb7e0", "#b69be0", "#6fd0c4", "#f0c766", "#e58fc0", "#9a8c80", "#8fd18a"];
function moneyPie(st) {
  const row = (id) => st.rows.find((x) => x.id === id).v;
  const list = [
    ["Себестоимость", st.cogs], ["Списания", row("waste")], ["Аренда", row("rent")], ["Зарплаты и взносы", row("salaries") + row("payroll")], ["Коммуналка", row("utilities")],
    ["Банк и техника", row("acquiring") + row("maintenance")], ["Налоги", row("tax") + row("vat")], ["Долги", row("loans")], ["Прочее", row("unexpected") + row("team") + row("style") + row("investor")], ["Чистая прибыль", Math.max(0, st.net)],
  ].map((x, i) => ({ name: x[0], v: x[1], color: PIE_COLORS[i] })).filter((x) => x.v > 0);
  const total = list.reduce((s, x) => s + x.v, 0);
  if (!total) return "";
  let at = 0;
  const arcs = list.map((x) => {
    const len = x.v / total * 100, seg = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${x.color}" stroke-width="8" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${25 - at}"/>`;
    at += len;
    return seg;
  }).join("");
  return `
    <div class="panel"><h3>🥧 Куда ушли деньги</h3>
      <div class="pie-wrap">
        <svg viewBox="0 0 42 42" class="pie" role="img" aria-label="Куда ушли деньги">${arcs}</svg>
        <div class="pie-legend">${list.map((x) => `<div><i style="background:${x.color}"></i><span>${x.name}</span><b>${Math.round(x.v / total * 100)}%</b></div>`).join("")}</div>
      </div>
      <p class="muted">Доли от всех денег месяца${st.net < 0 ? " (прибыли нет — расходы больше доходов)" : ""}.</p>
    </div>`;
}

// Строка отчёта: сумма, доля выручки и изменение к прошлому месяцу. good: 1 — рост хорош, −1 — рост плох
function stLine(name, v, st, prev, good, cls = "") {
  const d = prev == null ? 0 : v - prev;
  const sub = [st.revenue > 0 ? `${shareOf(v, st).toFixed(1).replace(".", ",")}% выручки` : "", d ? `<span class="${d * good > 0 ? "pos" : "neg"}">${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d))}</span>` : ""].filter(Boolean).join(" · ");
  return `<div class="st-line ${cls}"><div class="kv"><span>${name}</span><b class="${v < 0 ? "neg" : ""}">${v < 0 ? "−" : ""}${money(Math.abs(v))}</b></div>${sub ? `<small>${sub}</small>` : ""}</div>`;
}
function statementPanels(r) {
  const st = statement(r);
  const prevR = (state.reports || []).find((x) => x.month === r.month - 1);
  const p = prevR ? statement(prevR) : null;
  const rows = st.rows.filter((x) => x.v || p?.rows.find((y) => y.id === x.id).v);
  const cogsPct = shareOf(st.cogs, st);
  return `
    <div class="panel accountant"><b>${ACCOUNTANT.icon} ${ACCOUNTANT.name}</b><p>«${accountantLine(st)}»</p></div>
    <div class="panel statement">
      <h3>📒 Отчёт по статьям</h3>
      <p class="muted">${p ? "▲▼ — изменение к прошлому месяцу." : "Сравнение появится со следующего месяца."}</p>
      ${stLine("Выручка", st.revenue, st, p?.revenue, 1, "head")}
      ${stLine(`☕ Себестоимость <span class="${shareClass(cogsPct)}">●</span>`, st.cogs, st, p?.cogs, -1)}
      ${stLine("Валовая прибыль", st.gross, st, p?.gross, 1, "head")}
      ${st.tips || p?.tips ? stLine("🙌 Чаевые", st.tips, st, p?.tips, 1) : ""}
      ${st.other || p?.other ? stLine("🎁 Заказы, награды и прочие доходы", st.other, st, p?.other, 1) : ""}
      ${rows.map((x) => stLine(x.name, x.v, st, p?.rows.find((y) => y.id === x.id).v, -1)).join("")}
      ${stLine("Чистая прибыль", st.net, st, p?.net, 1, "head total")}
    </div>
    ${moneyPie(st)}
    <div class="panel">
      <h3>💵 Касса за месяц</h3>
      ${st.delta == null ? `<p class="muted">Этот месяц начался до обновления — сверка с кассой появится в следующем отчёте.</p>` : `
        <div class="kv"><span>Было на счету</span><b>${money(Math.round(r.cashStart))}</b></div>
        <div class="kv"><span>Чистая прибыль</span><b>${signMoney(st.net)}</b></div>
        ${st.bridge.map((x) => `<div class="kv"><span>${x.name}</span><b>${signMoney(x.v)}</b></div>`).join("")}
        <div class="kv total"><span>Стало на счету</span><b class="${r.cashEnd < 0 ? "neg" : "gold"}">${money(Math.round(r.cashEnd))}</b></div>`}
      <div class="kv"><span>В копилке на налог</span><b>${money(r.reserveEnd)}</b></div>
      ${r.note ? `<p class="note bad">${r.note}</p>` : ""}
    </div>`;
}
