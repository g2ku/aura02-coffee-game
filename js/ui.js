// ============================================================
//  Aura02 Coffee — интерфейс: общие куски, графики, экраны
//  Файлы грузятся по порядку: core → sim → ui → main (см. index.html)
// ============================================================

// ---------- Общие куски интерфейса ----------
function customRows() {
  const b = state.customBonuses || {};
  const left = customLeft();
  return `
    <p class="points">Осталось очков: <b class="${left ? "gold" : "pos"}">${left}</b> <span class="muted">· шаг ${CUSTOM.step}%, от ${CUSTOM.min}% до +${CUSTOM.max}%</span></p>
    ${Object.entries(STATS).map(([key, s]) => {
      const val = b[key] || 0;
      return `
        <div class="stat-edit">
          <div><span>${s.icon} ${s.name}</span><small class="muted">${s.hint}</small></div>
          <button class="pm" data-action="stat-minus" data-key="${key}" ${val <= CUSTOM.min ? "disabled" : ""}>−</button>
          <b class="${val > 0 ? "pos" : val < 0 ? "neg" : ""}">${val > 0 ? "+" : ""}${val}%</b>
          <button class="pm" data-action="stat-plus" data-key="${key}" ${val >= CUSTOM.max || left < CUSTOM.step ? "disabled" : ""}>+</button>
        </div>`;
    }).join("")}`;
}

function statRows(bonuses) {
  return Object.entries(STATS).map(([key, s]) => {
    const val = bonuses[key] || 0;
    return `<div class="stat-row"><span>${s.icon} ${s.name}</span><b class="${val > 0 ? "pos" : val < 0 ? "neg" : ""}">${val > 0 ? "+" : ""}${val}%</b><small class="muted">${s.hint}</small></div>`;
  }).join("");
}

function costLine(o) {
  if (typeof PREMISES !== "undefined" && PREMISES.some((p) => p.id === o.id)) {
    const base = chosen("location")?.monthly || 1_900_000;
    const p = premiseOf(o.id);
    return `${premiseLine(p, base * p.rentMul)} · аренда ${p.rentMul === 1 ? "обычная" : p.rentMul < 1 ? "−15%" : "+22%"}`;
  }
  const parts = [];
  const d = state.discounts[o.id];
  if (o.upfront) parts.push(`сразу ${money(costUp(o))}`);
  if (o.monthly) parts.push(`${money(costMonth(o))}/мес`);
  if (o.perCup) parts.push(`${money(costCup(o))} за порцию`);
  if (o.footTraffic) parts.push(`трафик ~${o.footTraffic} чел/д`);
  if (o.fx?.maxDaily) parts.push(`потолок ~${Math.round(o.fx.maxDaily * premMul(o, "maxDailyMul") * LOC_CAP.dayMul)} гостей/д`); // этап 42
  if (!parts.length) parts.push("бесплатно");
  return parts.join(" · ") + (d ? ` <span class="pos">(−${d}%)</span>` : "");
}

function budgetBar() {
  const b = budget();
  const inv = state.investor;
  return `
    <div class="hud">
      <div><small>Бюджет</small><b>${moneyTile(b.total)}</b></div>
      <div><small>Останется</small><b class="${b.left < 0 ? "neg" : "gold"}">${moneyTile(b.left)}</b></div>
      <div><small>В месяц</small><b>${moneyTile(b.monthly)}</b></div>
    </div>
    ${!inv ? `<button class="btn small ghost" data-action="investor">🔍 Поискать инвестора · шанс ${investorChance()}%</button>` : ""}
    ${inv ? `<p class="note">${inv.success
      ? `💼 Инвестор вложил ${money(INVESTOR_OFFER.amount)} за ${INVESTOR_OFFER.share}% прибыли.`
      : "💼 Инвестора найти не удалось."}</p>` : ""}`;
}

function shopHud(dayNum = state.dayNum, cash = state.cash, ratings = state.ratings, dayLabel = "День") {
  const r = avgRating(ratings);
  return `
    <div class="hud">
      <div><small>${dayLabel}</small><b>${dayNum}</b></div>
      <div><small>Деньги</small><b id="hudCash" class="${cash < 0 ? "neg" : "gold"}" data-count="hud" data-short="1" data-v="${Math.round(cash)}">${moneyTile(cash)}</b></div>
      <div><small>Рейтинг</small><b>${r ? `★ ${dec(r)}` : "—"}</b></div>
    </div>`;
}

function effectChips(list) {
  if (!list.length) return "";
  const chips = `<div class="chips">${list.map((e) =>
    `<span class="chip">${e.icon} ${effectText(e.kind, e.value)} · ${e.daysLeft} дн.</span>`).join("")}</div>`;
  if (list.length <= 3) return chips;
  return `<details class="fx-fold" data-fold="fx" ${UI_OPEN.fx ? "open" : ""}><summary>${list.length} ${plural(list.length, "эффект", "эффекта", "эффектов")}</summary>${chips}</details>`;
}

// ---------- Графики (SVG) ----------
// Столбики — чашки, линия — прибыль за день
function chartDays(list) {
  if (list.length < 2) return `<p class="muted">График появится после пары дней работы.</p>`;
  const W = 320, H = 130, pad = 18, n = list.length;
  const maxC = Math.max(...list.map((h) => h.served), 1);
  const profits = list.map((h) => h.profit);
  const pMax = Math.max(...profits, 1), pMin = Math.min(...profits, 0);
  const bw = (W - pad * 2) / n;
  const y0 = (v) => H - pad - (v - pMin) / (pMax - pMin || 1) * (H - pad * 2);
  const bars = list.map((h, i) => {
    const bh = h.served / maxC * (H - pad * 2);
    return `<rect x="${pad + i * bw + bw * 0.15}" y="${H - pad - bh}" width="${bw * 0.7}" height="${bh}" rx="1.5" class="c-bar"/>`;
  }).join("");
  const pts = list.map((h, i) => `${pad + i * bw + bw / 2},${y0(h.profit)}`).join(" ");
  const zero = pMin < 0 ? `<line x1="${pad}" x2="${W - pad}" y1="${y0(0)}" y2="${y0(0)}" class="c-zero"/>` : "";
  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Чашки и прибыль по дням">
      ${bars}${zero}
      <polyline points="${pts}" class="c-line"/>
      <text x="${pad}" y="11" class="c-txt">☕ до ${maxC}</text>
      <text x="${W - pad}" y="11" text-anchor="end" class="c-txt">прибыль до ${moneyShort(pMax)}</text>
      <text x="${pad}" y="${H - 4}" class="c-txt">день ${list[0].day}</text>
      <text x="${W - pad}" y="${H - 4}" text-anchor="end" class="c-txt">день ${list[n - 1].day}</text>
    </svg>
    <div class="legend"><span><i class="lg-bar"></i>чашки</span><span><i class="lg-line"></i>заработано за день</span></div>`;
}

// Месячная выручка и итог
function chartMonths(reports) {
  if (reports.length < 2) return "";
  const W = 320, H = 110, pad = 18, n = reports.length;
  const max = Math.max(...reports.map((r) => r.revenue + (r.branchRevenue || 0)), 1);
  const bw = (W - pad * 2) / n;
  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Выручка по месяцам">
      ${reports.map((r, i) => {
        const rev = r.revenue + (r.branchRevenue || 0);
        const bh = rev / max * (H - pad * 2);
        return `<rect x="${pad + i * bw + bw * 0.2}" y="${H - pad - bh}" width="${bw * 0.6}" height="${bh}" rx="2" class="${statement(r).net >= 0 ? "c-bar" : "c-bar neg"}"/>
          <text x="${pad + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle" class="c-txt">${r.month}</text>`;
      }).join("")}
      <text x="${pad}" y="11" class="c-txt">выручка до ${(Math.round(max / 1e5) / 10).toString().replace(".", ",")} млн · красные — месяц в минусе</text>
    </svg>`;
}

function dailyCard() {
  const p = state.dailyPending;
  if (!p) return "";
  const pos = (p.streak - 1) % DAILY.rewards.length;
  return `
    <div class="daily">
      <div class="kv"><b>${aimg("ui_chest", "🎁", "inl")} Бонус за вход</b><span class="muted">серия ${daysWord(p.streak)}</span></div>
      <div class="daily-row">
        ${DAILY.rewards.map((r, i) => `<span class="dd ${i < pos ? "got" : i === pos ? "now" : ""}"><small>${i + 1}</small>${i === DAILY.rewards.length - 1 ? aimg("ui_chest", "🎁", "inl") : `<b>${r / 1000}к</b>`}</span>`).join("")}
      </div>
      <button class="btn small primary" data-action="claim-daily">Забрать ${money(p.reward)}</button>
      <p class="muted">Заходи каждый день — награда растёт. Пропустишь день — серия начнётся заново.</p>
    </div>`;
}

function rivalPanel() {
  if (!rivalActive()) return "";
  const r = state.rival, rv = rivalNow();
  const pct = rivalPct();
  const countering = state.dayNum + 1 <= (r.counterUntil || 0);
  return `
    <div class="panel rival">
      <div class="kv"><h3>⚔️ «${esc(r.name)}»</h3><b class="neg">−${pct}% гостей</b></div>
      ${rv.st && rv.st.days ? `<p class="muted">${rv.st.icon} Сейчас ${rv.st.text} (ещё ${daysWord(Math.max(0, r.stratUntil - state.dayNum))})</p>` : ""}
      ${r.scouted ? `<div class="kv"><span class="muted">Цены / качество</span><b>${r.price + (rv.st?.days ? rv.st.price : 0) > 1 ? "+" : ""}${Math.round((r.price - 1 + (rv.st?.days ? rv.st.price : 0)) * 100)}% / ${r.quality}</b></div>` : `<p class="muted">Что у них с ценами и качеством — неизвестно.</p>`}
      <div class="kv"><span class="muted">Их дела</span><b>${r.health > 66 ? "идут хорошо" : r.health > 33 ? "так себе" : "на грани закрытия"}</b></div>
      <span class="meter ${r.health < 34 ? "low" : ""}"><i style="width:${r.health}%"></i></span>
      <p class="muted">Если твой рейтинг выше их, они теряют гостей и могут закрыться.</p>
      <div class="row wrap">
        ${!r.scouted ? `<button class="btn small ghost" data-action="rival-scout" ${state.cash < RIVAL.scoutCost ? `disabled data-why="Не хватает ${money(RIVAL.scoutCost - state.cash)}"` : ""}>🕵️ Разведка · ${money(RIVAL.scoutCost)}</button>` : ""}
        <button class="btn small ghost" data-action="rival-counter" ${countering ? 'disabled data-why="Акция уже идёт"' : state.cash < RIVAL.counterCost ? `disabled data-why="Не хватает ${money(RIVAL.counterCost - state.cash)}"` : ""}>${countering ? `📣 Акция идёт до дня ${r.counterUntil}` : `📣 Ответная акция · ${money(RIVAL.counterCost)}`}</button>
      </div>
    </div>`;
}

