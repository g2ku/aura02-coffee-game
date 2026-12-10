// ============================================================
//  Aura02 Coffee — реальные расходы и рычаги (этап 16): склад и списания, эквайринг, износ оборудования,
//  прибавки бариста, индексация аренды и переезд, копилка на налог, НДС, коммуналка по сезонам.
//  Грузится после econ.js. Числа — COSTS в data.js.
//  Деньги: всё, кроме платежей месяца и НДС, списывается в тот же день и пишется в state.ledger (waste, acq, maint),
//  поэтому отчёт месяца сходится с кассой. Склад оплачивается «по факту»: использованное — в себестоимости, пропавшее — в списаниях.
// ============================================================

// Старые сохранения: расходы этапа 16 включаются с этого дня; с этапа «ручные закупки» (opsVer = 2) выдаём стартовый запас на склад
function migrateOps() {
  if (!PLAYING.includes(state.screen)) return;
  if (!state.opsVer) {
    const f = freshOps();
    Object.assign(state, f, { opsVer: 1, nextRaise: state.dayNum + COSTS.raise.every, nextIndex: state.dayNum + COSTS.index.every });
  }
  if ((state.opsVer || 0) < 2) {
    const d = state.dayNum || 0, old = state.stock || {};
    const mCost = milkLitreCost();
    const milk = (old.milk || []).filter((b) => b.q > 0.001 && b.exp > d).map((b) => ({ q: b.q, exp: b.exp, cost: b.cost || mCost }));
    state.stock = {
      beans: Array.isArray(old.beans) ? old.beans : [],
      milk,
      food: old.food && typeof old.food === "object" ? old.food : {},
      use: {
        beans: Array.isArray(old.use?.beans) ? old.use.beans : [],
        milk: Array.isArray(old.use?.milk) ? old.use.milk : [],
        food: old.use?.food && typeof old.use.food === "object" ? old.use.food : {},
      },
      last: null,
    };
    seedStarterStock(d, true);
    state.opsVer = 2;
  }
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

// ---------- Склад: зерно, молоко, выпечка, сэндвичи и десерты ----------
const stockSum = (list) => (list || []).reduce((s, b) => s + (b.q || 0), 0);
const foodQty = (id) => stockSum(state.stock?.food?.[id]);
const totalFoodQty = () => FOOD_ITEMS.reduce((s, it) => s + foodQty(it.id), 0);
const minExp = (list) => (list || []).reduce((m, b) => (b.q > 0.001 ? (m == null ? b.exp : Math.min(m, b.exp)) : m), null);
const useAvg = (arr) => (arr && arr.length >= COSTS.stock.minHistory ? arr.reduce((x, y) => x + y, 0) / arr.length : null);

const beansPerCup = (s) => s.mix.reduce((a, x) => a + x.share * (MENU_ITEMS.find((i) => i.id === x.id)?.g || 0), 0) / 1000; // кг на чашку в среднем
const beansShare = (s) => s.mix.reduce((a, x) => a + (MENU_ITEMS.find((i) => i.id === x.id)?.g > 0 ? x.share : 0), 0);
const milkPerCup = (s) => s.mix.reduce((a, x) => a + x.share * (MENU_ITEMS.find((i) => i.id === x.id)?.ml || 0), 0) / 1000; // л на чашку в среднем
const milkShare = (s) => s.mix.reduce((a, x) => a + (MENU_ITEMS.find((i) => i.id === x.id)?.ml > 0 ? x.share : 0), 0);

const beansKgCost = () => costCup(chosen("beans") || {}) / ECON.beanDose * 1000 * cupEcon();
const milkLitreCost = () => costCup(chosen("milk") || {}) / ECON.milkDose * 1000 * cupEcon();
const buyCostMul = () => 1 + effectSum("cupCost") / 100;

function dailyOffer(d = state.dayNum + 1) {
  if (d < 2 || typeof SUPPLIER_OFFERS === "undefined") return null;
  let h = 2166136261;
  for (const ch of `offer|${d}|${state.name || ""}|${state.characterId || ""}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  if (((h >>> 0) % 100) >= 55) return null;
  const pool = SUPPLIER_OFFERS.filter((o) => !o.target.startsWith("cat:") || foodTier() > 0);
  return pool.length ? pool[(h >>> 8) % pool.length] : null;
}
function offerMulFor(kind, cat = "") {
  const o = dailyOffer();
  if (!o) return 1;
  if (o.target === kind || (cat && o.target === "cat:" + cat)) return 1 + o.pct;
  return 1;
}
function bulkDiscount(steps, qty) {
  if (typeof waveFx === "function" && waveFx("noBulk")) return 0;
  const i = steps.indexOf(qty);
  return i >= 0 ? (COSTS.stock.bulkDisc?.[i] || 0) : 0;
}

const beansKgCostNow = () => Math.max(100, Math.round(beansKgCost() * buyCostMul() * offerMulFor("beans") / 10) * 10);
const milkLitreCostNow = () => Math.max(50, Math.round(milkLitreCost() * buyCostMul() * offerMulFor("milk") / 10) * 10);
const foodUnitCostNow = (it) => Math.max(50, Math.round(foodUnitCost(it) * buyCostMul() * offerMulFor("food", it.cat) / 10) * 10);

function ensureStockShape() {
  const S = state.stock || {};
  state.stock = {
    beans: Array.isArray(S.beans) ? S.beans : [],
    milk: Array.isArray(S.milk) ? S.milk : [],
    food: S.food && typeof S.food === "object" ? S.food : {},
    use: {
      beans: Array.isArray(S.use?.beans) ? S.use.beans : [],
      milk: Array.isArray(S.use?.milk) ? S.use.milk : [],
      food: S.use?.food && typeof S.use.food === "object" ? S.use.food : {},
    },
    stats: S.stats && typeof S.stats === "object" ? S.stats : {},
    last: S.last || null,
  };
  return state.stock;
}

// Смена поставщика: остаток на складе «переезжает» на новый сорт, поэтому за него доплачивают разницу в цене.
// sup у партии — самый дорогой сорт, за который уже заплачено: вернуться на него можно без повторной доплаты, а назад деньги не возвращаются.
const supOption = (kind, id) => findOption(kind, id) || chosen(kind) || {};
const supUnitCost = (kind, id) => costCup(supOption(kind, id)) / (kind === "beans" ? ECON.beanDose : ECON.milkDose) * 1000 * cupEcon();
function supplierSwitch(kind, id) {
  const now = buyCostMul() * offerMulFor(kind), to = supUnitCost(kind, id);
  let total = 0;
  const list = (ensureStockShape()[kind] || []).map((b) => {
    const sup = b.sup || state.choices[kind], from = supUnitCost(kind, sup);
    const diff = Math.max(0, to - from) * now;
    total += diff * (b.q || 0);
    return { ...b, sup: to > from ? id : sup, cost: (b.cost || from) + diff };
  });
  return { list, total: Math.round(total) };
}
function switchSupplier(kind, id) {
  if ((kind !== "beans" && kind !== "milk") || !findOption(kind, id) || state.choices?.[kind] === id) return null;
  const { list, total } = supplierSwitch(kind, id);
  if (total > 0 && state.cash < total) return null;
  state.stock = { ...state.stock, [kind]: list };
  state.choices = { ...state.choices, [kind]: id };
  if (total > 0) { state.cash -= total; flow("stockBuy", total); }
  return { total };
}

function mergeBatch(list, qty, exp, cost, sup) {
  const arr = (list || []).map((b) => ({ ...b }));
  const hit = arr.find((b) => b.exp === exp && b.sup === sup && Math.abs((b.cost || 0) - cost) < 1);
  if (hit) hit.q += qty;
  else arr.push(sup ? { q: qty, exp, cost, sup } : { q: qty, exp, cost });
  return arr.sort((a, b) => a.exp - b.exp);
}

// Оценка суточного расхода: из истории последних дней или по текущему потоку гостей
function dailyEst() {
  const S = ensureStockShape(), s = shopStats();
  const baseCups = Math.max(30, curPop() || (s.traffic * 0.7) || 40);
  const beans = useAvg(S.use.beans) ?? baseCups * beansPerCup(s);
  const milk = useAvg(S.use.milk) ?? baseCups * milkPerCup(s);
  const foods = unlockedFoodItems();
  const wSum = foods.reduce((a, it) => a + it.pop, 0) || 1;
  const foodEstTotal = foods.length ? baseCups * s.pastry.rate : 0;
  const foodById = {};
  for (const it of foods) {
    const avg = useAvg(S.use.food[it.id]);
    foodById[it.id] = avg != null ? avg : foodEstTotal * (it.pop / wSum);
  }
  const foodTotal = foods.reduce((a, it) => a + (foodById[it.id] || 0), 0);
  return { beans, milk, foodTotal, foodById };
}

function stockValue() {
  const S = state.stock || {};
  const sumCost = (arr, defCost) => (arr || []).reduce((a, b) => a + (b.q || 0) * (b.cost || defCost), 0);
  let total = sumCost(S.beans, beansKgCost()) + sumCost(S.milk, milkLitreCost());
  for (const it of FOOD_ITEMS) total += sumCost(S.food?.[it.id], foodUnitCost(it));
  return Math.round(total);
}

function stockCritical() {
  if (!atMain() || !PLAYING.includes(state.screen)) return false;
  const S = ensureStockShape(), est = dailyEst();
  const bHave = stockSum(S.beans), mHave = stockSum(S.milk);
  return bHave <= 0.01 || mHave <= 0.01 || bHave < est.beans * 0.85 || mHave < est.milk * 0.85;
}

// Компактная плашка склада под «до платежа» на главном экране
function stockStrip() {
  if (!atMain() || state.dayNum < 0) return "";
  const S = ensureStockShape(), est = dailyEst();
  const b = stockSum(S.beans), m = stockSum(S.milk), f = totalFoodQty(), hasFood = foodTier() > 0;
  const crit = stockCritical(), emptyFood = hasFood && f < 1;
  const lowBeans = b <= 0.01 ? "кончилось!" : b < est.beans * 0.85 ? "мало" : "";
  const lowMilk = m <= 0.01 ? "кончилось!" : m < est.milk * 0.85 ? "мало" : "";
  const offer = dailyOffer(state.dayNum + 1);
  const offerBadge = offer ? `<span class="tag ${offer.pct < 0 ? "good" : "bad"}">${offer.pct < 0 ? "🔥 Акция" : "📈 Прайс"}</span>` : "";
  const status = crit ? "⚠️ нужна закупка" : emptyFood ? "витрина пуста" : "запас в норме ✓";
  return `
    <button class="pay-strip stock-strip ${crit ? "short" : ""}" data-action="open-supply" aria-label="Склад: ${status}">
      <span class="pay-top"><span>📦 Склад и закупки ${offerBadge}</span><b>${status}</b></span>
      <small>🫘 ${qtyText("beans", b)}${lowBeans ? ` (${lowBeans})` : ""} · 🥛 ${qtyText("milk", m)}${lowMilk ? ` (${lowMilk})` : ""}${hasFood ? ` · 🥐 ${Math.round(f)} шт` : ""}</small>
    </button>`;
}

// ---------- Этап 26: утреннее решение о закупке на главном ----------
const MORNING_MODES = [
  { id: "less", icon: "🪶", name: "Меньше", desc: "−25%, меньше риск списаний", mul: 0.85 },
  { id: "norm", icon: "⚖️", name: "Как обычно", desc: "обычный запас на день", mul: 1.15 },
  { id: "more", icon: "📦", name: "Больше", desc: "+30%, запас на наплыв", mul: 1.45 },
];

function morningPlanItems(mul, w) {
  const S = ensureStockShape(), est = dailyEst();
  const wMul = clamp(1 + ((w?.traffic || 0) / 100) * 0.6, 0.75, 1.25);
  const items = [];
  let cost = 0;
  const pickSteps = (need, steps, unitCost, kind, id) => {
    if (need <= 0.05) return;
    const q = [...steps].find((s) => s >= need) || steps[steps.length - 1];
    const disc = bulkDiscount(steps, q);
    const total = Math.round(unitCost * q * (1 - disc));
    items.push({ kind, id, qty: q, cost: total });
    cost += total;
  };
  pickSteps(est.beans * mul * wMul - stockSum(S.beans), COSTS.stock.beansSteps, beansKgCostNow(), "beans", "beans");
  pickSteps(est.milk * mul * wMul - stockSum(S.milk), COSTS.stock.milkSteps, milkLitreCostNow(), "milk", "milk");
  if (foodTier() >= 1) {
    const foods = [...unlockedFoodItems()].sort((a, b) => b.pop - a.pop).slice(0, 5);
    for (const it of foods) {
      const avg = est.foodById[it.id] || 0;
      if (avg < 0.25) continue;
      const need = avg * mul * wMul - foodQty(it.id);
      if (need >= 0.6) pickSteps(need, it.steps, foodUnitCostNow(it), "food", it.id);
    }
  }
  return { items, cost };
}

function applyMorningOrder(modeId) {
  const m = MORNING_MODES.find((x) => x.id === modeId);
  const d = state.dayNum + 1;
  if (!m || !atMain() || d < 2) return false;
  const w = state.nextWeather || pickWeather(d);
  const plan = morningPlanItems(m.mul, w);
  let spent = 0, boughtCnt = 0;
  for (const it of plan.items) {
    if (state.cash < it.cost) continue;
    const res = it.kind === "food" ? buyFood(it.id, it.qty) : buyStock(it.kind, it.qty);
    if (res) { spent += res.total; boughtCnt++; }
  }
  state.morningPick = { day: d, mode: modeId, bought: spent, weatherTraffic: w?.traffic || 0 };
  state.toast = boughtCnt
    ? `☀️ Утренний заказ «${m.name}»: закуплено на ${money(spent)}.`
    : `☀️ Утренний план «${m.name}»: на складе уже всего хватает.`;
  return true;
}

function morningOrderCard() {
  const d = state.dayNum + 1;
  if (!atMain() || state.dayNum < 1 || state.morningPick?.day === d) return "";
  const w = state.nextWeather || pickWeather(d);
  const wk = WEEKDAY_NAMES[weekdayIdx(d)];
  const tr = w?.traffic || 0;
  const trText = tr > 0 ? `+${tr}% гостей` : tr < 0 ? `${tr}% гостей` : "обычный поток";
  const plans = MORNING_MODES.map((m) => ({ m, p: morningPlanItems(m.mul, w) }));
  // склад полон — выбирать не из чего, три одинаковые кнопки «0 ₸» не показываем
  if (plans.every((x) => !x.p.cost)) return `
    <div class="panel morning-card">
      <div class="kv"><b>☀️ Утренняя закупка · ${wk}</b><b class="pos">не нужна ✓</b></div>
      <p class="muted">${weatherIco(w)} ${w.name} (${trText}). Запасов на складе хватит на смену.</p>
    </div>`;
  return `
    <div class="panel morning-card">
      <b>☀️ Утренняя закупка · ${wk}</b>
      <p class="muted">${weatherIco(w)} ${w.name} (${trText}). Сколько молока, зерна и витрины добрать на смену? Точный подбор можно сделать на «Складе».</p>
      <div class="morning-btns">
        ${plans.map(({ m, p }) => {
          const poor = p.cost > state.cash;
          return `<button class="morn-btn" data-action="morning-order" data-id="${m.id}" ${poor ? `disabled data-why="Не хватает ${money(p.cost - state.cash)}"` : ""}>
            <span>${m.icon} <b>${m.name}</b></span>
            <small>${p.cost ? moneyShort(p.cost) : "достаточно (0 ₸)"}</small>
          </button>`;
        }).join("")}
      </div>
    </div>`;
}

// Срочное предупреждение в блоке «Сейчас важно», если нечем варить кофе или пуста витрина
function stockAlertCard() {
  if (!atMain()) return "";
  const S = ensureStockShape(), est = dailyEst();
  const b = stockSum(S.beans), m = stockSum(S.milk), f = totalFoodQty(), hasFood = foodTier() > 0;
  if (b > 0.01 && m > 0.01 && b >= est.beans * 0.85 && m >= est.milk * 0.85 && (!hasFood || f >= 1)) return "";
  const lines = [];
  if (b <= 0.01) lines.push(ADVICE.stock.emptyBeans);
  else if (b < est.beans * 0.85) lines.push(`Зерна осталось ${qtyText("beans", b)} — меньше, чем на день.`);
  if (m <= 0.01) lines.push(ADVICE.stock.emptyMilk);
  else if (m < est.milk * 0.85) lines.push(`Молока осталось ${qtyText("milk", m)} — не хватит на весь день.`);
  if (hasFood && f < 1 && !lines.length) lines.push(ADVICE.stock.emptyFood);
  if (!lines.length) return "";
  return `<div class="panel why"><h3>📦 Пора закупиться на склад</h3>
    ${lines.map((t) => `<div class="why-row ${b <= 0.01 || m <= 0.01 ? "bad" : ""}"><span>${t}</span></div>`).join("")}
    <button class="btn small primary" data-action="open-supply">📦 Открыть закупки</button></div>`;
}

// Стартовая партия (из оплаты при открытии или при миграции старого сохранения — без списания с кассы)
function seedStarterStock(d = 0, isMigration = false) {
  const S = ensureStockShape(), C = COSTS.stock, foods = unlockedFoodItems();
  const bCost = beansKgCost(), mCost = milkLitreCost();
  if (!isMigration) {
    S.beans = [{ q: 2.5, exp: d + C.beansLife, cost: bCost }];
    S.milk = [{ q: 20, exp: d + C.milkLife, cost: mCost }];
    S.food = {};
    const tier = foodTier();
    if (tier >= 1) {
      const startMap = tier >= 2
        ? { croissant: 8, cinnamon: 4, pain_choc: 4, syrniki: 4, sandwich_chk: 4, croissant_ham: 3, sandwich_sal: 3, brownie: 4, cheesecake: 4, tiramisu: 3 }
        : { croissant: 8, cinnamon: 4, syrniki: 4, sandwich_chk: 4, brownie: 4, cheesecake: 4 };
      for (const it of foods) {
        const q = startMap[it.id] || 0;
        if (q > 0) S.food[it.id] = [{ q, exp: d + it.life, cost: foodUnitCost(it) }];
      }
    }
    return;
  }
  const s = shopStats(), cups = Math.max(40, curPop() || 60);
  const estB = Math.max(2.5, Math.ceil(cups * beansPerCup(s) * 3 * 2) / 2);
  const estM = Math.max(15, Math.ceil(cups * milkPerCup(s) * 2.5));
  if (stockSum(S.beans) < estB * 0.5) S.beans = mergeBatch(S.beans, estB, d + C.beansLife, bCost);
  if (stockSum(S.milk) < estM * 0.5) S.milk = mergeBatch(S.milk, estM, d + C.milkLife, mCost);
  const wSum = foods.reduce((a, it) => a + it.pop, 0) || 1;
  for (const it of foods) {
    if (foodQty(it.id) >= 2) continue;
    const need = Math.max(2, Math.round(cups * s.pastry.rate * (it.pop / wSum) * (it.life === 1 ? 1.1 : 1.8)));
    S.food[it.id] = mergeBatch(S.food[it.id], need, d + it.life, foodUnitCost(it));
  }
}

// Ручная закупка зерна и молока игроком
function buyStock(kind, qty) {
  if ((kind !== "beans" && kind !== "milk") || !(qty > 0)) return null;
  const unit = kind === "beans" ? beansKgCostNow() : milkLitreCostNow();
  const steps = kind === "beans" ? COSTS.stock.beansSteps : COSTS.stock.milkSteps;
  const disc = bulkDiscount(steps, qty);
  const total = Math.round(unit * qty * (1 - disc));
  if (state.cash < total) return null;
  const S = ensureStockShape();
  const life = kind === "beans" ? COSTS.stock.beansLife : COSTS.stock.milkLife;
  const exp = state.dayNum + life;
  const nextList = mergeBatch(S[kind], qty, exp, total / qty, state.choices[kind]);
  state.cash -= total;
  state.stock = { ...S, [kind]: nextList };
  flow("stockBuy", total);
  return { qty, total, exp, disc };
}

// Ручная закупка позиции еды (выпечка, сэндвич, десерт)
function buyFood(id, qty) {
  const it = FOOD_ITEMS.find((x) => x.id === id);
  if (!it || it.tier > foodTier() || !(qty > 0)) return null;
  const unit = foodUnitCostNow(it);
  const disc = bulkDiscount(it.steps, qty);
  const total = Math.round(unit * qty * (1 - disc));
  if (state.cash < total) return null;
  const S = ensureStockShape();
  const exp = state.dayNum + it.life;
  const nextList = mergeBatch(S.food[id], qty, exp, total / qty);
  state.cash -= total;
  state.stock = { ...S, food: { ...S.food, [id]: nextList } };
  flow("stockBuy", total);
  return { it, qty, total, exp, disc };
}

// Утро: отдаём текущие остатки со склада (никаких автопоставок) и сколько еды портится именно сегодня
function stockMorning(d = state.dayNum + 1) {
  const S = ensureStockShape();
  const foodExpToday = {};
  for (const it of FOOD_ITEMS) {
    const expQ = (S.food[it.id] || []).filter((b) => b.exp <= d).reduce((a, b) => a + (b.q || 0), 0);
    if (expQ > 0) foodExpToday[it.id] = expQ;
  }
  return {
    beans: stockSum(S.beans),
    milk: stockSum(S.milk),
    food: Object.fromEntries(FOOD_ITEMS.map((it) => [it.id, foodQty(it.id)])),
    foodExpToday,
  };
}

// Пока играем на филиале, склад главной точки не протухает — сдвигаем срок годности на 1 день
function shiftStockExp() {
  const S = ensureStockShape();
  const shift = (arr) => (arr || []).map((b) => ({ ...b, exp: b.exp + 1 }));
  S.beans = shift(S.beans);
  S.milk = shift(S.milk);
  for (const id of Object.keys(S.food)) S.food[id] = shift(S.food[id]);
}

// FIFO-списание использованного и просроченного по партиям
function consumeBatches(list, used, d, fallbackCost) {
  let left = used || 0, usedCost = 0, wasted = 0, wasteCost = 0;
  const rest = [];
  for (const b of list || []) {
    const cost = b.cost || fallbackCost;
    const take = Math.min(b.q, left);
    left -= take;
    usedCost += take * cost;
    const q = b.q - take;
    if (q <= 0.001) continue;
    if (b.exp <= d) { wasted += q; wasteCost += q * cost; }
    else rest.push({ ...b, q, cost });
  }
  return { rest, usedCost, wasted, wasteCost };
}

// Вечер: списываем израсходованное и просроченное, обновляем статистику спроса
function stockEvening(d, use) {
  const S = ensureStockShape(), hist = COSTS.stock.history;
  const bRes = consumeBatches(S.beans, use.beansUsed || 0, d, beansKgCost());
  const mRes = consumeBatches(S.milk, use.milkUsed || 0, d, milkLitreCost());
  S.beans = bRes.rest;
  S.milk = mRes.rest;
  if ((use.beansNeed || 0) > 0) S.use.beans = [...S.use.beans, use.beansNeed].slice(-hist);
  if ((use.milkNeed || 0) > 0) S.use.milk = [...S.use.milk, use.milkNeed].slice(-hist);

  let foodUsedCost = 0, foodWasteCost = 0;
  const foodLast = {};
  for (const it of FOOD_ITEMS) {
    const sold = use.foodUsed?.[it.id] || 0;
    const need = use.foodNeed?.[it.id] || 0;
    const fRes = consumeBatches(S.food[it.id], sold, d, foodUnitCost(it));
    if (fRes.rest.length) S.food[it.id] = fRes.rest; else delete S.food[it.id];
    foodUsedCost += fRes.usedCost;
    foodWasteCost += fRes.wasteCost;
    if (need > 0) S.use.food[it.id] = [...(S.use.food[it.id] || []), need].slice(-hist);
    if (sold > 0 || fRes.wasted > 0) {
      const row = { sold, wasted: Math.round(fRes.wasted), rev: sold * foodPrice(it), cost: fRes.usedCost, wasteCost: fRes.wasteCost };
      S.stats[it.id] = [...(S.stats[it.id] || []), row].slice(-hist);
    }
    if (sold > 0 || fRes.wasted > 0 || use.out?.foodIds?.[it.id]) {
      foodLast[it.id] = { sold, wasted: Math.round(fRes.wasted), out: !!use.out?.foodIds?.[it.id] };
    }
  }
  const wasteCost = bRes.wasteCost + mRes.wasteCost + foodWasteCost;
  const usedCost = bRes.usedCost + mRes.usedCost + foodUsedCost;
  S.last = {
    day: d,
    beans: bRes.wasted,
    milk: mRes.wasted,
    food: foodLast,
    waste: wasteCost,
    out: use.out || {},
  };
  return { usedCost, wasteCost, last: S.last };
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
  const bWearMul = 1 + (typeof baristaFx === "function" ? clamp(baristaFx("wearPct") / 100, -0.4, 0) : 0);
  for (const [id, it] of wearItems()) {
    wear[id] = Math.min(100, (wear[id] || 0) + cups / it.life * 100 * bWearMul);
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
const qtyText = (kind, q) => (kind === "beans" ? `${dec(q, 1)} кг` : kind === "milk" ? `${dec(q, 1).replace(/,0$/, "")} л` : `${Math.round(q)} шт`);
const expHintText = (list, kind = "food") => {
  const e = minExp(list);
  if (e == null) return "нет на складе";
  const nextDay = state.dayNum + 1;
  const expNext = (list || []).filter((b) => b.q > 0.001 && b.exp <= nextDay).reduce((a, b) => a + b.q, 0);
  if (expNext > 0.01) return `⚠️ ${qtyText(kind, expNext)} истечёт завтра`;
  const left = Math.max(1, e - state.dayNum);
  return `годен ещё ${daysWord(left)}`;
};
const stockBuyBtn = (act, id, q, qtyLbl, unitCost, disc = 0) => {
  const total = Math.round(unitCost * q * (1 - disc)), poor = state.cash < total;
  const dTxt = disc > 0 ? ` <i class="buy-disc">−${Math.round(disc * 100)}%</i>` : "";
  return `<button class="buy-btn" data-action="${act}" data-id="${id}" data-q="${q}" ${poor ? `disabled data-why="Не хватает ${money(total - state.cash)}"` : ""}><b>+${qtyLbl}${dTxt}</b><span>${money(total)}</span></button>`;
};

function supplierBtn(kind, o) {
  const on = state.choices?.[kind] === o.id, extra = on ? 0 : supplierSwitch(kind, o.id).total, poor = extra > 0 && state.cash < extra;
  const unit = Math.round(supUnitCost(kind, o.id) / 10) * 10;
  return `<button class="sup-opt ${on ? "active" : ""}" data-action="switch-supplier" data-group="${kind}" data-id="${o.id}" ${on ? "disabled" : poor ? `disabled data-why="Не хватает ${money(extra - state.cash)}"` : ""}><span><b>${on ? "✓ " : ""}${o.name}</b><small class="muted block">${o.desc}</small>${extra > 0 ? `<small class="block gold">Доплата за остаток (${qtyText(kind, stockSum(state.stock[kind]))}): ${money(extra)}</small>` : ""}</span><b>${money(unit)}/${kind === "beans" ? "кг" : "л"}</b></button>`;
}

function stockCard(kind, title, sub) {
  const S = ensureStockShape(), est = dailyEst(), list = S[kind], have = stockSum(list);
  const avg = est[kind], isBeans = kind === "beans", C = COSTS.stock;
  const unitCost = isBeans ? beansKgCostNow() : milkLitreCostNow();
  const mul = offerMulFor(kind);
  const steps = isBeans ? C.beansSteps : C.milkSteps;
  const target = Math.max(avg * (isBeans ? 3 : 2), 0.1);
  const days = avg > 0 ? have / avg : 0;
  const bad = have <= 0.01 || have < avg * 0.85;
  const last = S.last;
  const offerTag = mul !== 1 ? `<span class="tag ${mul < 1 ? "good" : "bad"}">${mul < 1 ? "🔥" : "📈"} ${mul < 1 ? "−" : "+"}${Math.round(Math.abs(mul - 1) * 100)}%</span>` : "";
  return `
    <div class="up ${bad ? "stock-low" : ""}">
      <div class="stock-top"><b>${title}${offerTag}</b><span class="stock-badge ${have <= 0.01 ? "neg" : bad ? "warn" : "pos"}">${qtyText(kind, have)}</span></div>
      ${sub ? `<span class="muted">${sub}</span>` : ""}
      <p class="stock-words">${stockWords(kind)}</p>
      <div class="gauge ${bad ? "hot" : ""}" role="img" aria-label="На складе ${qtyText(kind, have)}"><i style="width:${clamp(have / target * 100, 0, 100)}%"></i></div>
      <div class="gauge-cap"><span>${expHintText(list, kind)}</span><span>≈ ${qtyText(kind, avg)}/день · ${days >= 1 ? `на ${dec(days, 1)} дн.` : "меньше дня"}</span></div>
      <p class="muted">Цена сейчас: <b>${money(unitCost)}</b> за ${isBeans ? "1 кг" : "1 л"} · хранится ${daysWord(isBeans ? C.beansLife : C.milkLife)}.</p>
      ${last && last[kind] >= 0.1 ? `<p class="note bad">Вчера списано просрочки: ${qtyText(kind, last[kind])}.</p>` : ""}
      ${last?.out?.[kind] ? `<p class="note bad">Вчера закончилось во время смены — упущены заказы.</p>` : ""}
      <div class="buy-row">${steps.map((q) => stockBuyBtn("buy-stock", kind, q, qtyText(kind, q), unitCost, bulkDiscount(steps, q))).join("")}</div>
    </div>`;
}

function foodAnalytics() {
  const S = ensureStockShape();
  const rows = [];
  for (const it of FOOD_ITEMS) {
    const arr = S.stats?.[it.id];
    if (!arr?.length) continue;
    const sum = arr.reduce((a, x) => ({ sold: a.sold + (x.sold || 0), wasted: a.wasted + (x.wasted || 0), rev: a.rev + (x.rev || 0), cost: a.cost + (x.cost || 0), wasteCost: a.wasteCost + (x.wasteCost || 0) }), { sold: 0, wasted: 0, rev: 0, cost: 0, wasteCost: 0 });
    const total = sum.sold + sum.wasted;
    if (!total) continue;
    rows.push({
      it,
      sold: sum.sold,
      wasted: sum.wasted,
      profit: Math.round(sum.rev - sum.cost - sum.wasteCost),
      wasteCost: Math.round(sum.wasteCost),
      wasteRate: sum.wasted / total,
    });
  }
  return rows.sort((a, b) => b.profit - a.profit);
}

function foodReportPanel() {
  const rows = foodAnalytics();
  if (!rows.length) return "";
  const top = rows.slice(0, 3);
  const bad = [...rows].filter((r) => r.wasted > 0).sort((a, b) => b.wasteCost - a.wasteCost).slice(0, 2);
  return `
    <details class="panel fold" data-fold="foodrep" ${UI_OPEN.foodrep ? "open" : ""}>
      <summary>🥐 Витрина за 7 дней: хиты и списания</summary>
      <div class="fold-in">
        <p class="muted">Чистая прибыль еды с учётом себестоимости и списаний:</p>
        ${top.map((r) => `<div class="kv"><span>${r.it.icon} ${r.it.name} <small class="muted">· ${r.sold} шт</small></span><b class="${r.profit >= 0 ? "pos" : "neg"}">${signMoney(r.profit)}</b></div>`).join("")}
        ${bad.length ? `<div class="food-cat">🗑️ Больше всего списаний</div>
          ${bad.map((r) => `<div class="kv"><span>${r.it.icon} ${r.it.name} <small class="muted">· списано ${r.wasted} шт (${Math.round(r.wasteRate * 100)}%)</small></span><b class="neg">−${money(r.wasteCost)}</b></div>`).join("")}
          <p class="muted">Совет: закупай меньше «${bad[0].it.name}»${state.eveningSale ? "" : " или включи вечернюю скидку −30% на складе"}.</p>` : `<p class="muted">Просрочки за неделю не было — отличный контроль остатков.</p>`}
      </div>
    </details>`;
}

function foodCard(it, estQty) {
  const S = ensureStockShape(), list = S.food[it.id] || [], have = stockSum(list);
  const cost = foodUnitCostNow(it), price = foodPrice(it);
  const mul = offerMulFor("food", it.cat), pk = typeof FOOD_PEAKS !== "undefined" && it.peak ? FOOD_PEAKS[it.peak] : null;
  const last = S.last?.food?.[it.id];
  const stat = foodAnalytics().find((r) => r.it.id === it.id);
  const highWaste = stat && stat.wasted >= 3 && stat.wasteRate >= 0.25;
  const bad = have < 1;
  const lifeTag = it.life === 1 ? "на 1 день" : `срок ${daysWord(it.life)}`;
  const offerTag = mul < 1 ? `<span class="tag good">🔥 −${Math.round((1 - mul) * 100)}%</span>` : "";
  const wasteTag = highWaste ? `<span class="tag bad">⚠️ списывается</span>` : "";
  const peakTag = pk ? `<span class="peak-tag">${pk.icon} ${pk.name}</span>` : "";
  return `
    <div class="up ${bad ? "stock-low" : ""}">
      <div class="stock-top"><b>${it.icon} ${it.name}${offerTag}${wasteTag}</b><span class="stock-badge ${have < 1 ? "neg" : have < estQty ? "warn" : "pos"}">${Math.round(have)} шт</span></div>
      <div class="gauge-cap"><span>${have > 0 ? expHintText(list, "food") : "витрина пуста"}</span><span>≈ ${Math.max(1, Math.round(estQty))} шт/день ${peakTag}</span></div>
      <p class="muted">Закуп <b>${money(cost)}</b> → продажа ${money(price)} (+${money(price - cost)}) · ${lifeTag}.</p>
      ${last?.wasted > 0 ? `<p class="muted">Вчера продано ${last.sold} шт, списано ${last.wasted} шт.</p>` : last?.sold > 0 ? `<p class="muted">Вчера продано ${last.sold} шт.${last.out ? " Кончилось до закрытия!" : ""}</p>` : ""}
      <div class="buy-row">${it.steps.map((q) => stockBuyBtn("buy-food", it.id, q, `${q} шт`, cost, bulkDiscount(it.steps, q))).join("")}</div>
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
    const S = ensureStockShape(), est = dailyEst(), tier = foodTier(), foods = unlockedFoodItems();
    const w = state.nextWeather || pickWeather(state.dayNum + 1), d = state.dayNum + 1;
    const stockedKinds = foods.filter((it) => foodQty(it.id) >= 1).length;
    const lockedFoods = FOOD_ITEMS.filter((it) => it.tier > tier);
    const beansOpt = chosen("beans"), milkOpt = chosen("milk");
    const offer = dailyOffer(d);
    const beanOpts = SETUP_STEPS[2].groups[0].options, milkOpts = SETUP_STEPS[2].groups[1].options;
    const cat = UI_OPEN.supCat || "all";
    const pills = [["all", "Все"], ["base", "☕ Основа"], ...(tier >= 1 ? FOOD_CATS.map((c) => [c.id, `${c.icon} ${c.name.split(" ")[0]}`]) : [])];
    const showBase = cat === "all" || cat === "base";
    const showFood = cat === "all" || FOOD_CATS.some((c) => c.id === cat);
    const visFoodCats = cat === "all" ? FOOD_CATS : FOOD_CATS.filter((c) => c.id === cat);
    return `
      <section class="screen">
        ${menuNav("supply")}
        <h2>Закупки и склад</h2>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Запасы на складе</small><b>${money(stockValue())}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="panel compact supply-weather">
          <div class="kv"><span>${weatherIco(w)} День ${d} · ${WEEKDAY_NAMES[weekdayIdx(d)]}</span><b>${w.name}${w.traffic ? ` (${w.traffic > 0 ? "+" : ""}${w.traffic}%)` : ""}</b></div>
          <p class="muted">Оптом на средней и большой кнопках дешевле (−4% / −8%). Лишняя еда и молоко по истечении срока списываются.</p>
        </div>
        ${offer ? `<div class="panel compact offer-card ${offer.pct < 0 ? "good" : "bad"}"><div class="kv"><b>${offer.icon} ${offer.title}</b></div><p class="muted">${offer.text}</p></div>` : ""}
        <div class="sup-pills" role="tablist" aria-label="Фильтр склада">
          ${pills.map(([id, lbl]) => `<button class="sup-pill ${cat === id ? "on" : ""}" role="tab" aria-selected="${cat === id}" data-action="sup-cat" data-id="${id}">${lbl}</button>`).join("")}
        </div>
        ${showBase ? `
        <div class="group">
          <h3>☕ Кофе и молоко</h3>
          ${stockCard("beans", "🫘 Кофе (зерно)", beansOpt?.name)}
          ${stockCard("milk", "🥛 Молоко", milkOpt?.name)}
          <details class="panel fold" data-fold="suppliers" ${UI_OPEN.suppliers ? "open" : ""}>
            <summary>🔄 Сменить поставщика зерна и молока</summary>
            <div class="fold-in sup-list">
              <p class="muted">Перейти на сорт дороже — доплатить разницу за остаток на складе. При переходе на сорт дешевле деньги не возвращаются.</p>
              <p class="muted">Зерно (цена зависит от сорта и влияет на качество кофе):</p>
              ${beanOpts.map((o) => supplierBtn("beans", o)).join("")}
              <p class="muted">Молоко:</p>
              ${milkOpts.map((o) => supplierBtn("milk", o)).join("")}
            </div>
          </details>
        </div>` : ""}
        ${showFood ? `
        <div class="group">
          <h3>🥐 Выпечка, завтраки, сэндвичи и десерты</h3>
          ${tier === 0
            ? `<div class="panel"><p class="muted">Витрина с едой пока не подключена — в подготовке выбран вариант «Без еды».</p><button class="btn small ghost" data-action="open-upgrades">📈 Расширить витрину</button></div>`
            : `<div class="panel compact"><div class="kv"><span>🌙 Скидка −30% после 18:00<br/><span class="muted">распродаём еду с последним днём годности вместо списания</span></span><button class="switch ${state.eveningSale ? "on" : ""}" data-action="toggle-evening-sale" role="switch" aria-checked="${!!state.eveningSale}" aria-label="Вечерняя скидка"><i></i></button></div></div>
               <p class="muted">На витрине <b>${Math.round(totalFoodQty())} шт</b> · позиций ${stockedKinds}/${foods.length} · спрос ≈ ${Math.max(1, Math.round(est.foodTotal))} шт/день.</p>
               ${visFoodCats.map((fc) => {
                 const list = foods.filter((it) => it.cat === fc.id);
                 if (!list.length) return "";
                 return `<div class="food-cat">${fc.icon} ${fc.name}</div>${list.map((it) => foodCard(it, est.foodById[it.id] || 0)).join("")}`;
               }).join("")}
               ${lockedFoods.length ? `<div class="panel compact"><p class="muted">🔒 <b>После «Расширить витрину»:</b> ${lockedFoods.map((it) => `${it.icon} ${it.name}`).join(", ")}.</p><button class="btn small ghost" data-action="open-upgrades">📈 В «Развитие»</button></div>` : ""}`}
        </div>` : ""}
        ${showBase ? `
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
        </div>` : ""}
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
  "morning-order": (el) => { if (applyMorningOrder(el.dataset.id)) { Sound.coin(); haptic(); keepScroll({}); } },
  "sup-cat": (el) => { Sound.click(); UI_OPEN.supCat = el.dataset.id || "all"; keepScroll({}); },
  "buy-stock": (el) => {
    const r = buyStock(el.dataset.id, +el.dataset.q);
    if (!r) return;
    haptic(); Sound.coin();
    const label = el.dataset.id === "beans" ? `🫘 Куплено зерно: +${qtyText("beans", r.qty)}` : `🥛 Куплено молоко: +${qtyText("milk", r.qty)}`;
    keepScroll({ toast: `${label} за ${money(r.total)}` });
  },
  "buy-food": (el) => {
    const r = buyFood(el.dataset.id, +el.dataset.q);
    if (!r) return;
    haptic(); Sound.coin();
    keepScroll({ toast: `${r.it.icon} ${r.it.name}: +${r.qty} шт за ${money(r.total)}` });
  },
  "toggle-evening-sale": () => { Sound.click(); keepScroll({ eveningSale: !state.eveningSale }); },
  "food-price": (el) => {
    const it = FOOD_ITEMS.find((x) => x.id === el.dataset.id);
    if (!it) return;
    const cur = foodPrice(it);
    const next = Math.max(MENU_PRICE_STEP * 3, cur + +el.dataset.d * MENU_PRICE_STEP);
    if (next === cur) return;
    Sound.click();
    keepScroll({ foodPrices: { ...(state.foodPrices || {}), [it.id]: next } });
  },
  "switch-supplier": (el) => {
    const group = el.dataset.group, id = el.dataset.id;
    const r = switchSupplier(group, id);
    if (!r) return;
    Sound.good();
    keepScroll({ toast: `🔄 Новый поставщик: «${findOption(group, id).name}».${r.total > 0 ? ` Доплата за остаток: ${money(r.total)}.` : ""}` });
  },
  service: (el) => { if (serviceNow(el.dataset.id)) { Sound.good(); keepScroll({ toast: "🛠️ ТО сделано, техника как новая." }); } },
  "auto-to": () => { Sound.click(); keepScroll({ autoTo: !state.autoTo }); },
  kaspi: () => { Sound.click(); keepScroll({ kaspi: !state.kaspi }); },
  "tax-auto": (el) => { Sound.click(); keepScroll({ taxAuto: +el.dataset.v }); },
  "move-ask": (el) => { Sound.click(); keepScroll({ moveSel: el.dataset.id }); },
  "move-yes": (el) => { if (moveMain(el.dataset.id)) { Sound.good(); window.scrollTo(0, 0); go({}); } },
};
