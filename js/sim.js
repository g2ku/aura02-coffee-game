// ============================================================
//  Aura02 Coffee — симуляция дня, события, истории, долги
//  Файлы грузятся по порядку: core → sim → ui → main (см. index.html)
// ============================================================

// ---------- Симуляция дня ----------
// Чашки дня открытия. В сохранениях до этапа 21 их нет: на 2-й день берём из истории, дальше поток уже посчитан.
const openCupsFor = (d) => state.openCups || (d === 2 ? state.history.find((h) => h.day === 1)?.served || 35 : 0);

function pickWeather(d) {
  if (d === 1) return { id: "open", icon: "☀️", name: "Ясно — день открытия", traffic: 0 };
  if (d === 2) return WEATHER.find((w) => w.id === ((seasonOf(d).weights.snow || 0) >= 20 ? "snow" : "rain"));
  const wts = seasonOf(d).weights;
  return pickWeighted(WEATHER, (w) => wts[w.id] || 0);
}

// opts: stock — что есть на складе главной (Infinity — не считаем), capMul — поломка от износа
function simulateDay(d, weather, opts = {}) {
  const s = shopStats();
  const plan = DAY_PLANS.find((p) => p.id === state.dayPlan) || DAY_PLANS[0];
  const price = s.price * (1 + (plan.priceMod || 0) / 100) * s.checkMul;
  const brn = curBranch();
  const rep = bonus("reputation"), luck = bonus("luck");
  const priceGap = s.priceGap;
  const weekendPct = d >= 3 && isWeekend(d) ? (locFx().weekend || 0) + (brn ? branchFx("weekendPct") : 0) + (typeof waveFx === "function" ? waveFx("weekendPct", d) : 0) : 0;
  const demand = clamp(1 - 0.9 * priceGap + (s.quality - 60) / 120, 0.25, 1.4);
  const sMgmt = typeof seasonMgmt === "function" ? seasonMgmt(d, s) : null; // этап 39: зима/лето — как подготовился
  const seasonPct = d >= 3 ? seasonOf(d).traffic + (sMgmt ? sMgmt.pct : 0) : 0;
  const rivalMul = typeof waveFx === "function" ? waveFx("rivalMul", d) : 1;
  const rivalEff = d >= 3 ? (brn ? ptExtraPct(brn, d, s.quality) : -Math.round(rivalPct(s, d) * rivalMul)) : 0; // у филиала — конкурент района, соседи, сезон
  const trafficEff = effectSum("traffic") + s.trafficPct + weekendPct + (d >= 3 && isWeekend(d) ? regFx("weekendPct") : 0) + seasonPct + rivalEff + (plan.traffic || 0);

  let target;
  const caps = locCaps(s); // этап 42: потолок локации
  const hype = !brn && OPEN_DECAY[d] ? openCupsFor(d) * OPEN_DECAY[d] : 0; // дни после открытия: гости расходятся постепенно
  if (d === 1) target = s.traffic * (1 + s.attract / 300 + s.promo / 150) * Math.min(demand, 1.1) * s.menuFactor * rand(0.92, 1.08);
  else if (hype) target = hype * (1 + (weather.traffic / 100) * 0.4) * (plan.traffic ? 1 + plan.traffic / 100 : 1) * clamp(demand, 0.3, 1.1) * rand(0.95, 1.05);
  // этап 42: сначала потолок места (бонусы потока его не пробьют), потом цена и качество — дорого для района значит меньше гостей
  else target = Math.min(caps.day, curPop() * s.menuFactor * (1 + trafficEff / 100) * (1 + weather.traffic / 100) * rand(0.9, 1.1)) * clamp(demand, 0.25, 1.15);
  if (!hype) target *= diff().traffic;
  target = Math.max(0, Math.round(target));

  const hourIdx = HOUR_WEIGHTS.map((_, i) => i);
  const perHour = HOUR_WEIGHTS.map(() => 0);
  for (let g = 0; g < target; g++) perHour[pickWeighted(hourIdx, (i) => HOUR_WEIGHTS[i])]++;

  const capacity = Math.max(1, Math.floor(Math.max(5, s.capacity * (1 + effectSum("capacity") / 100)) * (opts.capMul ?? 1)));
  const stock = opts.stock || null;
  const kgCup = beansPerCup(s), bShare = beansShare(s), mlCup = milkPerCup(s), mShare = milkShare(s);
  const use = { beansNeed: 0, beansUsed: 0, milkNeed: 0, milkUsed: 0, foodNeed: {}, foodUsed: {}, out: { foodIds: {} } };
  let beansLeft = stock ? stock.beans : Infinity, milkLeft = stock ? stock.milk : Infinity;
  const foodLeft = stock ? { ...(stock.food || {}) } : null;
  const hadFood = stock ? { ...(stock.food || {}) } : null;
  const foodExpToday = stock ? { ...(stock.foodExpToday || {}) } : {};
  const foods = unlockedFoodItems(), foodSoldMap = {};
  let clearanceSold = 0;
  const cupCost = s.cupCost * (1 + effectSum("cupCost") / 100);
  const nonStockCupCost = (s.nonStockCupCost ?? s.cupCost) * (1 + effectSum("cupCost") / 100);
  const breakdown = s.breakdown + effectSum("breakdown");
  const soft = d <= COSTS.grace.calmDays, noBreak = d <= (state.graceUntil || 0); // первые дни не наказываем, первый месяц без поломок

  const ev = { breakHour: null, blogHour: null, inspectHour: null, tipHour: null, oopsHour: null };
  if (roll(Math.max(0, breakdown - luck / 5)) && !noBreak) ev.breakHour = randInt(1, 10);
  if (d !== 2 && roll(5 + luck / 3 + bonus("charisma") / 4 + regFx("blogger"))) ev.blogHour = randInt(1, 8);
  if (roll(8) && d > (state.cleanUntil || 0) && !soft) ev.inspectHour = randInt(1, 11);
  if (roll(8 + luck / 2)) ev.tipHour = randInt(0, 12);
  if (roll(UNEXPECTED_CHANCE - luck / 6) && !soft) ev.oopsHour = randInt(0, 12);
  if (ev.blogHour !== null) {
    const extraGuests = Math.round(target * 0.15) + 3;
    for (let g = 0; g < extraGuests; g++) perHour[randInt(ev.blogHour, HOUR_WEIGHTS.length - 1)]++;
  }

  // Гости-друзья: больше народу утром/вечером (с вероятностным округлением)
  const mPct = regFx("morningPct"), ePct = regFx("eveningPct");
  if (d >= 3 && (mPct || ePct)) perHour.forEach((n, i) => {
    const x = n * ((i <= 3 ? mPct : 0) + (i >= 8 ? ePct : 0)) / 100;
    perHour[i] += Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);
  });

  // Этап 42: потолок локации — сверх него гости просто не помещаются (без злости и без штрафа к оценке)
  let full = 0;
  perHour.forEach((n, i) => { if (n > caps.hour) { full += n - caps.hour; perHour[i] = caps.hour; } });
  let inDay = perHour.reduce((a, b) => a + b, 0);
  while (inDay > caps.day) { const i = pickWeighted(hourIdx.filter((k) => perHour[k] > 0), (k) => perHour[k]); perHour[i]--; inDay--; full++; }

  let ratingAdj = 0, unexpected = 0, tips = d >= 3 ? regFx("dayTips") : 0;
  const unexpectedList = [];
  const hours = [];
  const t = { guests: 0, served: 0, lost: 0, revenue: 0, cogs: 0, nonStockCogs: 0, pastry: 0 };

  perHour.forEach((guestsIn, i) => {
    let guests = guestsIn;
    const h = OPEN_HOUR + i;
    const events = [];
    let cap = capacity;
    if (ev.breakHour !== null && (i === ev.breakHour || i === ev.breakHour + 1)) {
      cap = Math.floor(cap / 3);
      if (i === ev.breakHour) { events.push("🔧 Кофемашина сломалась! Ремонт 40 000 ₸."); unexpected += 40_000; unexpectedList.push(["Ремонт кофемашины", 40_000]); ratingAdj -= 0.2; }
      else events.push("🔧 Мастер ещё чинит машину…");
    }
    if (i === ev.blogHour) { ratingAdj += 0.2; events.push("📸 Зашёл блогер и выложил сторис — подтянулись гости."); }
    if (i === ev.inspectHour) {
      const compAdj = typeof compPassBonus === "function" ? compPassBonus() : 0;
      const pass = roll(clamp(55 + rep + (s.quality - 50) / 2 + compAdj, 10, 95));
      if (pass) events.push("📋 Пришла проверка. Всё чисто.");
      else { const f = randInt(5, 15) * 10_000; unexpected += f; unexpectedList.push(["Штраф проверки", f]); ratingAdj -= 0.1; events.push(`📋 Проверка нашла нарушения. Штраф ${money(f)}.`); }
    }
    if (i === ev.tipHour) { const tip = randInt(5, 30) * 1000; tips += tip; events.push(`🍀 Щедрые чаевые: ${money(tip)}.`); }
    const oops = i === ev.oopsHour ? UNEXPECTED.filter((x) => freshFor("U:" + x.text, d)) : [];
    if (oops.length) {
      const o = oops[randInt(0, oops.length - 1)];
      noteSeen("U:" + o.text, d);
      unexpected += o.cost; unexpectedList.push([o.text, o.cost]);
      events.push(`💸 ${o.text}: −${money(o.cost)}.`);
    }

    if (plan.closeEarly && i >= HOUR_WEIGHTS.length - plan.closeEarly) { cap = 0; guests = 0; if (i === HOUR_WEIGHTS.length - plan.closeEarly) events.push("🧽 Закрылись на генеральную уборку."); }
    let served = Math.min(guests, cap);
    if (guests - served >= 3) events.push(`😤 Очередь! ${guests - served} гостей ушли.`);
    // зерно: кончилось — гости с кофейными напитками уходят
    if (stock) {
      const beansNeed = served * kgCup;
      use.beansNeed += beansNeed;
      if (beansNeed > beansLeft) {
        const leaveB = beansNeed > 0 ? Math.round(served * bShare * (1 - beansLeft / beansNeed) * COSTS.stock.beansLeaveShare) : 0;
        served = Math.max(0, served - leaveB);
        if (!use.out.beans && (leaveB > 0 || (beansNeed > 0 && beansLeft <= 0.001))) {
          use.out.beans = true; ratingAdj -= 0.35; events.push(STOCK_TEXT.out.beans);
        }
      }
      const bUsed = Math.min(beansLeft, served * kgCup);
      use.beansUsed += bUsed; beansLeft = Math.max(0, beansLeft - bUsed);
    }
    // молоко: кончилось — часть гостей с молочными напитками уходит
    const milkNeed = served * mlCup;
    use.milkNeed += milkNeed;
    if (milkNeed > milkLeft) {
      const leaveM = milkNeed > 0 ? Math.round(served * mShare * (1 - milkLeft / milkNeed) * COSTS.stock.leaveShare) : 0;
      served = Math.max(0, served - leaveM);
      use.milkUsed += milkLeft; milkLeft = 0;
      if (!use.out.milk && leaveM > 0) { use.out.milk = true; events.push(STOCK_TEXT.out.milk); }
    } else { use.milkUsed += milkNeed; milkLeft -= milkNeed; }
    const lost = guests - served;

    // еда: круассаны, сэндвичи, десерты со склада (утро/обед/вечер + вечерняя распродажа)
    let pastrySold = 0, foodRev = 0, foodCogs = 0;
    const period = h <= 11 ? "morning" : h <= 16 ? "lunch" : "evening";
    const es = COSTS.stock.eveningSale;
    const saleOn = !!(stock && es && state.eveningSale && h >= es.hour && foods.some((it) => (foodExpToday[it.id] || 0) >= 1 && (foodLeft[it.id] || 0) >= 1));
    const itemW = (it, boostExp = true) => it.pop * foodPriceFactor(it) * (it.peak === period && typeof FOOD_PEAKS !== "undefined" ? FOOD_PEAKS[period].mul : 1) * (boostExp && saleOn && (foodExpToday[it.id] || 0) >= 1 ? 2.5 : 1);
    let pastryWant = Math.round(served * s.pastry.rate * clamp(foodAvgFactor(), 0.35, 1.35));
    if (saleOn) pastryWant = Math.round(pastryWant * (1 + es.boost));
    if (!stock) {
      pastrySold = Math.round(served * s.pastry.rate * clamp(foodAvgFactor(), 0.35, 1.35));
      foodRev = pastrySold * s.pastry.price;
      foodCogs = pastrySold * s.pastry.cost;
    } else if (pastryWant > 0 && foods.length) {
      const sellItem = (it) => {
        foodLeft[it.id] -= 1;
        use.foodUsed[it.id] = (use.foodUsed[it.id] || 0) + 1;
        foodSoldMap[it.id] = (foodSoldMap[it.id] || 0) + 1;
        pastrySold++;
        if (saleOn && (foodExpToday[it.id] || 0) >= 1) {
          foodExpToday[it.id] -= 1;
          clearanceSold++;
          foodRev += Math.round(foodPrice(it) * (1 - es.disc));
        } else {
          foodRev += foodPrice(it);
        }
      };
      for (let q = 0; q < pastryWant; q++) {
        const want = pickWeighted(foods, (it) => itemW(it, true));
        use.foodNeed[want.id] = (use.foodNeed[want.id] || 0) + 1;
        if ((foodLeft[want.id] || 0) >= 1) {
          sellItem(want);
        } else {
          const avail = foods.filter((it) => (foodLeft[it.id] || 0) >= 1);
          if (avail.length && Math.random() < COSTS.stock.foodSubChance) {
            sellItem(pickWeighted(avail, (it) => itemW(it, true)));
          } else if ((hadFood[want.id] || 0) > 0 || !avail.length) {
            use.out.foodIds[want.id] = true;
          }
        }
      }
      if (pastrySold < pastryWant && !foods.some((it) => (foodLeft[it.id] || 0) >= 1) && !use.out.pastry) {
        use.out.pastry = true; events.push(STOCK_TEXT.out.pastry);
      }
    }
    const revenue = served * price + foodRev;
    if (stock) {
      const nc = served * nonStockCupCost;
      t.nonStockCogs += nc;
      t.cogs += nc;
    } else {
      t.cogs += served * cupCost + foodCogs;
    }
    t.guests += guests; t.served += served; t.lost += lost;
    t.revenue += revenue; t.pastry += pastrySold;
    hours.push({ h, guests, served, lost, revenue, events });
  });

  const lostShare = t.guests ? t.lost / t.guests : 0;
  const rating = Math.round(clamp(
    3 + (s.quality - 60) / 25 - Math.max(0, priceGap) * 1.5 + Math.max(0, -priceGap) * 0.5 + rep / 100 - lostShare * 1.5 + ratingAdj + (plan.rating || 0) + regFx("ratingAdd") + s.ratingAdd,
    1, 5) * 10) / 10;

  const top = s.mix.map((x) => ({ id: x.id, n: Math.round(t.served * x.share) })).sort((a, b) => b.n - a.n);
  const foodTop = Object.entries(foodSoldMap).filter(([, n]) => n > 0).map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
  const tax = t.revenue * CONFIG.taxRate * (1 + effectSum("tax") / 100);
  if (plan.cost) unexpectedList.unshift([`План дня: ${plan.name}`, plan.cost]);
  unexpected += plan.cost || 0;
  const profit = t.revenue + tips - t.cogs - unexpected; // без аренды и налога — они отдельно

  return {
    dayNum: d, weather, hours, totals: t, top, foodTop, clearanceSold, unexpected, unexpectedList, tips, tax, profit, rating, plan: plan.id,
    weekday: weekdayIdx(d), weekendPct, decision: null, decisionLines: [],
    demand, quality: s.quality, capacity, full, caps, effectsToday: state.effects.map((e) => ({ ...e })),
    cashBefore: state.cash, cashAfter: state.cash + profit, at: state.at, use,
  };
}