function goalsPanel() {
  const g = goalStats();
  const done = new Set(state.goalsDone || []);
  const open = GOALS.filter((x) => !done.has(x.id) && !(x.hidden && x.hidden(g))).slice(0, 3);
  if (!open.length) return "";
  return `
    <div class="panel">
      <div class="kv"><h3>🏆 Цели</h3><span class="muted">${done.size}/${GOALS.length}</span></div>
      ${open.map((x) => {
        const [cur, max] = x.progress(g);
        return `<div class="goal"><div class="kv"><span>${x.icon} ${x.name}</span><b class="muted">${progressText(x, cur, max)}${x.reward ? ` · +${moneyShort(x.reward)}` : ""}${x.beans ? ` · +${x.beans} ✨` : ""}</b></div>
          <span class="meter"><i style="width:${clamp(cur / max * 100, 0, 100)}%"></i></span></div>`;
      }).join("")}
    </div>`;
}

// Этап 22: одна цель на главной — что копим дальше, с полоской
function nextGoalStrip() {
  if (state.dayNum < 1) return "";
  let title = "", note = "", pct = 0, act = "open-levels";
  if (pointCount() === 1) {
    const t = savingTarget(), lv = BRANCH.levels[0], miss = t.total - state.cash;
    title = "вторая точка";
    pct = clamp(state.cash / t.total * 100, 0, 100);
    note = miss > 0 ? `не хватает ${moneyShort(miss)}` : curLevel() < lv ? `деньги есть, нужен ${lv}-й уровень` : "пора на карту!";
    if (netAvailable()) act = "open-network";
  } else {
    const g = goalStats(), done = new Set(state.goalsDone || []);
    // цель, где по округлению уже «4,5 из 4,5», не показываем
    const x = GOALS.find((q) => { const [c, m] = q.progress(g); return !done.has(q.id) && !(q.hidden && q.hidden(g)) && c < m; });
    if (!x) return "";
    const [cur, max] = x.progress(g);
    title = x.name; note = progressText(x, cur, max); pct = clamp(cur / max * 100, 0, 100); act = "open-network";
  }
  return `<button class="pay-strip goal-strip" data-action="${act}"><span class="pay-top"><span>🎯 Дальше: ${title}</span><b>${note}</b></span><span class="meter"><i style="width:${pct}%"></i></span></button>`;
}

// Работа за стойкой: итог тапов или подсказка, как играть
function heroBox(d) {
  if (state.firstGuest === "wait") return firstGuestReady() ? `<p class="tap-hint first-hint">${FIRST_GUEST.hint}</p>` : `<p class="tap-hint">Гость уже идёт…</p>`;
  const icon = upsellItem().icon;
  let star = "";
  if (d.reg?.st === "here") {
    const r = regById(d.reg.id), x = r ? regOf(r.id) : null;
    const met = (x?.n || 0) > 0;
    const verb = r ? gform(r, "Зашёл", "Зашла") : "Зашёл";
    const label = r && met ? `⭐ ${verb} ${esc(firstName(r))} — подойти и поговорить` : `⭐ ${verb} новый постоянный гость — познакомиться`;
    star = `<button class="btn reg-here-btn" data-action="open-regular">${r ? regIco(r, "inl") : "⭐"}<span>${label}</span></button>`;
  }
  if (d.hero) return star + `<div class="hero-box"><span>🙌 Удержал <b>${d.hero.saved}</b></span><span>${aimg("ui_bubble_pastry", icon, "inl")} Допродал <b>${d.hero.upsold}</b></span><b class="pos">+${money(d.hero.profit)}</b></div>`;
  if (state.dayShown >= d.hours.length) return star; // закрылись — тапать уже некого
  if ((state.heroTaps || 0) < RUSH.hintUntil) return star + `<p class="tap-hint">👆 Тапай по гостям с ${aimg("ui_bubble_angry", "😤", "inl")} у двери — уговоришь остаться. ${aimg("ui_bubble_pastry", icon, "inl")} над головой — допродай.</p>`;
  return star;
}

// Почему в «Можно купить сейчас» пусто: не хватает уровня или денег — это разные советы
function buyEmptyText(rows) {
  const left = rows.filter((r) => !r.done), poor = left.filter((r) => r.poor && !r.blocked);
  if (!left.length) return "Все улучшения куплены 🎉";
  if (poor.length) return `Не хватает денег: до «${poor.sort((a, b) => a.price - b.price)[0].u.name}» ещё ${money(Math.min(...poor.map((r) => r.price)) - state.cash)}.`;
  return "Всё доступное уже куплено. Следующие улучшения откроются с новым уровнем — смотри «Скоро» ниже.";
}

// Итог опыта за день на экране результатов
function xpPanel(d) {
  if (!d.xp) return "";
  const x = d.xp, rows = [
    ["☕ Чашки", x.cups], ["📅 Отработанный день", x.day], ["⭐ Оценка гостей", x.rating], ["🏅 Рекорд дня", x.record], ["🙌 Работа за стойкой", x.taps], ["🔥 Час пик", x.peak], ["🏙️ Сеть", x.net],
  ].filter(([, v]) => v >= 1);
  return `
    <div class="panel">
      <div class="kv"><h3>⭐ Опыт за день</h3><b class="gold">+${Math.round(dayXpTotal(d))} XP</b></div>
      ${rows.map(([n, v]) => `<div class="kv"><span class="muted">${n}</span><b>+${Math.round(v)}</b></div>`).join("")}
      ${xpBar()}
      ${nextUnlockLine().replace(' data-action="open-levels"', "")}
    </div>`;
}

const decisionWaiting = (d) => d.decision && !d.decision.result && state.dayShown > d.decision.hour;
const craftWaiting = (d) => !!(d?.craft && !d.craft.done && state.dayShown > d.craft.hour && !d.peak && !decisionWaiting(d)); // VIP ждёт, пока идёт час пик или не решена ситуация

function decisionPanel(d) {
  if (!d.decision || state.dayShown <= d.decision.hour) return "";
  const def = DAY_DECISIONS.find((x) => x.id === d.decision.id);
  const r = d.decision.result;
  return `
    <div class="event decision">
      <div class="kv"><b>${def.icon} ${def.title}</b><span class="muted">${OPEN_HOUR + d.decision.hour}:00</span></div>
      <p>${def.text}</p>
      ${r ? `<p class="muted">Твой выбор: ${esc(r.choice).replace(/(\d) (?=\d{3}|₸)/g, "$1\u00a0")}</p><p><b>${r.note || ""}</b></p>${r.lines.map((l) => `<p>${l}</p>`).join("")}` : `
      <div class="list">
        ${choiceOrder(def.id, def.choices.length).map((i) => { const c = def.choices[i]; return `
          <button class="opt choice" data-action="decide" data-idx="${i}" ${c.cash && c.cash < 0 && -c.cash > state.cash ? "disabled" : ""}>
            <span class="opt-body"><b>${choiceLabel(c)}</b>${choiceInfo(c, def.choices.length === 1)}</span>
          </button>`; }).join("")}
      </div>`}
    </div>`;
}

// Выбранная сумма кредита (не в сохранении): по умолчанию — первая, что закрывает нехватку, иначе наименьшая
const LOAN_PICK = {};
function loanPick(L, need) {
  const list = loanAmounts(L, need);
  return list.includes(LOAN_PICK[L.id]) ? LOAN_PICK[L.id] : list.find((a) => need && a >= need) ?? list[0];
}

// Цена напитка при этом уровне цен в выбранном помещении (подготовка)
function priceFor(levelId, drinkId) {
  const keep = state.choices;
  state.choices = { ...keep, price: levelId };
  const v = startPrice(MENU_ITEMS.find((x) => x.id === drinkId));
  state.choices = keep;
  return v;
}

const bar = (inner) => `<div class="bar"><div class="bar-in">${inner}</div></div>`;
const backBtn = (label = "← На главную") => `<button class="btn ghost" data-action="to-hub">${label}</button>`;

// Какие свёрнутые блоки открыты (живёт до перезагрузки страницы, в сохранение не пишем)
const UI_OPEN = {};
// Доступное улучшение: первое по порядку, которое по карману и после покупки не оставит без платежей месяца
function affordableUpgrade(reserve) {
  return UPGRADES.find((u) => {
    const lvl = upLevel(u.id);
    return lvl < u.levels.length && isUnlocked("upgrade", u.id) && !upgradeBlocked(u) && u.levels[lvl] > 0 && state.cash - u.levels[lvl] >= reserve;
  }) || null;
}
// Карточка «Сейчас важно» — ровно одна: новость / «верни гостей» / «что пошло не так» / подсказка / улучшение / прогноз.
// Деньги — в одной карточке выше (payStrip), бонус за вход и задания всегда на виду. Остальное уходит в свёрнутый блок «Показатели».
function nowImportant(need, w) {
  const cands = [
    ["real", realNewsCard()], ["stock", stockAlertCard()],
    ["comp", typeof compAlertCard === "function" ? compAlertCard() : ""],
    ["owner", typeof ownerAlertCard === "function" ? ownerAlertCard() : ""],
    ["rev", typeof reviewsAlertCard === "function" ? reviewsAlertCard() : ""],
    ["winback", winbackCard()], ["why", whyCard()],
    ["hint", !state.hintsOff && HINTS[state.dayNum + 1] ? `<div class="hint"><p>${HINTS[state.dayNum + 1]}</p><button class="hint-x" data-action="hints-off" aria-label="Скрыть подсказки">✕</button></div>` : ""],
    ["soft", softCard()],
  ].filter((c) => c[1]);
  const up = affordableUpgrade(need);
  if (up && !cands.length) {
    const price = up.levels[upLevel(up.id)];
    cands.push(["up", `<div class="panel now-up"><div class="kv"><b>${upIco(up)} ${up.name}</b><b class="gold">${money(price)}</b></div><p class="muted">${up.desc}</p>
      <button class="btn small buy" data-action="buy-upgrade" data-id="${up.id}">Купить · ${money(price)}</button></div>`]);
  }
  if (!cands.length) {
    const day = state.dayNum + 1;
    cands.push(["fc", `<div class="panel"><div class="kv"><b>${weatherIco(w)} Прогноз: ${w.name}</b><span class="muted">${WEEKDAY_NAMES[weekdayIdx(day)]}</span></div>
      <p class="muted">${dateText(day)} · ${seasonOf(day).icon} ${seasonOf(day).name}${isWeekend(day) && state.dayNum >= 2 ? ` · выходной ${(locFx().weekend || 0) > 0 ? "+" : ""}${locFx().weekend || 0}% гостей` : ""}</p>
      ${nextUnlockLine()}</div>`]);
  }
  return { main: cands[0][1], rest: cands.slice(1).map((c) => c[1]).join("") };
}