function startDay() {
  const dayNum = state.dayNum + 1;
  const weather = state.nextWeather || pickWeather(dayNum);
  // этап 16: поставка на склад и поломки от износа — только когда играем на главной
  const mainPlayed = atMain();
  const broke = mainPlayed ? wearMorning() : { cap: 1, cost: 0, events: [] };
  const day = simulateDay(dayNum, weather, mainPlayed ? { stock: stockMorning(dayNum), capMul: broke.cap } : {});
  if (broke.events.length) day.hours[0].events.unshift(...broke.events);
  if (typeof compCheckDeadlines === "function") {
    const cr = compCheckDeadlines(dayNum);
    if (cr.totalFine > 0) {
      day.unexpected += cr.totalFine;
      day.unexpectedList.push(...cr.list);
      day.hours[0].events.unshift(...cr.events);
    }
  }
  day.reg = rollRegularVisit(dayNum, weather); // постоянный гость дня (js/guests.js)
  const gmix = typeof guestMix === "function" ? guestMix(dayNum) : null; // публика дня (этап 39)
  if (day.full > 0) { // этап 42: упёрлись в потолок места
    const hi = day.hours.reduce((m, h, i, arr) => (h.served > arr[m].served ? i : m), 0);
    day.hours[hi].events.push(`🚪 Зал полон: ${day.full} ${plural(day.full, "гость прошёл", "гостя прошли", "гостей прошли")} мимо — больше ~${day.caps.day} в день это место не вмещает.`);
  }
  if (gmix) { day.mix = gmix.id; day.hours[0].events.unshift(`${gmix.icon} Публика дня: ${gmix.name}. ${gmix.desc}`); }
  day.morningPick = state.morningPick?.day === dayNum ? state.morningPick : null;
  const s = shopStats();
  day.facts = dayFacts(day, s); // «Почему так» (js/advice.js)
  day.share = dayShareOfBills(dayNum); // доля аренды и зарплат за этот день
  const brn = curBranch();

  let pop = curPop();
  const hype = !brn && OPEN_DECAY[dayNum] && openCupsFor(dayNum);
  if (hype) pop = day.totals.served / diff().traffic;
  if (dayNum >= 2 && !hype) pop = nextPop(pop, day.rating, s, day.demand);
  if (dayNum === 1 && !brn) state.openCups = day.totals.served;
  const plan = DAY_PLANS.find((p) => p.id === state.dayPlan) || DAY_PLANS[0];
  pop += plan.pop || 0;

  // Кот приводит постоянных гостей
  if (!brn && state.decor?.cat && dayNum % 7 === 0) pop += 1;

  // Остальные точки сети работают сами (главная — когда играешь на филиале)
  const played = state.at || "main";
  const net = [];
  let branches = branchList();
  let mainPop = state.pop, mainAuto = null;
  if (brn) {
    mainAuto = autoDay("main", dayNum, weather);
    mainPop = mainAuto.pop;
    net.push({ ...mainAuto, name: pointById("main").name, icon: "☕" });
  }
  branches = branches.map((b) => {
    if (b.id === played) return noteBranchDay(b, { pop, rating: day.rating, guests: day.totals.guests, revenue: day.totals.revenue, cogs: day.totals.cogs, profit: day.totals.revenue - day.totals.cogs });
    const r = autoDay(b.id, dayNum, weather);
    net.push({ ...r, name: pointById(b.id).name, icon: pointById(b.id).icon });
    return noteBranchDay(b, r);
  });
  if (typeof tickBranchIssues === "function") {
    const bi = tickBranchIssues(branches, dayNum);
    branches = bi.branches;
    if (bi.note) day.hours[day.hours.length - 1].events.push(bi.note);
  }
  const brRev = net.reduce((a, r) => a + r.revenue, 0);
  const brCogs = net.reduce((a, r) => a + r.cogs, 0);
  if (net.length) {
    day.net = net.map((r) => ({ id: r.id, name: r.name, icon: r.icon, guests: r.guests, lost: r.lost, revenue: r.revenue, profit: r.profit, rating: r.rating }));
    day.branchProfit = brRev - brCogs;
    day.cashAfter += day.branchProfit;
    day.tax += brRev * CONFIG.taxRate;
  }
  // этап 16: списание склада (зерно, молоко, еда — без повторного списания денег с кассы), просрочка, эквайринг, ТО и поломки
  const brWaste = brCogs * COSTS.stock.autoWaste;
  let mainWaste = 0;
  if (mainPlayed) {
    const stRes = stockEvening(dayNum, day.use);
    day.totals.cogs = day.totals.nonStockCogs + stRes.usedCost;
    day.stockUsed = stRes.usedCost;
    day.stockWaste = stRes.wasteCost;
    mainWaste = stRes.wasteCost;
  } else {
    shiftStockExp();
  }
  const waste = mainWaste + brWaste;
  const worn = wearEvening(mainPlayed ? day.totals.served : mainAuto?.served || 0);
  if (worn.events.length) day.hours[day.hours.length - 1].events.push(...worn.events);
  const maint = broke.cost + worn.cost;
  const fees = (day.totals.revenue + brRev) * feeRate();
  day.ops = [[FEE_ROW, fees], ["🗑️ Списания: просрочка со склада", waste], ["🛠️ Обслуживание и ремонт техники", maint]].filter(([, v]) => v >= 1);
  day.profit = day.totals.revenue + day.tips - day.totals.cogs - day.unexpected - fees - waste - maint;
  day.cashAfter = day.cashBefore + day.profit + (day.stockUsed || 0) + mainWaste + (day.branchProfit || 0);
  day.atName = pointById(played).name;
  if (typeof rollCraftOrder === "function") day.craft = rollCraftOrder(dayNum);

  // Конкурент: если ты лучше — его дела хуже
  if (rivalActive()) {
    const rv = rivalNow(dayNum);
    const r = { ...state.rival };
    const diff = (mainAuto ? mainAuto.rating : day.rating) - rv.rating;
    r.health = clamp(r.health - Math.max(0, diff) * 5 + Math.max(0, -diff) * 3 - (dayNum <= (r.counterUntil || 0) ? 1.5 : 0), 0, 100);
    state.rival = r;
  }

  // Настроение команды: загрузка утомляет (команда главной — только когда играем на ней)
  syncTeam();
  const fatigueMul = typeof waveFx === "function" ? waveFx("fatigueMul", dayNum) : 1;
  const load = clamp(day.totals.served / Math.max(1, day.capacity * HOUR_WEIGHTS.length * 0.55) * fatigueMul, 0, 1.4);
  if (typeof ownerDailyTick === "function") {
    const oEv = ownerDailyTick(dayNum, load);
    if (oEv.length) day.hours[0].events.push(...oEv);
  }
  if (!brn && typeof baristaTickDay === "function") {
    const bEv = baristaTickDay();
    if (bEv.length) day.hours[0].events.push(...bEv);
  }
  if (!brn && typeof maybeAddReview === "function") {
    const rv = maybeAddReview(day, s);
    if (rv) day.hours[day.hours.length - 1].events.push(`⭐ Новый отзыв в 2ГИС (${rv.stars}★): «${rv.text.slice(0, 46)}…»`);
  }
  const team = brn ? state.team : state.team.map((m) => {
    const drain = load * TEAM.loadPenalty * (1 + clamp((typeof baristaTraitOf === "function" ? baristaTraitOf(m)?.fx?.moodDrainPct || 0 : 0) / 100, -0.4, 0));
    return { ...m, mood: Math.round(clamp(m.mood + TEAM.dailyBase - drain + rand(-2, 2), 0, 100)) };
  });
  const cleanUntil = plan.cleanDays ? dayNum + plan.cleanDays : state.cleanUntil;

  // Ситуация во время дня
  if (dayNum > COSTS.grace.calmDays && roll(DAY_DECISION_CHANCE)) {
    const pool = DAY_DECISIONS.filter((x) => (x.needs !== "staff" || hasHired()) && (x.needs !== "food" || foodTier() > 0) && freshFor("D:" + x.id, dayNum));
    if (pool.length) {
      const pick = pool[randInt(0, pool.length - 1)];
      noteSeen("D:" + pick.id, dayNum);
      day.decision = { id: pick.id, hour: randInt(2, 10), result: null };
    }
  }
  const effects = state.effects.map((e) => ({ ...e, daysLeft: e.daysLeft - 1 })).filter((e) => e.daysLeft > 0);

  const L = { ...state.ledger };
  const t = day.totals;
  L.days++; L.guests += t.guests; L.served += t.served; L.lost += t.lost; L.pastry += t.pastry;
  L.revenue += t.revenue; L.tips += day.tips; L.cogs += t.cogs; L.unexpected += day.unexpected; L.taxAccrued += day.tax;
  L.waste = (L.waste || 0) + waste; L.acq = (L.acq || 0) + fees; L.maint = (L.maint || 0) + maint;
  if (mainPlayed) { L.stockUsed = (L.stockUsed || 0) + (day.stockUsed || 0); L.stockWaste = (L.stockWaste || 0) + mainWaste; }
  L.branchRevenue = (L.branchRevenue || 0) + brRev; L.branchCogs = (L.branchCogs || 0) + brCogs;
  L.ratingSum += day.rating;
  if (!L.best || day.profit > L.best.profit) L.best = { day: dayNum, profit: day.profit, served: t.served };
  if (!L.worst || day.profit < L.worst.profit) L.worst = { day: dayNum, profit: day.profit, served: t.served };

  // оценка главной точки в общем рейтинге: если играли на филиале — её автоматический рейтинг
  const mainRating = mainAuto ? mainAuto.rating : day.rating;
  window.scrollTo(0, 0);
  go({
    screen: "day", day, dayShown: 0, dayNum, pop: brn ? mainPop : pop, effects, event: null, nextWeather: null, toast: "",
    dayPlan: "normal", morningPick: null, cleanUntil, bestCups: Math.max(state.bestCups || 0, t.served), team, branches,
    cash: day.cashAfter,
    taxOwed: state.taxOwed + day.tax,
    ledger: L,
    ratings: [...state.ratings, mainRating],
    history: [...state.history, { day: dayNum, served: t.served, profit: day.profit, br: day.branchProfit || 0, rating: day.rating }],
  });
  if (state.taxAuto) { autoReserve(day.tax); save(); }
  if (typeof contractTickDay === "function") {
    const cMsg = contractTickDay({ ...day, dayNum }, s);
    if (cMsg) { day.hours[day.hours.length - 1].events.push(cMsg); state.toast = cMsg; save(); }
  }
  if (typeof streakTickDay === "function") {
    const sMsg = streakTickDay(day);
    if (sMsg) { day.hours[day.hours.length - 1].events.push(sMsg); save(); }
  }
  if (typeof duelTickDay === "function") {
    const dMsg = duelTickDay(day);
    if (dMsg) { day.hours[day.hours.length - 1].events.push(dMsg); state.toast = dMsg; save(); }
  }
  if (typeof comboToday === "function" && comboToday()) {
    const cm = comboToday();
    const ev = comboEval(cm.drink, cm.food, dayNum, weather);
    if (ev.score === 2) {
      const ck = `${cm.drink}+${cm.food}`;
      if (!Array.isArray(state.comboBook)) state.comboBook = [];
      if (!state.comboBook.includes(ck)) { state.comboBook = [...state.comboBook, ck]; save(); }
    }
  }
  if (typeof regDriftDay === "function") {
    const rMsg = regDriftDay(day, s, dayNum);
    if (rMsg) { day.hours[day.hours.length - 1].events.push(rMsg); state.toast = rMsg; save(); }
  }
  if (typeof checkLadderProgress === "function") {
    const lMsgs = checkLadderProgress();
    if (lMsgs.length) { day.hours[day.hours.length - 1].events.push(...lMsgs); state.toast = lMsgs[lMsgs.length - 1]; save(); }
  }
}
// ---------- После дня: отчёт, налог, событие ----------
function afterDayQueue() {
  const q = [];
  if (state.dayNum % CONFIG.monthDays === 0) q.push("report");
  if (state.graceUntil && state.dayNum === state.graceUntil) q.push("graceend");
  if (state.dayNum % CONFIG.taxPeriod === 0 || (state.taxLater && state.dayNum >= state.taxLater.day)) q.push("tax");
  q.push("event");
  return q;
}