function reportScreen(r, barHtml) {
    const st = statement(r);
    return `
      <section class="screen">
        <p class="step">Отчёт · месяц ${r.month} · дни ${r.from}–${r.to}</p>
        <div class="panel profit-big ${st.net >= 0 ? "up" : "down"}">
          <small>${st.net >= 0 ? "Месяц в плюсе" : "Месяц в минусе"} · чистая прибыль</small>
          <b class="${st.net >= 0 ? "pos" : "neg"}">${signMoney(st.net)}</b>
          <span class="muted">${r.branchRevenue ? "Выручка всей сети" : "Выручка"} ${money(st.revenue)}${r.branchRevenue ? ` · из них главная ${money(r.revenue)}` : ""}</span>
        </div>
        ${statementPanels(r)}
        <div class="panel">${chartDays(state.history.filter((h) => h.day >= r.from && h.day <= r.to))}</div>
        <div class="panel">
          <h3>Гости</h3>
          <div class="kv"><span>Продано чашек</span><b>${r.served}</b></div>
          <div class="kv"><span>В среднем в день</span><b>${Math.round(r.served / Math.max(1, r.days))}</b></div>
          <div class="kv"><span>Ушли из-за очереди</span><b class="${r.lost ? "neg" : ""}">${r.lost}</b></div>
          <div class="kv"><span>Средняя оценка</span><b class="gold">★ ${dec(r.avgRating)}</b></div>
          ${r.best ? `<div class="kv"><span>Лучший день</span><b>день ${r.best.day} · ${signMoney(r.best.profit)}</b></div>` : ""}
          ${r.worst ? `<div class="kv"><span>Худший день</span><b>день ${r.worst.day} · ${signMoney(r.worst.profit)}</b></div>` : ""}
        </div>
        <button class="btn ghost small" data-action="share-month" data-month="${r.month}">📤 Поделиться итогами месяца</button>
      </section>
      ${barHtml}`;
}