// Деньги кончились: пробуем взять из налоговой копилки
function coverFromReserve() {
  if (state.cash >= 0) return "";
  const need = -state.cash;
  const take = Math.min(need, state.taxReserve);
  if (!take) return "";
  state.cash += take; state.taxReserve -= take; flow("reserve", -take);
  return `Не хватило денег — взяли ${money(take)} из копилки на налог.`;
}

function closeMonth() {
  let L = state.ledger;
  const bills = monthlyBills(state.dayNum);
  const vat = vatFor(L);
  // этап 21: бонусы игры (L.eventIncome) в прибыль не входят — месяц «в плюсе» и доля инвестора считаются по самой кофейне
  const opProfit = L.revenue + L.tips + (L.offline || 0) + (L.branchRevenue || 0) - L.cogs - (L.branchCogs || 0) - L.unexpected - L.events - (L.team || 0) - (L.style || 0) - (L.waste || 0) - (L.acq || 0) - (L.maint || 0);
  const beforeInvestor = opProfit - bills.total - L.taxAccrued - L.upgrades - vat;
  const investorCut = state.investor?.success && beforeInvestor > 0 ? beforeInvestor * INVESTOR_OFFER.share / 100 : 0;
  state.cash -= bills.total + investorCut + vat;
  state.loans = (state.loans || []).map((l) => ({ ...l, monthsLeft: l.monthsLeft - 1 })).filter((l) => l.monthsLeft > 0);
  if (beforeInvestor > 0) state.plusMonths = (state.plusMonths || 0) + 1;
  const note = coverFromReserve();
  L = state.ledger;
  const report = {
    month: state.reports.length + 1, from: L.startDay, to: state.dayNum, ...L, bills, vat, investorCut,
    net: beforeInvestor - investorCut, cashEnd: state.cash, reserveEnd: state.taxReserve, note,
    avgRating: L.days ? L.ratingSum / L.days : 0,
  };
  state.reports = [...state.reports, report];
  state.ledger = emptyLedger(state.dayNum + 1, state.cash);
  const warn = vatCheck();
  if (warn) report.note = [report.note, warn].filter(Boolean).join(" ");
  return report;
}