// ---------- Экраны ----------
const screens = {
  // этап 20: заставка — картинка на весь экран, логотип и одна кнопка; «выбрать самому» — тихой ссылкой
  intro() {
    const art = `assets/${ASSETS.splash_c.path}`;
    return `
      <section class="screen splash">
        <div class="splash-art">
          <picture><source srcset="${art}.webp?v=${ASSET_VER}" type="image/webp"><img src="${art}.png?v=${ASSET_VER}" alt="Бариста машет из-за стойки" draggable="false"></picture>
          <span class="splash-steam" aria-hidden="true"><i></i><i></i><i></i></span>
        </div>
        <div class="splash-head">
          <h1 class="logo">Aura02<br/><small>coffee</small></h1>
          <p class="splash-lead">${SPLASH.lead}</p>
        </div>
        <div class="splash-foot">
          <button class="btn primary splash-go" data-action="start">${SPLASH.button}</button>
        </div>
      </section>`;
  },

  choose() {
    const c = character();
    return `
      <section class="screen">
        <p class="step">Шаг 1 из ${2 + SETUP_STEPS.length}</p>
        <h2>Кто ты?</h2>
        <p class="muted">Характер даёт бонусы на всю игру. Можно собрать свой.</p>
        <div class="list">
          ${[...CHARACTERS, CUSTOM.character].map((ch) => `
            <button class="opt ${ch.id === state.characterId ? "active" : ""}" data-action="pick" data-id="${ch.id}">
              <span class="opt-ico">${ch.emoji}</span>
              <span class="opt-body"><b>${ch.title}</b><span class="muted">${ch.tagline}</span></span>
            </button>`).join("")}
        </div>
        ${c ? `
          <div class="panel" id="charPanel">
            <h3>${c.emoji} ${c.title}</h3>
            <p class="perk">⭐ ${c.perk}</p>
            <div class="stats">${c.id === "custom" ? customRows() : statRows(c.bonuses)}</div>
          </div>` : ""}
      </section>
      ${c ? bar(c.id === "custom" && customLeft() > 0
        ? `<button class="btn primary" disabled>Раздай ещё ${customLeft()} очков</button>`
        : `<button class="btn primary" data-action="confirm">Выбрать: ${c.title}</button>`) : ""}`;
  },

  name() {
    const c = character();
    return `
      <section class="screen">
        <p class="step">Шаг 2 из ${2 + SETUP_STEPS.length}</p>
        <h2>Имя и сложность</h2>
        <p class="muted">${c.emoji} ${c.title}</p>
        <input id="nameInput" class="input" maxlength="20" placeholder="Твоё имя" value="${esc(state.name || tgName())}" autocomplete="off" />
        <p class="note bad name-hint" id="nameHint" hidden>Впиши имя — так тебя будут называть гости.</p>
        <h3>Сложность</h3>
        <div class="list">
          ${Object.entries(DIFFICULTY).map(([id, d]) => `
            <button class="opt ${state.difficulty === id ? "active" : ""}" data-action="set-diff" data-id="${id}">
              <span class="opt-ico">${d.icon}</span>
              <span class="opt-body"><b>${d.name}</b><span class="muted">${d.desc}</span></span>
            </button>`).join("")}
        </div>
      </section>
      ${bar(`<button class="btn ghost" data-action="back-choose">Назад</button><button class="btn primary" data-action="confirm-name">Дальше</button>`)}`;
  },

  story() {
    const c = character();
    // этап 20: у каждого шага своя картинка — фраза о герое, деньги на счету, «пора открыть своё»
    const slides = [c.story[0], STORY_FINALE[0].replace("{money}", `<b class="gold">${money(startMoney())}</b>`), STORY_FINALE[1]];
    const pics = [["splash_c", "story-pic hero"], ["story_savings", "story-pic"], ["story_open", "story-pic keys"]];
    const i = Math.min(state.storyStep, slides.length - 1);
    const last = i === slides.length - 1;
    return `
      <section class="screen story" ${last ? "" : 'data-action="next-story"'}>
        <div class="dots">${slides.map((_, k) => `<span class="${k <= i ? "on" : ""}"></span>`).join("")}</div>
        <p class="step">${c.emoji} ${esc(state.name)} · ${c.title}</p>
        ${aimg(pics[i][0], "☕", pics[i][1])}
        <div class="story-text">${slides[i]}</div>
        ${last ? "" : `<p class="muted">Нажми, чтобы продолжить →</p>`}
      </section>
      ${last
        ? bar(`<button class="btn primary" data-action="open-setup">Открыть кофейню</button>`)
        : bar(`<button class="btn ghost" data-action="skip-story">Пропустить</button>`)}`;
  },

  setup() {
    const step = SETUP_STEPS[state.setupStep];
    const b = budget();
    const missing = step.groups.some((g) => !state.choices[g.key]);
    const canNext = !missing && b.left >= 0;
    return `
      <section class="screen">
        <div class="progress"><span style="width:${((state.setupStep + 1) / SETUP_STEPS.length) * 100}%"></span></div>
        <p class="step">Шаг ${state.setupStep + 3} из ${2 + SETUP_STEPS.length} · подготовка</p>
        <h2>${step.title}</h2>
        ${state.setupStep === 0 ? citySetupBanner() : ""}
        <p class="muted">${step.desc}</p>
        ${budgetBar()}
        ${step.groups.map((g) => {
          const sel = chosen(g.key);
          const canBargain = !g.noBargain && sel && !state.bargained[g.key] && (sel.upfront || sel.monthly || sel.perCup);
          return `
            <div class="group">
              <h3>${g.title}</h3>
              <div class="list">
                ${g.options.map((o) => `
                  <button class="opt ${state.choices[g.key] === o.id ? "active" : ""}" data-action="choose-opt" data-group="${g.key}" data-id="${o.id}">
                    <span class="radio"></span>
                    <span class="opt-body"><b>${o.name}${g.key === "price" ? ` · капучино ${money(priceFor(o.id, "cappuccino"))}` : ""}</b><span class="muted">${o.desc}</span><span class="cost">${costLine(o)}</span></span>
                  </button>`).join("")}
              </div>
              ${canBargain ? `<button class="btn small ghost" data-action="bargain" data-group="${g.key}">🤝 Торговаться за «${sel.name}» · шанс ${bargainChance()}%</button>` : ""}
              ${state.bargainMsg[g.key] ? `<p class="note">${state.bargainMsg[g.key]}</p>` : ""}
            </div>`;
        }).join("")}
        ${b.left < 0 ? `<p class="note bad">Не хватает ${money(-b.left)}. Выбери варианты дешевле или найди инвестора.</p>` : ""}
      </section>
      ${bar(`<button class="btn ghost" data-action="setup-back" ${state.setupStep === 0 && (state.fr?.circles || state.fr?.city !== "almaty") ? "disabled" : ""}>Назад</button>
             <button class="btn primary" data-action="setup-next" ${canNext ? "" : "disabled"}>${missing ? "Выбери всё" : b.left < 0 ? "Не хватает денег" : "Дальше"}</button>`)}`;
  },

  summary() {
    const s = shopStats();
    const b = budget();
    const c = character();
    return `
      <section class="screen">
        <p class="step">Всё готово</p>
        <h2>Твоя кофейня</h2>
        <p class="muted">${c.emoji} ${esc(state.name)} · ${c.title}</p>
        <div class="scene-slot"></div>
        <div class="hud sum-nums">
          <div><small>Деньги</small><b class="${b.left < 0 ? "neg" : "gold"}">${moneyShort(b.left)}</b></div>
          <div><small>Аренда в месяц</small><b>${moneyShort(monthlyBills().rent)}</b></div>
          <div><small>Цель</small><b>2-я точка</b></div>
        </div>
        ${typeof openingReceiptHtml === "function" ? openingReceiptHtml() : ""}
        <details class="panel">
          <summary>Подробнее: показатели и выбор</summary>
          <div class="kv"><span>☕ Качество кофе</span><b>${s.quality}/100</b></div>
          <div class="kv"><span>⚡ Чашек в час (макс.)</span><b>${s.capacity}</b></div>
          <div class="kv"><span>💸 Себестоимость чашки</span><b>${money(s.cupCost)}</b></div>
          <div class="kv"><span>🏷️ Средний чек / ожидание гостей</span><b>${money(s.price)} / ~${money(s.expected)}</b></div>
          <div class="kv"><span>✨ Привлекательность</span><b>+${s.attract + s.promo}%</b></div>
          ${allGroups().map((g) => `<div class="kv"><span class="muted">${g.title}</span><b>${chosen(g.key).name}</b></div>`).join("")}
        </details>
        <p class="note">Аренда, зарплаты и коммуналка платятся раз в ${CONFIG.monthDays} дней.${COSTS.grace.days ? ` Первый месяц аренда за полцены (${moneyShort(monthlyBills(1).rent)}), с ${COSTS.grace.days + 1}-го дня — полная (${moneyShort(monthlyBills(COSTS.grace.days + 1).rent)}).` : ` Полная аренда (${moneyShort(monthlyBills(1).rent)}), износ и поломки — с первого дня, без поблажек.`}</p>
        ${b.left < b.monthly ? `<p class="note bad">⚠️ Остаток меньше месячных расходов. Если первые недели будут слабыми — денег может не хватить.</p>` : ""}
      </section>
      ${bar(`<button class="btn ghost" data-action="summary-back">Изменить</button><button class="btn primary" data-action="open-doors">Открыть двери!</button>`)}`;
  },

  // ===== Главный экран (этап 19а): шапка в одну строку → сцена → одна карточка «Сейчас важно» → «Начать день»; остальное свёрнуто или по вкладкам =====
  hub() {
    syncTeam();
    const s = shopStats();
    const bills = monthlyBills();
    const w = state.nextWeather || pickWeather(state.dayNum + 1);
    const last = state.history[state.history.length - 1];
    const taxShort = Math.max(0, state.taxOwed - state.taxReserve);
    const dm = daysToMonthEnd(), dt = daysToTax();
    const vatDue = vatEstimate();
    const reserveWarn = cashGap() > 0;
    const now = nowImportant(bills.total + vatDue, w);
    const daily = dailyCard(); // незабранный бонус — сразу под сценой, а «Начать день» вторичная
    const plan = DAY_PLANS.find((p) => p.id === state.dayPlan) || DAY_PLANS[0];
    return `
      <section class="screen">
        <div class="hub-line">
          <b class="hl-day">День ${state.dayNum + 1}</b>
          <b class="hl-cash ${state.cash < 0 ? "neg" : "gold"}" data-count="cash" data-v="${Math.round(state.cash)}">${money(state.cash)}</b>
          <button class="hl-lvl" data-action="open-levels" aria-label="Уровень кофейни ${curLevel()}"><i>${curLevel()}</i>ур.</button>
        </div>
        ${pointTabs()}
        <div class="scene-slot"></div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${typeof socHubStrip === "function" ? socHubStrip() : ""}
        ${typeof ladderHubStrip === "function" ? ladderHubStrip() : ""}
        ${typeof duelHubCard === "function" && state.duel ? duelHubCard() : ""}
        ${typeof hubActionDock === "function" ? hubActionDock() : ""}
        ${typeof comboHubCard === "function" ? comboHubCard() : ""}
        ${daily}
        ${payStrip()}
        ${typeof paybackStrip === "function" ? paybackStrip() : ""}
        ${typeof morningOrderCard === "function" ? morningOrderCard() : ""}
        ${typeof waveHubCard === "function" ? waveHubCard() : ""}
        ${typeof mixHubCard === "function" ? mixHubCard() : ""}
        ${typeof seasonMgmtCard === "function" ? seasonMgmtCard() : ""}
        ${typeof contractHubCard === "function" ? contractHubCard() : ""}
        ${stockStrip()}
        <p class="now-k">Сейчас важно</p>
        ${now.main}
        ${questMini()}
        ${nextGoalStrip()}
        <details class="panel fold" data-fold="plan" ${UI_OPEN.plan ? "open" : ""}>
          <summary>📋 План на день: <b>${plan.name}</b></summary>
          <div class="fold-in">
            <div class="plans">
              ${DAY_PLANS.map((p) => {
                const open = isUnlocked("plan", p.id);
                return `
                <button class="plan ${state.dayPlan === p.id ? "active" : ""} ${open ? "" : "locked"}" data-action="set-plan" data-id="${p.id}" ${!open || p.cost > state.cash ? "disabled" : ""}>
                  <span>${open ? p.icon : "🔒"}</span><b>${p.name}</b><small>${open ? (p.cost ? money(p.cost) : "бесплатно") : `ур. ${unlockLevel("plan", p.id)}`}</small>
                </button>`; }).join("")}
            </div>
            <p class="muted">${plan.desc}</p>
          </div>
        </details>
        <details class="panel fold" data-fold="more" ${UI_OPEN.more ? "open" : ""}>
          <summary>📊 Показатели, платежи, цели</summary>
          <div class="fold-in">
            ${now.rest}
            ${xpBar()}
            ${nextUnlockLine()}
            ${shopHud(state.dayNum, state.cash, state.ratings, "Отработано дней")}
            <div class="tiles">
              <div class="tile"><small>☕ Качество</small><b>${s.quality}</b><span class="meter"><i style="width:${s.quality}%"></i></span></div>
              <div class="tile"><small>⚡ Чашек/час</small><b>${s.capacity}</b><span class="muted">${s.baristas} бариста${atMain() && (state.team || []).length ? ` · ${moodFace(teamMood())} ${Math.round(teamMood())}` : ""}</span></div>
              <div class="tile"><small>🙂 Постоянный поток</small><b>${state.dayNum >= 2 ? `~${Math.round(curPop())}` : "—"}</b><span class="muted">гостей в день</span></div>
              <div class="tile"><small>🏷️ Средний чек</small><b>${money(s.price)}</b><span class="muted">ждут ~${money(s.expected)}</span></div>
            </div>
            ${last ? `<div class="panel compact"><div class="kv"><span>Вчера: ☕ ${last.served} · ★ ${numRu(last.rating)}</span><b class="${last.profit >= 0 ? "pos" : "neg"}">${signMoney(last.profit)}</b></div></div>` : ""}
            ${state.effects.length ? `<div class="panel"><h3>Действует сейчас</h3>${effectChips(state.effects)}</div>` : ""}
            <div class="panel">
              <div class="kv"><span>🏠 Ежемесячные платежи</span><b>через ${daysWord(dm)}</b></div>
              <div class="kv"><span class="muted">Сумма к оплате</span><b class="${reserveWarn ? "neg" : ""}">${money(bills.total)}</b></div>
              ${vatDue ? `<div class="kv"><span class="muted">+ НДС в конце месяца ≈</span><b>${money(vatDue)}</b></div>` : ""}
              <div class="kv"><span>🧾 Налог начислен</span><b>${money(state.taxOwed)}</b></div>
              <div class="kv"><span class="muted">Отложено · до оплаты</span><b>${money(state.taxReserve)} · ${daysWord(dt)}</b></div>
              ${state.loans?.length ? `<div class="kv"><span>🏦 Долги · ${state.loans.length}</span><b class="neg">${money(debtTotal())}</b></div>` : ""}
              ${state.taxLater ? `<div class="kv"><span>🗓️ Налог в рассрочке</span><b>${money(state.taxLater.amt)} · день ${state.taxLater.day}</b></div>` : ""}
              ${taxShort > 0 ? `<p class="muted">Не отложено ${money(taxShort)}. Решай сам: отложить или пустить в развитие.</p>` : ""}
              ${taxWarnText() ? `<p class="note bad">${taxWarnText()}</p>` : ""}
            </div>
            ${savingPanel()}
            ${mainGoalsPanel()}
            ${spendHints()}
            ${networkPanel()}
            ${rivalPanel()}
            ${goalsPanel()}
            ${state.chain && state.chain.step !== "start" ? `<p class="note">📖 Продолжение истории через ${daysWord(Math.max(1, state.chain.nextDay - state.dayNum))}…</p>` : ""}
          </div>
        </details>
      </section>
      ${bar(atMain() && stockSum(state.stock?.beans) <= 0.01
        ? `<button class="btn ghost" data-action="start-day">Открыть без зерна</button><button class="btn primary" data-action="open-supply">📦 Закупить зерно</button>`
        : `<button class="btn ${daily ? "ghost" : "primary"} big" data-action="start-day">☀️ Начать день ${state.dayNum + 1}${branchList().length ? ` · ${esc(curPoint().short)}` : ""}</button>`)}`;
  },

  // ===== Развитие: «Можно купить» → «Скоро» → «Готово» (свёрнуто, с золотой галочкой) =====
  upgrades() {
    const rows = UPGRADES.map((u) => {
      const lvl = upLevel(u.id), max = u.levels.length, done = lvl >= max;
      const price = done ? 0 : u.levels[lvl];
      const open = isUnlocked("upgrade", u.id), blocked = open && !done && upgradeBlocked(u), poor = open && !done && price > state.cash;
      return { u, lvl, max, done, price, open, blocked, poor, kind: done ? "done" : !open || blocked || poor ? "soon" : "buy" };
    });
    const card = (r) => {
      const { u, lvl, max, price } = r;
      if (!r.open) return `
        <div class="up soon locked">
          <div class="up-head"><span class="opt-ico">🔒</span>
            <div class="opt-body"><span class="up-cat">${u.cat}</span><b>${u.name}</b><span class="muted">${u.desc}</span>
              <span class="cost lock">${lockText("upgrade", u.id)}</span>
            </div>
          </div>
        </div>`;
      const cost = `${price ? money(price) : "Без вложений"}${u.monthly ? ` · +${money(u.monthly)}/мес` : ""}${max > 1 ? ` · ур. ${lvl}/${max}` : ""}`;
      return `
        <div class="up ${r.kind}">
          <div class="up-head"><span class="opt-ico">${upIco(u, "up-pic")}</span>
            <div class="opt-body"><span class="up-cat">${u.cat}</span><b>${u.name}</b><span class="muted">${u.desc}</span>
              <span class="cost">${cost}</span>
            </div>
          </div>
          <button class="btn small ${r.kind === "buy" ? "buy" : "ghost"}" data-action="buy-upgrade" data-id="${u.id}" ${r.kind === "buy" ? "" : r.blocked ? "disabled" : `disabled data-why="Не хватает ${money(price - state.cash)}"`}>
            ${r.blocked ? r.blocked : r.poor ? "Скоро" : lvl ? "Улучшить" : "Купить"}</button>
        </div>`;
    };
    const buy = rows.filter((r) => r.kind === "buy"), soon = rows.filter((r) => r.kind === "soon"), done = rows.filter((r) => r.kind === "done");
    return `
      <section class="screen">
        ${moneyNav("upgrades")}
        <h2>Улучшения</h2>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Платежи в месяц</small><b>${money(monthlyBills().total)}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="sec-h"><h3>Можно купить сейчас</h3><span class="muted">${buy.length}</span></div>
        ${buy.map(card).join("") || `<p class="muted">${buyEmptyText(rows)}</p>`}
        ${soon.length ? `<div class="sec-h"><h3>Скоро</h3><span class="muted">${soon.length}</span></div>${soon.map(card).join("")}` : ""}
        ${done.length ? `
        <details class="panel done-fold" style="padding:0" data-fold="updone" ${UI_OPEN.updone ? "open" : ""}>
          <summary><span class="tick">✓</span> Готово · ${done.length}</summary>
          ${done.map((r) => `<div class="done-row"><span class="tick">✓</span><span>${upIco(r.u)} ${r.u.name}</span><span class="muted">${r.max > 1 ? `ур. ${r.max}/${r.max}` : "куплено"}</span></div>`).join("")}
        </details>` : ""}
      </section>
      ${bar(backBtn())}`;
  },

  // ===== Меню =====
  price() {
    const menu = menuOf();
    const m = menuStats();
    const sk = seasonKey(state.dayNum + 1);
    const maxPop = Math.max(...MENU_ITEMS.map((it) => it.pop * (it.season?.[sk] ?? 1)));
    const onCount = MENU_ITEMS.filter((it) => menu[it.id]?.on).length;
    return `
      <section class="screen">
        ${menuNav("price")}
        <h2>Напитки и цены</h2>
        <p class="step">${seasonOf(state.dayNum + 1).icon} ${seasonOf(state.dayNum + 1).name}</p>
        <div class="hud">
          <div><small>Средний чек</small><b class="gold">${money(m.price)}</b></div>
          <div><small>Себест.</small><b>${money(m.cupCost)}</b></div>
          <div><small>Выбор</small><b class="${m.factor < 0.9 ? "neg" : "pos"}">${Math.round(m.factor * 100)}%</b></div>
        </div>
        <p class="muted">Нажми на название напитка — увидишь, из чего складывается его цена. Дороже ожиданий — гости берут реже и ставят оценки ниже. Мало напитков — часть гостей уходит туда, где выбор больше. Сезонные напитки продаются лучше в свой сезон.</p>
        ${profitPanel()}
        ${MENU_ITEMS.map((it) => {
          const mi = menu[it.id];
          if (!isUnlocked("drink", it.id)) return `
            <div class="drink off locked">
              <div class="drink-top"><span class="lock-ico">🔒</span><div class="drink-name"><b>${drinkIco(it)} ${it.name}</b><span class="cost lock">${lockText("drink", it.id)}</span></div></div>
            </div>`;
          const cost = itemCost(it), exp = itemExpected(it);
          const sm = it.season?.[sk] ?? 1;
          const popW = it.pop * sm / maxPop * 100;
          const ratio = mi.price / exp;
          const tag = it.my ? `<span class="tag good">свой</span>` : it.event || it.pass ? `<span class="tag good">${it.event ? "событие" : "лимитированный"}</span>` : sm >= 1.3 ? `<span class="tag good">сезон</span>` : sm <= 0.6 ? `<span class="tag bad">не сезон</span>` : "";
          return `
            <div class="drink ${mi.on ? "" : "off"}">
              <div class="drink-top">
                <button class="drink-name cup-open" data-action="cup-open" data-id="${it.id}" aria-expanded="${state.cupSel === it.id}"><b>${drinkIco(it)} ${it.name}</b>${tag}</button>
                <button class="switch ${mi.on ? "on" : ""}" data-action="menu-toggle" data-id="${it.id}" aria-label="Включить ${it.name}" ${mi.on && onCount <= 1 ? "disabled" : ""}><i></i></button>
              </div>
              <div class="drink-mid">
                <div class="stepper">
                  <button class="pm" data-action="menu-price" data-id="${it.id}" data-d="-1" aria-label="Цена ниже" ${!mi.on || mi.price <= MENU_PRICE_STEP * 3 ? "disabled" : ""}>−</button>
                  <b class="${ratio > 1.15 ? "neg" : ratio < 0.9 ? "pos" : ""}">${fmt(mi.price)}</b>
                  <button class="pm" data-action="menu-price" data-id="${it.id}" data-d="1" aria-label="Цена выше" ${!mi.on ? "disabled" : ""}>+</button>
                </div>
                <span class="drink-cost">себест. ${fmt(cost)} · <b class="${shareClass(cost / mi.price * 100)}">${Math.round(cost / mi.price * 100)}%</b><br/>с чашки ${fmt(mi.price - cost)}</span>
              </div>
              <div class="drink-info">
                <span>ждут ~${fmt(exp)}</span>
                <span class="meter thin"><i style="width:${popW}%"></i></span>
              </div>
              ${state.cupSel === it.id ? cupCard(it, mi.price) : ""}
            </div>`;
        }).join("")}
        ${foodTier() >= 1 ? `
        <details class="panel fold" data-fold="foodprices" ${UI_OPEN.foodprices ? "open" : ""}>
          <summary>🥐 Цены на еду и витрину · ${unlockedFoodItems().length}</summary>
          <div class="fold-in">
            <p class="muted">Как и с напитками: ниже ожиданий берут чаще, выше ожиданий — реже.</p>
            ${unlockedFoodItems().map((it) => {
              const pr = foodPrice(it), cost = foodUnitCost(it), exp = foodExpected(it), ratio = pr / exp;
              return `
                <div class="drink">
                  <div class="drink-top"><b>${it.icon} ${it.name}</b><span class="muted">ждут ~${fmt(exp)}</span></div>
                  <div class="drink-mid">
                    <div class="stepper">
                      <button class="pm" data-action="food-price" data-id="${it.id}" data-d="-1" aria-label="Цена ниже" ${pr <= MENU_PRICE_STEP * 3 ? "disabled" : ""}>−</button>
                      <b class="${ratio > 1.15 ? "neg" : ratio < 0.9 ? "pos" : ""}">${fmt(pr)}</b>
                      <button class="pm" data-action="food-price" data-id="${it.id}" data-d="1" aria-label="Цена выше">+</button>
                    </div>
                    <span class="drink-cost">себест. ${fmt(cost)} · <b class="${shareClass(cost / pr * 100)}">${Math.round(cost / pr * 100)}%</b><br/>с порции ${fmt(pr - cost)}</span>
                  </div>
                </div>`;
            }).join("")}
          </div>
        </details>` : ""}
        <button class="menu-btn wide" data-action="open-supply"><span>📦</span><div><b>Закупки и склад</b><small>зерно, молоко, выпечка, завтраки, десерты</small></div></button>
      </section>
      ${bar(backBtn())}`;
  },

  // ===== Финансы и налог =====
  finance() {
    const bills = monthlyBills();
    const short = Math.max(0, state.taxOwed - state.taxReserve);
    const steps = [50_000, 200_000];
    return `
      <section class="screen">
        ${moneyNav("finance")}
        <h2>Деньги и налог</h2>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Копилка на налог</small><b>${money(state.taxReserve)}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}

        <div class="panel">
          <h3>🧾 Налог ${CONFIG.taxRate * 100}% с выручки</h3>
          <div class="kv"><span>Начислено с последней оплаты</span><b>${money(state.taxOwed)}</b></div>
          <div class="kv"><span>Отложено</span><b class="${short ? "" : "pos"}">${money(state.taxReserve)}</b></div>
          <div class="kv"><span>Не хватает в копилке</span><b class="${short ? "neg" : "pos"}">${money(short)}</b></div>
          <div class="kv"><span>До оплаты налога</span><b>${daysWord(daysToTax())}</b></div>
          <div class="meter big"><i style="width:${state.taxOwed ? clamp(state.taxReserve / state.taxOwed * 100, 0, 100) : 100}%"></i></div>
          <p class="muted">Налог не списывается сам. В день оплаты деньги возьмутся из копилки, а если там не хватит — со счёта. Если и там нет — пеня 20%.</p>
          <div class="row wrap">
            ${steps.map((v) => `<button class="btn small ghost" data-action="reserve" data-v="${v}" ${state.cash < v ? `disabled data-why="Не хватает ${money(v - state.cash)}"` : ""}>Отложить ${money(v)}</button>`).join("")}
            <button class="btn small ${short && state.cash >= short ? "primary" : "ghost"}" data-action="reserve" data-v="${Math.ceil(short)}" ${!short ? 'disabled data-why="Уже всё отложено"' : state.cash < short ? `disabled data-why="Не хватает ${money(short - state.cash)}"` : ""}>Отложить недостающее</button>
          </div>
          <p class="muted">Откладывать каждый день автоматически:</p>
          <div class="seg" role="radiogroup" aria-label="Откладывать каждый день">
            ${[[0, "Нет"], [0.5, "Половину"], [1, "Весь налог"]].map(([v, n]) => `<button class="${state.taxAuto === v ? "on" : ""}" role="radio" data-action="tax-auto" data-v="${v}" aria-checked="${state.taxAuto === v}">${state.taxAuto === v ? "✓ " : ""}${n}</button>`).join("")}
          </div>
          ${taxWarnText() ? `<p class="note bad">${taxWarnText()}</p>` : ""}
          <div class="row wrap">
            <button class="btn small ghost" data-action="withdraw" data-v="50000" ${state.taxReserve < 50_000 ? 'disabled data-why="В копилке меньше 50 000 ₸"' : ""}>Вернуть 50 000 ₸</button>
            <button class="btn small ghost" data-action="withdraw" data-v="${state.taxReserve}" ${!state.taxReserve ? 'disabled data-why="Копилка пуста"' : ""}>Вернуть всё на развитие</button>
          </div>
        </div>

        <div class="panel">
          <h3>🏠 Ежемесячные платежи</h3>
          <div class="kv"><span>Аренда</span><b>${money(bills.rent)}</b></div>
          <div class="kv"><span>Зарплаты</span><b>${money(bills.salaries)}</b></div>
          ${bills.ownerPay ? `<div class="kv"><span>Зарплата владельца</span><b>${money(bills.ownerPay)}</b></div>` : ""}
          <div class="kv"><span>Коммуналка, интернет, касса</span><b>${money(bills.utilities)}</b></div>
          <div class="kv"><span>Налоги и взносы с зарплат</span><b>${money(bills.payroll)}</b></div>
          ${bills.branchMaint ? `<div class="kv"><span>Обслуживание техники филиалов</span><b>${money(bills.branchMaint)}</b></div>` : ""}
          ${bills.loans ? `<div class="kv"><span>Платежи по долгам</span><b>${money(bills.loans)}</b></div>` : ""}
          ${bills.branches ? `<div class="kv"><span>Филиалы: аренда и команды</span><b>${money(bills.branches)}</b></div>` : ""}
          <div class="kv total"><span>Итого · через ${daysWord(daysToMonthEnd())}</span><b>${money(bills.total)}</b></div>
          ${breakEvenLine()}
          ${state.investor?.success ? `<p class="muted">💼 Инвестор забирает ${INVESTOR_OFFER.share}% прибыли месяца, если она есть.</p>` : ""}
        </div>

        ${typeof paybackStrip === "function" ? paybackStrip() : ""}
        ${typeof compPanel === "function" ? compPanel() : ""}

        <div class="panel">
          <h3>🏦 Долги</h3>
          ${(state.loans || []).map((l) => `
            <div class="up">
              <div class="kv"><span>${l.icon} ${l.title}</span><b class="neg">${money(l.monthly * l.monthsLeft)}</b></div>
              <div class="kv"><span class="muted">${money(l.monthly)}/мес · осталось ${l.monthsLeft} мес.</span></div>
              <button class="btn small ghost" data-action="repay" data-id="${l.id}" ${state.cash < l.monthly * l.monthsLeft ? `disabled data-why="Не хватает ${money(l.monthly * l.monthsLeft - state.cash)}"` : ""}>Погасить досрочно</button>
            </div>`).join("") || `<p class="muted">Долгов нет.</p>`}
          <button class="btn small ghost" data-action="open-loans">Взять в долг</button>
        </div>

        ${opsFinancePanels()}

        <div class="panel">
          <h3>📅 Этот месяц (с дня ${state.ledger.startDay})</h3>
          <div class="kv"><span>Выручка</span><b class="pos">+${money(state.ledger.revenue)}</b></div>
          <div class="kv"><span>Закупки (кофе, молоко, стаканы, еда)</span><b class="neg">−${money(state.ledger.cogs)}</b></div>
          <div class="kv"><span>Списания, эквайринг, ТО</span><b class="neg">−${money((state.ledger.waste || 0) + (state.ledger.acq || 0) + (state.ledger.maint || 0))}</b></div>
          <div class="kv"><span>Непредвиденные расходы</span><b class="neg">−${money(state.ledger.unexpected + state.ledger.events)}</b></div>
          <div class="kv"><span>Вложения в развитие</span><b class="${state.ledger.upgrades >= 0.5 ? "neg" : ""}">${state.ledger.upgrades >= 0.5 ? "−" : ""}${money(state.ledger.upgrades)}</b></div>
        </div>
      </section>
      ${bar(backBtn())}`;
  },

  // ===== Отчёты =====
  reports() {
    return `
      <section class="screen">
        ${moneyNav("reports")}
        <h2>Статистика</h2>
        ${state.peakPlayed ? `<div class="panel compact"><div class="kv"><span>🔥 Час пик: сыграно ${state.peakPlayed}</span><b class="gold">рекорд серии ×${state.bestCombo || 0}</b></div></div>` : ""}
        <div class="panel">
          <h3>📈 Последние 30 дней</h3>
          ${chartDays(state.history.slice(-30))}
        </div>
        ${typeof foodReportPanel === "function" ? foodReportPanel() : ""}
        ${state.reports.length >= 2 ? `<div class="panel"><h3>📊 По месяцам</h3>${chartMonths(state.reports)}</div>` : ""}
        ${state.reports.length ? state.reports.slice().reverse().map((r) => `
          <button class="panel compact month-card" data-action="open-month" data-month="${r.month}" aria-label="Открыть отчёт месяца ${r.month}">
            <div class="kv"><span><b>Месяц ${r.month}</b> · дни ${r.from}–${r.to}</span><b class="${statement(r).net >= 0 ? "pos" : "neg"}">${signMoney(statement(r).net)}</b></div>
            <div class="kv"><span class="muted">Выручка ${r.branchRevenue ? `сети ${money(r.revenue + r.branchRevenue)} (главная ${money(r.revenue)})` : money(r.revenue)} · ☕ ${r.served} · ★ ${dec(r.avgRating)}</span><span class="month-go">Открыть ›</span></div>
          </button>`).join("") : `<p class="note">Первый месячный отчёт будет на ${CONFIG.monthDays}-й день.</p>`}
        <div class="panel">
          <h3>По дням</h3>
          <p class="muted">Дни без аренды и зарплат — они списываются раз в ${CONFIG.monthDays} дней, поэтому дни почти все в плюсе, а месяц может быть в минусе.</p>
          ${state.history.slice().reverse().slice(0, 30).map((h) => `<div class="kv"><span>День ${h.day} · ☕ ${h.served} · ★ ${numRu(h.rating)}</span><b class="${h.profit >= 0 ? "pos" : "neg"}">${signMoney(h.profit)}</b></div>`).join("") || `<p class="muted">Пока пусто.</p>`}
        </div>
      </section>
      ${bar(backBtn())}`;
  },

  day() {
    const d = state.day;
    const shown = d.hours.slice(0, state.dayShown);
    const done = state.dayShown >= d.hours.length;
    const first = state.firstGuest === "wait";
    const run = shown.reduce((a, h) => ({ served: a.served + h.served, revenue: a.revenue + h.revenue }), { served: (d.firstRev ? 1 : 0) + (d.hero?.saved || 0), revenue: (d.firstRev || 0) + (d.handRev || 0) }); // вместе с тем, что заработал сам за стойкой
    const now = shown.length ? shown[shown.length - 1].h + 1 : OPEN_HOUR;
    return `
      <section class="screen">
        <div class="day-line">
          <b>День ${d.dayNum}</b><b class="day-hour">${now}:00</b>
          <b id="hudCash" class="${d.cashBefore + (d.handCash || 0) < 0 ? "neg" : "gold"}" data-count="hud" data-short="1" data-v="${Math.round(d.cashBefore + (d.handCash || 0))}">${moneyTile(d.cashBefore + (d.handCash || 0))}</b>
        </div>
        <div class="day-sub">${weatherIco(d.weather)}<span>${WEEKDAYS[d.weekday ?? 0]} · ${d.weather.name}${d.weather.traffic ? ` · ${d.weather.traffic > 0 ? "+" : ""}${d.weather.traffic}% гостей` : ""}${d.at && d.at !== "main" ? ` · ${esc(d.atName)}` : ""}</span></div>
        <div class="progress"><span style="width:${(shown.length / d.hours.length) * 100}%"></span></div>
        <div class="scene-slot day"></div>
        <div id="heroBox">${d.peak ? "" : heroBox(d)}</div>
        ${typeof cafePulseLine === "function" ? cafePulseLine(d) : ""}
        ${peakSection(d)}
        ${decisionPanel(d)}
        ${craftWaiting(d) && typeof craftCardHtml === "function" ? craftCardHtml(d) : ""}
        ${effectChips(d.effectsToday)}
        <div class="hud two">
          <div><small>Продано чашек</small><b id="dayCups">${run.served}</b></div>
          <div><small>Выручка</small><b id="dayRev" class="gold" data-count="rev" data-v="${Math.round(run.revenue)}">${money(run.revenue)}</b></div>
        </div>
        ${d.peak || first ? "" : xpBar()}
        <details class="panel day-log" data-fold="daylog" ${UI_OPEN.daylog ? "open" : ""}>
          <summary>🕒 Журнал по часам${shown.length ? ` · ${shown[shown.length - 1].h}:00 — ☕ ${shown[shown.length - 1].served}` : ""}</summary>
        <div class="log">
          ${shown.map((h) => `
            <div class="log-hour ${h.events.length ? "has-ev" : ""}">
              <div class="log-top"><b>${h.h}:00</b><span>☕ ${h.served}${h.lost ? ` <span class="neg">· ушли ${h.lost}</span>` : ""}</span><span class="muted">${money(h.revenue)}</span></div>
              ${h.events.map((e) => `<div class="log-ev">${e}</div>`).join("")}
            </div>`).reverse().join("")}
        </div>
        </details>
      </section>
      ${d.peak ? peakBar() : bar(first
        ? `<button class="btn primary" data-action="serve-first">${FIRST_GUEST.button}</button>`
        : decisionWaiting(d)
        ? `<button class="btn ghost" disabled>Сначала реши ситуацию ☝️</button>`
        : craftWaiting(d) && craftRunning(d)
        ? craftServeBtn(d)
        : craftWaiting(d)
        ? `<button class="btn ghost" disabled>${d.craft.result ? "Сначала закончи с VIP-гостем ☝️" : "Тебя ждёт VIP-гость ☝️"}</button>`
        : done
        ? `<button class="btn primary" data-action="day-results">Итоги дня</button>`
        : `<button class="btn ghost" data-action="day-skip">Перемотать до вечера ⏩</button>`)}`;
  },

  results() {
    const d = state.day;
    const t = d.totals;
    const prev = state.history[state.history.length - 2];
    const monthSoon = state.dayNum % CONFIG.monthDays === 0;
    // этап 21: строки складываются в итог (по округлённым суммам), а «реально заработал» — за вычетом доли платежей месяца
    const rows = [d.totals.revenue, d.tips || 0, -d.totals.cogs, ...(d.ops || []).map(([, v]) => -v), ...d.unexpectedList.map(([, v]) => -v), d.net?.length ? d.branchProfit : 0];
    const before = rows.reduce((a, v) => a + Math.round(v), 0);
    const share = d.share ?? dayShareOfBills(d.dayNum);
    const real = before - share;
    const verdict =
      d.dayNum === 2 ? "Ажиотаж открытия начал спадать. Пора делать своих гостей." :
      real > 0 ? "День в плюсе!" : "День не окупил свою долю аренды и зарплат.";
    const tips = [];
    if (t.lost > t.guests * 0.15) tips.push("Много гостей ушло из-за очереди — найми бариста или купи вторую машину в «Развитии».");
    if (d.quality < 50) tips.push("Качество кофе низкое — гости не возвращаются. Прокачай скилл или обучи команду.");
    if (d.demand < 0.7 && !d.facts?.full) tips.push("Цены отпугивают гостей — загляни в «Меню».");
    return `
      <section class="screen">
        ${shopHud()}
        <p class="step">Итоги дня ${d.dayNum} · ${WEEKDAYS[d.weekday ?? 0]} · ${weatherIco(d.weather)} ${d.weather.name}${d.net?.length ? ` · играл: ${esc(d.atName || "")}` : ""}</p>
        <h2>${real >= 0 ? "🎉" : "😮‍💨"} ${verdict}</h2>
        ${isRecordDay(d) ? `<p class="record">🏅 Новый рекорд: ${t.served} ${plural(t.served, "чашка", "чашки", "чашек")} за день!</p>` : ""}
        <div class="hud two">
          <div><small>Чашек продано</small><b>${t.served}${prev ? ` <span class="${t.served >= prev.served ? "pos" : "neg"}">${t.served >= prev.served ? "▲" : "▼"}${Math.abs(t.served - prev.served)}</span>` : ""}</b></div>
          <div><small>Реально заработал ≈</small><b class="${real >= 0 ? "pos" : "neg"}">${signMoney(real)}</b></div>
        </div>
        ${whyPanel(d)}
        <div class="panel">
          <div class="kv"><span>Пришло гостей</span><b>${t.guests}</b></div>
          <div class="kv"><span>Ушли из-за очереди</span><b class="${t.lost ? "neg" : ""}">${t.lost}</b></div>
          <div class="kv"><span>Продано еды и выпечки</span><b>${t.pastry}</b></div>
          ${d.clearanceSold ? `<div class="kv"><span>🌙 Спасено по вечерней скидке −30%</span><b class="pos">${d.clearanceSold} шт</b></div>` : ""}
          ${d.foodTop?.length ? `<p class="muted food-hits">${d.foodTop.slice(0, 4).map((x) => { const it = FOOD_ITEMS.find((f) => f.id === x.id); return it ? `${it.icon} ${it.name} ×${x.n}` : ""; }).filter(Boolean).join(" · ")}</p>` : ""}
          ${d.top?.length ? `<div class="kv stack"><span>Хиты дня</span><div class="hits">${d.top.filter((x) => x.n && MENU_ITEMS.some((i) => i.id === x.id)).slice(0, 3).map((x) => { const it = MENU_ITEMS.find((i) => i.id === x.id); return `<div class="kv"><span>${drinkIco(it)} ${it.name}</span><b>${x.n}</b></div>`; }).join("")}</div></div>` : ""}
          <div class="kv"><span>Оценка гостей за день</span><b class="gold">${stars(d.rating)} ${String(d.rating).replace(".", ",")}</b></div>
          ${(d.peaks || []).map((x) => `<div class="kv"><span>🔥 Час пик ${x.hour}:00 · верно ${x.correct}/${x.total} · серия ${x.best}</span>${x.training ? '<b class="muted">тренировка</b>' : `<b class="${x.revBonus + x.tips >= 0 ? "pos" : "neg"}">${signMoney(x.revBonus + x.tips)}</b>`}</div>`).join("")}
          ${regDayLine(d)}
          ${d.hero ? `<div class="kv"><span>🙌 Ты за стойкой: удержал ${d.hero.saved}, допродал ${d.hero.upsold}</span><b class="pos">+${money(d.hero.profit)}</b></div>` : ""}
          ${typeof dayTacticsSummary === "function" ? dayTacticsSummary(d) : ""}
        </div>
        <div class="panel">
          <div class="kv"><span>Выручка</span><b class="pos">+${money(t.revenue)}</b></div>
          ${d.tips ? `<div class="kv"><span>Чаевые</span><b class="pos">+${money(d.tips)}</b></div>` : ""}
          <div class="kv"><span>Закупки: кофе, молоко, стаканы, еда</span><b class="neg">−${money(t.cogs)}</b></div>
          ${(d.ops || []).map(([txt, v]) => `<div class="kv"><span>${txt}</span><b class="neg">−${money(v)}</b></div>`).join("")}
          ${d.unexpectedList.map(([txt, v]) => `<div class="kv"><span>${txt}</span><b class="${v > 0 ? "neg" : "pos"}">${signMoney(-v)}</b></div>`).join("")}
          ${d.net?.length ? `<div class="kv"><span>🏙️ Остальные точки (после закупок)</span><b class="${d.branchProfit >= 0 ? "pos" : "neg"}">${signMoney(d.branchProfit)}</b></div>` : ""}
          <div class="kv total"><span>До аренды и зарплат</span><b class="${before >= 0 ? "pos" : "neg"}">${signMoney(before)}</b></div>
          <div class="kv"><span>🏠 Доля аренды и зарплат за день</span><b class="neg">−${money(share)}</b></div>
          <div class="kv total"><span>≈ Реально заработал</span><b class="${real >= 0 ? "pos" : "neg"}">${signMoney(real)}</b></div>
          <div class="kv"><span class="muted">🧾 Налог ${CONFIG.taxRate * 100}% начислен, спишется позже</span><b class="muted">${money(d.tax)}</b></div>
          <div class="kv"><span class="muted">Сами аренда и зарплаты уйдут одним платежом</span><b class="muted">${monthSoon ? "сегодня" : `через ${daysWord(daysToMonthEnd())}`}</b></div>
        </div>
        ${netDayPanel(d)}
        ${xpPanel(d)}
        ${typeof dayHookPanel === "function" ? dayHookPanel(d) : ""}
        ${tips.length ? `<div class="panel"><h3>💡 Советы</h3>${tips.map((x) => `<p class="muted">• ${x}</p>`).join("")}</div>` : ""}
        <button class="btn ghost small" data-action="share-day">📤 Поделиться днём</button>
        <button class="btn ghost small" data-action="day-card">🖼️ Картинка «Мой день»</button>
      </section>
      ${bar(`<button class="btn primary" data-action="after-day">${monthSoon ? "📊 Итоги месяца" : "Дальше →"}</button>`)}`;
  },

  graceend() { return graceEndScreen(); },
  report() { return reportScreen(state.report, bar(`<button class="btn primary" data-action="proceed">Дальше →</button>`)); },
  // Отчёт прошлого месяца из «Отчётов» (месяцы нажимаются)
  mreport() {
    const r = (state.reports || []).find((x) => x.month === state.mrSel) || (state.reports || [])[state.reports.length - 1];
    if (!r) return screens.reports();
    return reportScreen(r, bar(`<button class="btn ghost" data-action="open-reports">← К отчётам</button>`));
  },
  taxpaid() {
    const r = state.taxResult;
    return `
      <section class="screen">
        ${shopHud()}
        <p class="step">День оплаты налога</p>
        <div class="event ${r.penalty ? "bad" : "good"}">
          <div class="event-ico">🧾</div>
          <h2>${r.penalty ? "Налог оплачен с пеней" : "Налог оплачен"}</h2>
          <p>За ${CONFIG.taxPeriod} дней начислено ${money(r.owed)}.</p>
        </div>
        <div class="panel">
          <div class="kv"><span>Из копилки</span><b>${money(r.fromReserve)}</b></div>
          <div class="kv"><span>Со счёта</span><b class="${r.fromCash ? "neg" : ""}">${money(r.fromCash)}</b></div>
          ${r.penalty ? `<div class="kv"><span>Пеня за неуплату</span><b class="neg">${money(r.penalty)}</b></div>` : ""}
          ${r.later ? `<div class="kv"><span>🗓️ Рассрочка: остаток через ${CONFIG.monthDays} дн.</span><b>${money(r.later)}</b></div><p class="muted">${r.deferred ? `Денег не набралось даже на половину налога: дали отсрочку на месяц с пеней ${COSTS.taxDeferFine * 100}%. Откладывай в копилку — в «Финансах» это можно включить автоматически.` : "Денег после налога не хватило бы на платежи месяца, поэтому вторую часть налога перенесли — без пени."}</p>` : ""}
          <div class="kv total"><span>Осталось денег</span><b class="gold">${money(r.cashEnd)}</b></div>
        </div>
      </section>
      ${bar(`<button class="btn primary" data-action="proceed">Дальше →</button>`)}`;
  },

  event() {
    const e = currentEvent();
    const r = state.event.result;
    const c0 = e.choices[0], single = e.choices.length === 1 && !c0.roll;
    const facts0 = single ? [choiceCost(c0) ? `−${money(choiceCost(c0))}` : "", ...(c0.effects || []).map((x) => fxFact(x)[1])].filter(Boolean) : [];
    return `
      <section class="screen">
        ${shopHud()}
        <p class="step">${e.id === "chain" ? "📖 История" : `Ночь после дня ${state.dayNum}`}</p>
        <div class="event ${e.type}">
          <div class="event-art ${e.type}">${typeof eventIco === "function" ? eventIco(e) : e.icon}</div>
          <h2>${e.title}</h2>
          <p>${e.text}</p>
        </div>
        ${!r && single ? `
          ${facts0.length ? `<p class="note">${facts0.join(" · ")}</p>` : ""}` : r ? `
          <div class="panel">
            <p class="muted">Твой выбор: ${esc(r.choice)}</p>
            ${r.text ? `<p><b>${r.text}</b></p>` : ""}
            ${r.lines.map((l) => `<p>${l}</p>`).join("")}
          </div>` : `
          <div class="list">
            ${choiceOrder(e.chainId || e.id, e.choices.length).map((i) => { const c = e.choices[i]; return `
              <button class="opt choice" data-action="event-choice" data-idx="${i}" ${choiceCost(c) > state.cash ? "disabled" : ""}>
                <span class="opt-body"><b>${e.choices.length > 1 ? choiceLabel(c) : c.label}</b>
                  ${choiceInfo(c, e.choices.length === 1)}
                </span>
              </button>`; }).join("")}
          </div>`}
      </section>
      ${r ? bar(`<button class="btn primary" data-action="proceed">Дальше →</button>`)
        : single ? bar(`<button class="btn primary" data-action="event-ok" ${choiceCost(c0) > state.cash ? "disabled" : ""}>${c0.label}</button>`) : ""}`;
  },

  style() {
    const th = themeOf();
    return `
      <section class="screen">
        <p class="step">Стиль</p>
        <h2>Как выглядит кофейня</h2>
        <div class="scene-slot"></div>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Бонус от стиля</small><b class="pos">+${styleAtmosphere()}% гостей</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${questsOpen() ? `<button class="menu-btn wide" data-action="open-beans"><span>${beanIco()}</span><div><b>Магазин зёрен</b><small>${beansOf()} ${beanIco()} · эксклюзивные стены, декор, рамки альбома</small></div></button>` : ""}
        <div class="group">
          <h3>🖌️ Покраска стен</h3>
          <div class="themes">
            ${THEMES.map((t) => {
              const open = isUnlocked("theme", t.id);
              return `
              <button class="theme ${t.id === th.id ? "active" : ""} ${open ? "" : "locked"}" data-action="buy-theme" data-id="${t.id}" ${!open || (t.id !== th.id && t.cost > state.cash) ? "disabled" : ""}>
                <span class="swatch" style="background:linear-gradient(180deg, ${t.wall[0]} 0 60%, ${t.floor} 60% 100%)">${open ? "" : "🔒"}</span>
                <b>${t.name}</b><small>${!open ? `ур. ${unlockLevel("theme", t.id)}` : t.id === th.id ? "сейчас" : t.cost ? money(t.cost) : "бесплатно"}${open && t.atmosphere ? ` · +${t.atmosphere}%` : ""}</small>
              </button>`; }).join("")}
          </div>
        </div>
        <div class="group">
          <h3>🪴 Декор</h3>
          ${DECOR.map((d) => {
            const has = state.decor?.[d.id];
            if (!isUnlocked("decor", d.id)) return `
              <div class="up locked">
                <div class="up-head"><span class="opt-ico">🔒</span>
                  <div class="opt-body"><b>${d.name}</b><span class="muted">${d.desc}</span>
                  <span class="cost lock">${lockText("decor", d.id)}</span></div>
                </div>
              </div>`;
            return `
              <div class="up ${has ? "done" : ""}">
                <div class="up-head"><span class="opt-ico">${d.icon}</span>
                  <div class="opt-body"><b>${d.name}</b><span class="muted">${d.desc}</span>
                  <span class="cost">${has ? "✅ Уже есть" : money(d.cost)}${d.monthly ? ` · ${money(d.monthly)}/мес` : ""}</span></div>
                </div>
                ${has ? "" : `<button class="btn small ${d.cost > state.cash ? "ghost" : "primary"}" data-action="buy-decor" data-id="${d.id}" ${d.cost > state.cash ? "disabled" : ""}>${d.cost > state.cash ? "Не хватает денег" : "Купить"}</button>`}
              </div>`;
          }).join("")}
        </div>
      </section>
      ${bar(backBtn())}`;
  },

  album() { return albumScreen(); },

  levels() {
    const cur = curLevel();
    return `
      <section class="screen">
        <p class="step">Уровни кофейни</p>
        <h2>Что откроется дальше</h2>
        ${xpBar()}
        <div class="panel">
          <h3>Как набирать опыт</h3>
          <p class="muted">☕ каждая чашка · 📅 каждый день работы · ⭐ оценка гостей 4+ · 🏅 рекорд по чашкам · 🙌 тапы за стойкой · 🏆 цели · 📖 закрытые истории.</p>
        </div>
        ${LEVELS.slice(1).map((L) => `
          <div class="lvl-row ${L.lvl <= cur ? "done" : L.lvl === cur + 1 ? "next" : ""}">
            <div class="lvl-n">${L.lvl <= cur ? "✓" : L.lvl}</div>
            <div class="lvl-body">
              <div class="kv"><b>${esc(L.title)}</b><span class="muted">${fmt(L.xp)} XP</span></div>
              <div class="chips">${(L.unlock || []).map((u) => `<span class="chip">${unlockChip(u)}</span>`).join("")}${L.cash ? `<span class="chip gold">🎁 ${money(L.cash)}</span>` : ""}</div>
            </div>
          </div>`).join("")}
      </section>
      ${bar(backBtn())}`;
  },

  settings() {
    const d = diff();
    return `
      <section class="screen">
        <p class="step">Настройки</p>
        <h2>Игра</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="panel">
          <div class="kv"><span>🔊 Звук</span><button class="switch ${state.sound ? "on" : ""}" data-action="toggle-sound" aria-label="Звук"><i></i></button></div>
          <div class="kv"><span>🎧 Фон кофейни</span><button class="switch ${state.ambient !== false && state.sound !== false ? "on" : ""}" data-action="toggle-ambient" aria-label="Фоновый шум кофейни" ${state.sound === false ? "disabled" : ""}><i></i></button></div>
          <div class="kv"><span>📳 Вибрация</span><button class="switch ${state.vibro !== false ? "on" : ""}" data-action="toggle-vibro" aria-label="Вибрация"><i></i></button></div>
          <div class="kv"><span>💡 Подсказки для новичка</span><button class="switch ${state.hintsOff ? "" : "on"}" data-action="toggle-hints" aria-label="Подсказки"><i></i></button></div>
          <div class="kv"><span>Сложность</span><b>${d.icon} ${d.name}</b></div>
          <div class="kv"><span>Сохранение</span><b class="muted">${CLOUD ? "в телефоне и облаке Telegram" : "в этом браузере"}</b></div>
          ${socSettingsRow()}
          <div class="kv ver-row" data-action="ver-tap"><span>Версия</span><b class="muted">v${GAME_VERSION}</b></div>
        </div>
        ${devOn() ? `<div class="panel"><h3>🛠️ Для разработчика</h3><p class="muted">Воронка, время на экранах и отчёт, который можно отправить владельцу игры.</p><button class="btn small ghost" data-action="open-dev">Открыть отчёт</button></div>` : ""}

        <div class="panel">
          <h3>📦 Перенести прогресс</h3>
          <p class="muted">Скопируй код и вставь его на другом устройстве — игра продолжится с того же дня.</p>
          <button class="btn small ghost" data-action="export-save">Показать код сохранения</button>
          ${state.exportShown ? `<textarea id="exportBox" class="code" readonly>${exportCode()}</textarea>
            <button class="btn small primary" data-action="copy-save">Скопировать</button>` : ""}
          <textarea id="importBox" class="code" placeholder="Вставь сюда код AURA02:…"></textarea>
          <button class="btn small ghost" data-action="import-save">Загрузить из кода</button>
        </div>

        <div class="panel danger">
          <h3>🗑️ Начать заново</h3>
          <p class="muted">Весь прогресс этой кофейни удалится.</p>
          ${state.confirmReset
            ? `<div class="row"><button class="btn small ghost" data-action="cancel-reset">Отмена</button><button class="btn small danger" data-action="reset">Да, удалить и начать заново</button></div>`
            : `<button class="btn small ghost" data-action="ask-reset">Начать новую игру</button>`}
        </div>
      </section>
      ${bar(backBtn())}`;
  },

  team() {
    const team = syncTeam();
    const offToday = state.dayOffDay === state.dayNum;
    return `
      <section class="screen">
        <p class="step">Команда</p>
        <h2>Бариста</h2>
        <p class="muted">Загруженные дни утомляют. Настроение влияет на качество кофе. Ниже ${TEAM.quitBelow} — человек может уволиться.</p>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${typeof ownerCard === "function" ? ownerCard() : (ownerWorks() ? `<div class="panel compact"><div class="kv"><span>☕ ${esc(state.name)} (ты)</span><b>за стойкой</b></div></div>` : "")}
        ${team.length ? `
          <div class="hud two">
            <div><small>Среднее настроение</small><b>${moodFace(teamMood())} ${Math.round(teamMood())}</b></div>
            <div><small>Влияние на качество</small><b class="${teamMood() >= 60 ? "pos" : "neg"}">${teamMood() >= 60 ? "+" : ""}${Math.round((teamMood() - 60) * TEAM.qualityPerMood)}</b></div>
          </div>
          ${typeof baristaCardsHtml === "function" ? baristaCardsHtml(team) : team.map((m, i) => `
            <div class="up">
              <div class="kv"><span><b>${moodFace(m.mood)} ${m.name}</b>${m.pay ? ` · опытный, +${m.pay}% к окладу` : ""}</span><b class="${m.mood < 35 ? "neg" : ""}">${m.mood}/100</b></div>
              <span class="meter ${m.mood < 35 ? "low" : ""}"><i style="width:${m.mood}%"></i></span>
              <button class="btn small ghost" data-action="staff-bonus" data-idx="${i}" ${m.mood >= 100 ? 'disabled data-why="Настроение уже максимум"' : state.cash < TEAM.bonusCost ? `disabled data-why="Не хватает ${money(TEAM.bonusCost - state.cash)}"` : ""}>🎁 Премия ${money(TEAM.bonusCost)} · +${TEAM.bonusMood}</button>
            </div>`).join("")}
          ${typeof baristaTalkModal === "function" ? baristaTalkModal() : ""}
          <div class="panel">
            <h3>Для всей команды</h3>
            <button class="btn small ghost" data-action="team-pizza" ${state.cash < TEAM.pizzaCost * team.length ? `disabled data-why="Не хватает ${money(TEAM.pizzaCost * team.length - state.cash)}"` : ""}>🍕 Пицца-вечер · ${money(TEAM.pizzaCost * team.length)} · +${TEAM.pizzaMood} всем</button>
            <button class="btn small ghost" data-action="team-dayoff" ${offToday ? 'disabled data-why="Сегодня уже был выходной"' : ""}>🛌 Выходной по очереди · бесплатно · +${TEAM.dayOffMood} всем, завтра −20% скорости</button>
          </div>` : `<p class="note">Ты работаешь один. Нанять бариста можно в «Развитии».</p>`}
      </section>
      ${bar(backBtn())}`;
  },

  rescue() {
    const need = Math.max(0, -state.cash);
    const voluntary = state.loanMode === "voluntary";
    const sellable = UPGRADES.filter((u) => upLevel(u.id) > 0);
    const anyLoan = LOANS.some((L) => !loanBlocked(L) && loanChance(L) > 0);
    return `
      <section class="screen">
        ${voluntary ? `<p class="step">Финансы</p><h2>Взять в долг</h2>
          <p class="muted">Платёж по долгу списывается вместе с арендой раз в ${CONFIG.monthDays} дней.</p>` : `
        <div class="event bad">
          <div class="event-ico">🆘</div>
          <h2>Деньги закончились</h2>
          <p>Не хватает <b class="neg">${money(need)}</b>, чтобы закрыть платежи. Можно закрыться — а можно найти деньги и продолжить.</p>
        </div>`}
        <div class="hud two">
          <div><small>На счету</small><b class="${state.cash < 0 ? "neg" : "gold"}">${money(state.cash)}</b></div>
          <div><small>Долги</small><b>${money(debtTotal())}</b></div>
        </div>
        ${state.rescueMsg ? `<p class="note">${state.rescueMsg}</p>` : ""}
        ${LOANS.map((L) => {
          const blocked = loanBlocked(L);
          const ch = loanChance(L);
          return `
            <div class="up">
              <div class="up-head"><span class="opt-ico">${L.icon}</span>
                <div class="opt-body"><b>${L.name}</b><span class="muted">${L.desc}</span>
                  <span class="cost">${blocked || (ch < 100 ? `Шанс согласия ${ch}%` : "Одобрят точно")} · до ${money(L.max)}</span>
                  ${blocked ? "" : `<span class="muted">${loanPriceText(L, loanPick(L, need))}</span>`}</div>
              </div>
              ${blocked ? "" : `<div class="loan-sums" role="radiogroup" aria-label="Сумма кредита">${loanAmounts(L, need).map((a) =>
                `<button class="loan-sum ${a === loanPick(L, need) ? "on" : ""}" role="radio" aria-checked="${a === loanPick(L, need)}" data-action="loan-sum" data-id="${L.id}" data-amount="${a}">${moneyShort(a)}</button>`).join("")}</div>
              <button class="btn small ${need ? "primary" : "ghost"}" data-action="take-loan" data-id="${L.id}" data-amount="${loanPick(L, need)}">Взять ${money(loanPick(L, need))}</button>`}
            </div>`;
        }).join("")}
        ${sellable.length ? `
          <div class="panel">
            <h3>🔨 Продать улучшения за 50%</h3>
            ${sellable.map((u) => `<button class="btn small ghost" data-action="sell-upgrade" data-id="${u.id}">${u.icon} ${u.name} → +${money(u.levels[upLevel(u.id) - 1] * 0.5)}</button>`).join("")}
          </div>` : ""}
        ${!voluntary && !anyLoan && !sellable.length && state.cash < 0 ? `<p class="note bad">Больше занять негде и продать нечего.</p>` : ""}
      </section>
      ${bar(voluntary
        ? `<button class="btn ghost" data-action="open-finance">← К финансам</button>`
        : state.cash >= 0
        ? `<button class="btn primary" data-action="proceed">✅ Продолжить работу</button>`
        : `<button class="btn ghost" data-action="go-bankrupt">Закрыть кофейню</button>`)}`;
  },

  victory() {
    return `
      <section class="screen intro">
        <div class="cup">👑</div>
        <h2>Сеть из ${pointCount()} кофеен!</h2>
        <p class="lead">${esc(state.name)}, за ${daysWord(state.dayNum)} ты построил(а) настоящую сеть.<br/>Aura02 Coffee — теперь знают в каждом районе.</p>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="panel" style="width:100%;max-width:340px;text-align:left">
          <div class="kv"><span>Точек в сети</span><b>${pointCount()} / ${BRANCH.max + 1}</b></div>
          <div class="kv"><span>Выручка сети за месяц</span><b>${money(netMonthRevenue())}</b></div>
          <div class="kv"><span>Средний рейтинг</span><b>★ ${dec(avgRating())}</b></div>
          <div class="kv"><span>Целей выполнено</span><b>${(state.goalsDone || []).length}/${GOALS.length}</b></div>
        </div>
        <p class="muted">Игра продолжается: впереди ещё районы, бонусы сети и новые цели.</p>
        <button class="btn primary" data-action="to-hub">Продолжить играть</button>
        <button class="btn gold" data-action="open-franchise">🌆 Продать сеть и открыть новый город</button>
        <button class="btn ghost" data-action="share-win">📤 Похвастаться</button>
        <button class="btn ghost" data-action="reset">Новая игра</button>
      </section>`;
  },

  bankrupt() {
    const days = state.dayNum;
    return `
      <section class="screen intro">
        <div class="cup">💀</div>
        <h2>Банкротство</h2>
        <p class="lead">Деньги закончились, и кофейню пришлось закрыть.<br/>Ты продержался ${daysWord(days)}.</p>
        <button class="btn primary" data-action="restart-keep">Начать заново${(state.fr?.total || state.fr?.circles) ? ` · ⭐ ${state.fr.stars}` : ""}</button>
        ${(state.fr?.total || state.fr?.circles) ? `<p class="muted">Звёзды, перки, альбом гостей и зёрна останутся с тобой.</p>` : ""}
      </section>`;
  },
};