function payTax() {
  let second = false; // вторая часть рассрочки уже не переносится
  if (state.taxLater && state.dayNum >= state.taxLater.day) { state.taxOwed += state.taxLater.amt; state.taxLater = null; second = true; }
  const owed = state.taxOwed;
  const fromReserve = Math.min(owed, state.taxReserve);
  let rest = owed - fromReserve;
  let penalty = 0, later = 0, deferred = false;
  state.taxReserve -= fromReserve;
  if (rest > 0) {
    // «Налоговая стена» (этап 11): если после налога не хватит на платежи месяца — платим не меньше половины, остальное через месяц без пени
    const keep = monthlyBills().total + vatEstimate();
    if (state.cash - rest >= keep || second || state.taxLater) {
      if (state.cash >= rest) state.cash -= rest;
      else { penalty = Math.round(rest * 0.2); state.cash -= rest + penalty; }
    } else if (state.cash >= rest / 2) {
      const now = Math.min(rest, Math.max(Math.ceil(rest / 2 / 1000) * 1000, Math.floor((state.cash - keep) / 1000) * 1000));
      later = rest - now;
      state.cash -= now; rest = now;
      if (later > 0) state.taxLater = { amt: later, day: state.dayNum + CONFIG.monthDays };
    } else {
      // этап 17: денег меньше половины — налоговая даёт отсрочку на месяц целиком, но с пеней
      deferred = true;
      later = Math.round(rest * (1 + COSTS.taxDeferFine));
      state.taxLater = { amt: later, day: state.dayNum + CONFIG.monthDays };
      rest = 0;
    }
  }
  state.taxOwed = 0;
  if (rest > 0) flow("taxPaid", rest + penalty);
  if (penalty) flow("penalty", penalty);
  if (!penalty && !deferred && owed > 0) state.cleanTax = (state.cleanTax || 0) + 1;
  return { owed, fromReserve, fromCash: rest, penalty, later, deferred, cashEnd: state.cash };
}

function proceed() {
  const q = [...(state.queue || [])];
  coverFromReserve();
  if (state.cash < 0) { window.scrollTo(0, 0); return go({ queue: q, screen: "rescue", loanMode: "rescue", rescueMsg: "" }); }
  while (q.length) {
    const step = q.shift();
    if (step === "report") { const report = closeMonth(); window.scrollTo(0, 0); return go({ queue: q, screen: "report", report }); }
    if (step === "graceend") { window.scrollTo(0, 0); return go({ queue: q, screen: "graceend" }); }
    if (step === "tax") { const taxResult = payTax(); window.scrollTo(0, 0); return go({ queue: q, screen: "taxpaid", taxResult }); }
    if (step === "event") {
      const e = nextEvent();
      if (e) { if (e.id !== "chain") noteSeen(e.id); notify(e.type === "good" ? "success" : "warning"); window.scrollTo(0, 0); return go({ queue: q, screen: "event", event: { id: e.id, result: null, data: e.id === "chain" ? e : null }, lastEventDay: state.dayNum }); }
    }
  }
  const note = coverFromReserve();
  if (state.cash < 0) { window.scrollTo(0, 0); return go({ queue: [], screen: "rescue", loanMode: "rescue", rescueMsg: "" }); }
  const { msgs, won } = checkGoals();
  window.scrollTo(0, 0);
  if (won) return go({ queue: [], screen: "victory", won: true, nextWeather: pickWeather(state.dayNum + 1), toast: msgs.join("<br/>") });
  const tw = daysToTax() === COSTS.taxWarn ? taxWarnText() : "";
  const fixTo = state.fixTo; // игрок нажал «исправить» в итогах дня — после отчёта и событий открываем нужный экран
  go({ queue: [], screen: "hub", fixTo: "", nextWeather: pickWeather(state.dayNum + 1), toast: [note, tw, ...msgs].filter(Boolean).join("<br/>") });
  if (fixTo && typeof actions !== "undefined") actions[fixTo]?.();
}

// ---------- Этап 23: защита от повторов ----------
// state.evSeen = { ключ события: день }. Ключи: id ночного события, "D:id" — ситуация дня, "U:текст" — мелкая трата
const freshFor = (key, day = state.dayNum) => day - (state.evSeen?.[key] ?? -999) >= EVENT_REPEAT_DAYS;
const noteSeen = (key, day = state.dayNum) => { state.evSeen = { ...(state.evSeen || {}), [key]: day }; };

// ---------- События между днями ----------
function nextEvent() {
  if (state.dayNum === 1) return EVENTS.find((e) => e.id === "first_review");
  const due = opsEvent(); // этап 16: индексация аренды и просьба о прибавке
  if (due) return due;
  if ((state.team || []).some((m) => m.mood < TEAM.quitBelow) && state.dayNum - (state.lastQuitDay ?? -99) >= Math.max(TEAM.quitCooldown, EVENT_REPEAT_DAYS) && roll(45)) {
    state.lastQuitDay = state.dayNum;
    return EVENTS.find((e) => e.id === "quit");
  }
  const ev = (id) => EVENTS.find((e) => e.id === id);
  if (!state.rival && state.dayNum >= (state.rivalDay || 24)) {
    const name = RIVAL.names[randInt(0, RIVAL.names.length - 1)];
    state.rival = { name, price: rand(0.85, 1.1), quality: randInt(45, 70), health: RIVAL.health, scouted: false, counterUntil: 0, nextMove: state.dayNum + EVENT_REPEAT_DAYS, strategy: null, stratUntil: 0, since: state.dayNum };
    return ev("rival_open");
  }
  if (rivalActive() && state.rival.health <= 0) { state.rival = { ...state.rival, closed: true }; return ev("rival_closed"); }
  if (rivalActive() && state.dayNum >= state.rival.nextMove) {
    const st = RIVAL.strategies[randInt(0, RIVAL.strategies.length - 1)];
    const r = { ...state.rival, strategy: st, stratUntil: state.dayNum + st.days, nextMove: state.dayNum + EVENT_REPEAT_DAYS + randInt(0, 7) };
    if (st.days === 0) { r.price = clamp(r.price + st.price, 0.6, 1.5); r.quality = clamp(r.quality + st.quality, 20, 95); }
    state.rival = r;
    return ev("rival_move");
  }
  // Сюжетные цепочки
  if (state.chain && state.dayNum >= state.chain.nextDay) return chainEvent();
  if (!state.chain && state.dayNum >= CHAIN_MIN_DAY && state.dayNum - (state.lastEventDay ?? -99) > EVENT_COOLDOWN && roll(CHAIN_START_CHANCE + (state.fr?.circles ? CHAIN_CIRCLE_BONUS : 0))) {
    const days = state.chainDays || {};
    const pool = CHAINS.filter((c) => {
      if (state.dayNum < c.minDay) return false;
      if (c.char && c.char !== state.characterId) return false;
      if (c.city && c.city !== curCity().id) return false; // истории своего города (этап 14)
      if (c.points && pointCount() < c.points) return false; // события сети
      if ((state.fr?.circles || 0) < (c.circle || 0)) return false; // только после стольких продаж сети
      if (c.season && ![].concat(c.season).includes(seasonKey(state.dayNum + 1))) return false;
      if (days[c.id] === undefined) return true;
      return c.repeatable !== false && state.dayNum - days[c.id] >= (c.repeatAfter || CHAIN_REPEAT_AFTER);
    });
    if (pool.length) {
      const mine = pool.filter((c) => c.char);
      // сначала то, чего игрок ещё не видел ни в одном круге; истории своего города — охотнее
      const unseen = pool.filter((x) => !state.seenChains?.[x.id]);
      const rest = unseen.length ? unseen : pool;
      const local = rest.filter((x) => x.city);
      const mineNew = rest.filter((x) => x.char);
      const from = mineNew.length && mine.length && roll(60) ? mineNew : local.length && roll(60) ? local : rest;
      const c = from[randInt(0, from.length - 1)];
      state.seenChains = { ...(state.seenChains || {}), [c.id]: true };
      state.chain = { id: c.id, step: "start", flags: {}, startIdx: state.ratings.length, nextDay: state.dayNum };
      return chainEvent();
    }
  }
  if (state.dayNum - (state.lastEventDay ?? -99) <= EVENT_COOLDOWN) return null;
  if (state.dayNum < COSTS.grace.calmDays) return null;
  if (!roll(NIGHT_EVENT_CHANCE * (0.7 + 0.3 * diff().badEvents))) return null;
  const blocked = new Set(state.effects.map((e) => e.source));
  const season = seasonKey(state.dayNum + 1);
  const pool = EVENTS.filter((e) => !blocked.has(e.id) && freshFor(e.id) && (!e.season || e.season.includes(season))
    && (!e.requires || (e.requires === "brotherLoan" && hasLoan("brother")) || (e.requires === "food" && foodTier() > 0)));
  const soft = state.dayNum <= SOFT_DAYS ? pool.filter((e) => e.type === "good") : pool; // мягкая первая неделя (этап 20)
  if (!soft.length) return null;
  const luck = bonus("luck");
  return pickWeighted(soft, (e) => {
    const om = typeof ownerEventWeightMul === "function" ? ownerEventWeightMul(e.type) : 1;
    return (e.type === "good" ? e.weight * (1 + luck / 40) : e.weight * diff().badEvents) * om;
  });
}

// Событие из цепочки: собираем шаг (или развязку) в обычный вид события
function chainEvent() {
  const ch = state.chain;
  const def = CHAINS.find((c) => c.id === ch.id);
  const step = def.steps[ch.step];
  let view = step;
  if (step.variants) {
    const rs = state.ratings.slice(ch.startIdx);
    const ctx = { flags: ch.flags, avgRating: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : avgRating(), quality: shopStats().quality, cash: state.cash };
    view = step.variants.find((v) => v.when(ctx));
  }
  const { when, ...plain } = view;
  return { ...plain, id: "chain", chainId: ch.id, weight: 0 };
}
// Текущее событие на экране
const currentEvent = () => state.event?.data || eventView(EVENTS.find((x) => x.id === state.event.id));
const choiceCost = (c) => (c.cost || 0) + (c.rentDeposit ? monthlyBills().rent * c.rentDeposit : 0);

function eventView(e) {
  const r = state.rival;
  const own = opsEventView(e);
  if (own) return own;
  if (e.id === "rival_open") return { ...e, title: `Рядом открылся «${r.name}»`, text: `Через два дома открылась кофейня «${r.name}». Новая вывеска, очередь на открытии. Часть твоих гостей пойдёт посмотреть.` };
  if (e.id === "rival_move" && r?.strategy) return { ...e, icon: r.strategy.icon, title: `«${r.name}»: новый ход`, text: `Конкурент ${r.strategy.text}.${r.strategy.days ? ` Это на ${daysWord(r.strategy.days)}.` : ""}` };
  if (e.id === "rival_closed") return { ...e, text: `«${r.name}» не выдержал конкуренции и закрылся. Их постоянные гости ищут, где теперь пить кофе.` };
  if (e.id === "quit") {
    const m = [...(state.team || [])].sort((a, b) => a.mood - b.mood)[0];
    if (m) {
      const f = typeof bform === "function" ? bform(m, "", "а") : "(а)";
      const ico = typeof baristaIco === "function" ? baristaIco(m, "inl") : moodFace(m.mood);
      return { ...e, title: `${m.name} хочет уйти`, text: `${ico} ${m.name} (стаж ${m.days || 1} дн.): «Я выгорел${f}. Слишком много работы и никакой благодарности. Это мой последний день».` };
    }
  }
  if (e.id === "sick" && shopStats().solo) {
    return { ...e, title: "Ты простудился", text: "Голова раскалывается, голос пропал. Ты один за стойкой — придётся работать медленнее." };
  }
  return e;
}

function effectText(kind, value) {
  const good = kind === "traffic" || kind === "capacity" || kind === "quality" ? value > 0 : value < 0;
  return `<span class="${good ? "pos" : "neg"}">${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}${kind === "quality" ? "" : "%"} ${EFFECT_LABELS[kind]}</span>`;
}

function applyChoice(e, idx) {
  const c = e.choices[idx];
  let effects = c.effects || [], text = "", rollOk = true; // у выбора «Работать как обычно» (история критика) эффектов нет
  if (c.roll) {
    const ok = roll(rollChance(c.roll));
    rollOk = ok;
    effects = (ok ? c.effects : (c.fail || c.effects)) || [];
    text = ok ? c.okText : c.failText;
    notify(ok ? "success" : "error");
  } else haptic("medium");
  const totalCost = choiceCost(c);
  // опыт: закрытая история и хорошее событие (до копирования кассы — уровень может дать деньги)
  if (e.id === "chain" && !c.next) addXp(XP.chain, { nosave: true });
  else if (e.type === "good" && e.id !== "chain") addXp(XP.goodEvent, { nosave: true });

  const L = { ...state.ledger };
  let cash = state.cash - totalCost;
  L.events += totalCost;
  let pop = state.pop;
  const newEffects = [...state.effects];
  const lines = [];
  if (totalCost) lines.push(`💸 −${money(totalCost)}`);
  let rentPct = state.rentPct || 0;
  let loans = state.loans;
  let team = state.team;
  if (c.rivalScout && state.rival) { state.rival = { ...state.rival, scouted: true }; lines.push(`🕵️ Разведка: цены ${state.rival.price > 1 ? "выше" : "ниже"} рынка на ${Math.abs(Math.round((state.rival.price - 1) * 100))}%, качество кофе ${state.rival.quality}/100.`); }
  if (c.rivalCounter && state.rival) { state.rival = { ...state.rival, counterUntil: state.dayNum + RIVAL.counterDays }; lines.push(`📣 На ${daysWord(RIVAL.counterDays)} конкурент забирает в 2,5 раза меньше гостей.`); }
  if (c.staffMood || c.staffReplace) {
    const low = [...team].sort((a, b) => a.mood - b.mood)[0];
    team = team.map((m) => m !== low ? m : c.staffMood ? { ...m, mood: c.staffMood } : null).filter(Boolean);
    if (c.staffReplace && low) {
      const used = new Set(team.map((m) => m.name).concat(low.name));
      const free = STAFF_NAMES.filter((n) => !used.has(n));
      const name = free[randInt(0, free.length - 1)] || `Бариста ${team.length + 1}`;
      const nb = typeof enrichBarista === "function" ? enrichBarista({ name, mood: 60, days: 1, story: 0 }, team.length) : { name, mood: 60 };
      team.push(nb);
      const leftW = typeof bform === "function" ? bform(low, "ушёл", "ушла") : "ушёл(ла)";
      const newW = typeof bform === "function" ? bform(nb, "Новенький", "Новенькая") : "Новенькая(ий)";
      lines.push(`👋 ${low.name} ${leftW}. ${newW} — ${name}.`);
    } else if (low) lines.push(`${low.name} остаётся ${moodFace(c.staffMood)}`);
  }
  if (c.raise || c.rent) {
    const r = opsChoice(c);
    team = r.team; rentPct = r.rentPct; lines.push(...r.lines);
  }
  if (c.repayBrother) {
    loans = repayLoan(loans, "brother", c.repayBrother);
    lines.push("📞 Брат доволен. Долг стал меньше.");
  }
  let taxOwed = state.taxOwed;
  for (const ef of effects) {
    if (ef.kind === "order") { // этап 23: крупный заказ идёт в выручку и себестоимость, а не в «подарки»
      const o = orderNumbers(ef);
      cash += o.revenue - o.cogs; taxOwed += o.tax;
      L.revenue += o.revenue; L.cogs += o.cogs; L.taxAccrued += o.tax;
      lines.push(`📦 ${o.cups} стаканов по ${money(o.price)}: +${money(o.revenue)}, сырьё −${money(o.cogs)}`);
    } else if (ef.kind === "cash") {
      cash += ef.value;
      if (ef.value > 0) L.eventIncome += ef.value; else L.events += -ef.value;
      lines.push(`${ef.value > 0 ? "💰" : "💸"} ${signMoney(ef.value)}`);
    } else if (ef.kind === "pop") { pop += ef.value; lines.push(`🙂 +${popWord(ef.value)} в день`); }
    else if (ef.kind === "rentPct") { rentPct += ef.value; lines.push(`<span class="neg">🏠 Аренда +${ef.value}% навсегда</span>`); }
    else {
      newEffects.push({ kind: ef.kind, value: ef.value, daysLeft: ef.days, source: e.id, icon: e.icon, title: e.title });
      lines.push(`${effectText(ef.kind, ef.value)} на ${daysWord(ef.days)}`);
    }
  }
  if (!effects.length && !totalCost && !c.next && !lines.length) lines.push("Обошлось без последствий.");
  // Цепочка: запоминаем решение и назначаем следующий шаг
  let chain = state.chain, chainsDone = state.chainsDone || [], chainDays = state.chainDays || {};
  // Выбор сразу даёт улучшение
  let upgrades = state.upgrades;
  if (c.grantUpgrade) {
    const u = UPGRADES.find((x) => x.id === c.grantUpgrade);
    const lvl = upLevel(u.id);
    if (lvl < u.levels.length) { const add = u.monthly ? upMonthlyAdd(u.id) : 0; upgrades = { ...upgrades, [u.id]: lvl + 1 }; lines.push(`${u.icon} ${u.name}${add ? ` (+${money(add)}/мес)` : ""}`); }
    else lines.push(`${u.icon} У тебя уже максимум — но приятно, что предложили.`);
  }
  if (e.id === "chain" && chain) {
    const flags = { ...chain.flags, ...((rollOk ? c.flag : c.failFlag || c.flag) || {}) };
    if (c.next) { chain = { ...chain, flags, step: c.next.step, nextDay: state.dayNum + c.next.inDays }; lines.push(`⏳ Продолжение через ${daysWord(c.next.inDays)}…`); }
    else { chainsDone = [...chainsDone, chain.id]; chainDays = { ...chainDays, [chain.id]: state.dayNum }; chain = null; }
  }
  go({ cash, taxOwed, pop, loans, team, chain, chainsDone, chainDays, upgrades, rentPct, ledger: L, effects: newEffects, event: { ...state.event, result: { text, lines, choice: c.label } } });
}

// ---------- Долги: взять / вернуть ----------
function repayLoan(loans, kind, amount) {
  return (loans || []).map((l) => {
    if (l.kind !== kind) return l;
    const left = l.monthly * l.monthsLeft - amount;
    return left <= 1 ? null : { ...l, monthly: left / l.monthsLeft };
  }).filter(Boolean);
}

function takeLoan(id, amount) {
  const L = LOANS.find((x) => x.id === id);
  if (loanBlocked(L)) return;
  const ok = roll(loanChance(L));
  let msg;
  if (!ok) {
    notify("error");
    msg = L.id === "bank" ? L.no : L.no || "Отказали.";
    const patch = { rescueMsg: `❌ ${msg}` };
    if (L.id === "bank") patch.bankTriedDay = state.dayNum;
    if (L.id === "brother") patch.brotherUses = state.brotherUses + 1;
    return keepScroll(patch);
  }
  notify("success");
  logEv("n", L.id, kilo(amount));
  const total = amount * (1 + L.rate * L.months / 12);
  const loan = { id: `${L.id}-${state.dayNum}`, kind: L.id, title: L.name, icon: L.icon, monthly: total / L.months, monthsLeft: L.months, principal: amount };
  msg = L.id === "brother" ? `📞 ${L.yes[state.brotherUses] || L.yes[0]}` : `${L.icon} Одобрено!`;
  flow("loanIn", amount);
  keepScroll({
    cash: state.cash + amount, loans: [...(state.loans || []), loan], hadDebt: true,
    brotherUses: L.id === "brother" ? state.brotherUses + 1 : state.brotherUses,
    rescueMsg: `✅ ${msg} +${money(amount)}. Платёж ${money(loan.monthly)} в месяц, ${L.months} мес.`,
  });
}

function sellUpgrade(id) {
  const u = UPGRADES.find((x) => x.id === id);
  const lvl = upLevel(id);
  if (!lvl) return;
  const back = Math.round(u.levels[lvl - 1] * 0.5);
  haptic("medium");
  flow("sold", back);
  keepScroll({
    cash: state.cash + back, upgrades: { ...state.upgrades, [id]: lvl - 1 },
    rescueMsg: `🔨 Продали «${u.name}» за ${money(back)}.`,
  });
}

function applyDecision(idx) {
  const day = { ...state.day };
  const def = DAY_DECISIONS.find((x) => x.id === day.decision.id);
  const c = def.choices[idx];
  let out = c;
  if (c.roll) { const ok = roll(rollChance(c.roll)); out = ok ? c.ok : c.fail; notify(ok ? "success" : "error"); } else haptic("medium");
  const cashDelta = (c.cash || 0) + (c.roll ? (out.cash || 0) : 0);
  const ratingDelta = out.rating || 0;
  const popDelta = out.pop || 0;
  const effects = [...state.effects];
  const lines = [];
  for (const ef of [out.effect, out.effect2].filter(Boolean)) {
    effects.push({ kind: ef.kind, value: ef.value, daysLeft: ef.days, source: def.id, icon: def.icon, title: def.title });
    lines.push(`${effectText(ef.kind, ef.value)} на ${daysWord(ef.days)}`);
  }
  if (cashDelta) lines.unshift(`${cashDelta > 0 ? "💰" : "💸"} ${signMoney(cashDelta)}`);
  if (ratingDelta) lines.push(`<span class="${ratingDelta > 0 ? "pos" : "neg"}">${ratingDelta > 0 ? "+" : "−"}${numRu(Math.abs(ratingDelta))} к оценке дня</span>`);
  if (popDelta) lines.push(`🙂 +${popWord(popDelta)}`);

  day.decision = { ...day.decision, result: { choice: c.label, note: out.note, lines } };
  day.rating = Math.round(clamp(day.rating + ratingDelta, 1, 5) * 10) / 10;
  day.profit += cashDelta;
  if (cashDelta) day.unexpectedList = [...day.unexpectedList, [`${def.icon} ${def.title}`, -cashDelta]];
  const ratings = [...state.ratings]; ratings[ratings.length - 1] = day.rating;
  const history = [...state.history]; history[history.length - 1] = { ...history[history.length - 1], profit: day.profit, rating: day.rating };
  const L = { ...state.ledger };
  if (cashDelta < 0) L.events += -cashDelta; else L.eventIncome += cashDelta;
  go({ day, cash: state.cash + cashDelta, pop: state.pop + popDelta, effects, ratings, history, ledger: L });
}


// ---------- Открыть двери (конец подготовки) ----------
// Вынесено из main.js, чтобы бот-прогон (tools/balance-bot.js) открывал кофейню тем же кодом, что и игрок.
function openDoors() {
  notify("success");
  window.scrollTo(0, 0);
  const b = budget();
  go({
    screen: "hub", cash: b.left, invested: b.spent, real24Ver: 1,
    owner: { pay: OWNER.defaultPay, fatigue: 0, sickDays: 0, offDay: -1 },
    comp: { done: {}, fined: {}, due: {} },
    econVer: 1, realVer: 1, graceUntil: COSTS.grace.days, realNews: null, ...freshOps(), opsVer: 2, dayNum: 0, pop: 0, effects: [], ratings: [], history: [], evSeen: {}, lvlDay1: false,
    upgrades: {}, openCups: 0, winback: null, taxOwed: 0, taxReserve: 0, ledger: emptyLedger(1, budget().left), reports: [], queue: [], menu: startMenu(), rival: null, rivalDay: randInt(RIVAL.appearDay[0], RIVAL.appearDay[1]),
    lastLogin: "", streak: 0, dailyPending: null,
    mp: freshState().mp, mpVer: 1,
    xpVer: 1, ...startLevelPatch(), xpWelcome: false, heroTaps: 0, sixAt: 0,
    fr: { ...state.fr, carry: 0, last: null }, frAsk: false, frSel: "",
    regLast: 0, albumSel: "", // дружба с гостями и награды альбома остаются между кругами
    at: "main", netVer: 1, netWelcome: false, netSel: "", openSel: null, brSel: "", brHire: false, chest: null, branches: [],
    nextWeather: pickWeather(1), toast: "🎉 Двери открыты! Жми «Начать день».",
  });
  seedStarterStock(0, false);
  checkDaily(); render();
}
