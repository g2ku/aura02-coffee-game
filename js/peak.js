// ============================================================
//  Aura02 Coffee — час пик: мини-игра за стойкой
//  Грузится после level.js. Баланс — PEAK в data.js.
//  Состояние: state.day.peak = { hour, stage: "ask" | "play" | "result" } — на паузе день не тикает.
//  Ход игры живёт в Peak.run (в памяти), поэтому сохранение посреди часа пик = «бариста справились сами».
// ============================================================

const Peak = { run: null };
const peakIcon = (id) => MENU_ITEMS.find((x) => x.id === id);
// Этап 19б: в стиле C гости часа пик стоят на сцене, заказ — пузырём над головой (scenec.js); карточки в панели только у старых стилей A/B/«как сейчас»
const peakOnScene = () => typeof scene !== "undefined" && scene.isC();
const lerp = (a, b, t) => a + (b - a) * t;

// Четыре самых ходовых включённых напитка
function peakDrinks() {
  const menu = menuOf();
  const on = MENU_ITEMS.filter((it) => menu[it.id]?.on && isUnlocked("drink", it.id)).sort((a, b) => b.pop - a.pop);
  return (on.length >= 3 ? on : MENU_ITEMS.slice(0, 3)).slice(0, 4);
}
const peakMult = (combo) => PEAK.combo.filter((n) => combo >= n).length;
const peakTraining = () => !state.peakPlayed; // самый первый час пик — без штрафов и медленнее

// Подсказка по ходу тренировки: какой напиток ждёт самый нетерпеливый гость и где он стоит
function peakCoach() {
  const r = Peak.run;
  if (!r?.training) return;
  const el = document.getElementById("peakHint");
  if (!el) return;
  const list = [...r.guests].sort((a, b) => a.id - b.id), g = [...list].sort((a, b) => a.left - b.left)[0];
  let text = PEAK.text.wait;
  if (g) {
    const i = list.indexOf(g), who = list.length < 2 ? "гость" : i === 0 ? "гость слева" : i === list.length - 1 ? "гость справа" : "гость посередине";
    text = PEAK.text.tap.replace("{drink}", peakIcon(g.order).name).replace("{who}", who);
  }
  if (r.elapsed < (r.praiseUntil || 0)) text = PEAK.text.streak.replace("{m}", peakMult(r.combo));
  if (el.textContent !== text) { // новый узел вместо смены текста: iOS перерисовывал только область старой строки и обрезал вторую
    const p = el.cloneNode(false); p.textContent = text; el.replaceWith(p);
  }
  document.querySelectorAll(".peak-btn").forEach((b) => b.classList.toggle("want", !!g && b.dataset.id === g.order));
}

// «Перемотать» останавливается перед ближайшим часом пик, чтобы не пропустить его случайно
function nextPeakStop(d) {
  const def = PEAK.hours.find((p) => p.h > state.dayShown && isUnlocked("feature", p.unlock) && !d.peaksDone?.[p.h] && d.hours[p.h].guests >= PEAK.minHourGuests);
  return def ? def.h : Infinity;
}

// Вызывается из render(): решает, пора ли предложить час пик
function preparePeak() {
  const d = state.day;
  if (!d || !state.xpVer) return;
  if (d.peak && d.peak.stage === "play" && !Peak.run) { // перезагрузили страницу посреди пика
    logPeak(false, OPEN_HOUR + d.peak.hour);
  d.peaksDone = { ...(d.peaksDone || {}), [d.peak.hour]: "skip" };
    d.peak = null;
  }
  if (d.peak || decisionWaiting(d)) return;
  const def = PEAK.hours.find((p) => p.h === state.dayShown);
  if (!def || !isUnlocked("feature", def.unlock) || d.peaksDone?.[def.h]) return;
  if (d.hours[def.h].guests < PEAK.minHourGuests) { d.peaksDone = { ...(d.peaksDone || {}), [def.h]: "none" }; return; }
  d.peak = { hour: def.h, stage: "ask" };
}

// ---------- Разметка ----------
function peakCard(g) {
  const it = peakIcon(g.order), k = g.kind;
  return `<div class="pg ${k.id}" data-gid="${g.id}">
    <div class="pg-order">${drinkIco(it, "")}<small>${it.name}</small></div>
    <div class="pg-face"><svg viewBox="0 0 52 52"><circle class="pg-ring" cx="26" cy="26" r="22" style="animation-duration:${Math.round(g.patience)}ms;animation-delay:-${Math.round(g.patience - g.left)}ms"/></svg><span>${g.reg ? regIco(regById(g.reg), "port") : g.face}</span></div>
    <small class="pg-tag">${k.tag || ""}</small>
  </div>`;
}
function peakComboHtml(r) {
  const m = peakMult(r.combo);
  return `<b>×${m}</b><span>серия ${r.combo}</span>`;
}

function peakSection(d) {
  const pk = d.peak;
  if (!pk) return "";
  const time = `${OPEN_HOUR + pk.hour}:00`;
  if (pk.stage === "ask") {
    return `
      <div class="peak ask" id="peakBox">
        <div class="kv"><b>🔥 Час пик · ${time}</b><span class="muted">${Math.round(PEAK.duration / 1000)} сек</span></div>
        <p>${peakTraining() ? PEAK.text.trainAsk : PEAK.text.ask}</p>
      </div>`;
  }
  if (pk.stage === "play" && Peak.run) {
    const r = Peak.run;
    return `
      <div class="peak" id="peakBox">
        <div class="kv"><b>🔥 Час пик · ${time}</b><span class="muted" id="peakTime">${Math.ceil((PEAK.duration - r.elapsed) / 1000)} с</span></div>
        <div class="peak-timebar"><i id="peakBar" style="width:${clamp((1 - r.elapsed / PEAK.duration) * 100, 0, 100)}%"></i></div>
        <div class="peak-combo" id="peakCombo">${peakComboHtml(r)}</div>
        <p class="${r.training ? "peak-hint coach" : "muted peak-hint"}" id="peakHint">${r.training ? PEAK.text.wait : PEAK.text.normal}</p>
        ${peakOnScene() ? "" : `<div class="peak-guests" id="peakGuests">${r.guests.map(peakCard).join("")}</div>`}
      </div>`;
  }
  if (pk.stage === "result" && pk.res) {
    const x = pk.res;
    // этап 22: тренировка не заканчивается «поражением» — без процентов и нулей, только то, что получилось
    if (x.training) return `
      <div class="peak result" id="peakBox">
        <div class="kv"><b>🔥 Тренировка · ${time}</b></div>
        <p><b>${PEAK.text.trainResult}</b></p>
        ${x.correct ? `<div class="kv"><span>Налито верно</span><b class="pos">${x.correct}</b></div>` : ""}
        ${Math.round(x.xp) > 0 ? `<div class="kv"><span>🎓 Опыт</span><b class="gold">+${Math.round(x.xp)} XP</b></div>` : ""}
        <p class="muted">${PEAK.text.trainDone}</p>
      </div>`;
    return `
      <div class="peak result" id="peakBox">
        <div class="kv"><b>🔥 Час пик · ${time} — итог</b><b class="${x.q >= 0.6 ? "pos" : x.q >= 0.3 ? "gold" : "neg"}">${Math.round(x.q * 100)}% довольных</b></div>
        <div class="kv"><span class="muted">Верно ${x.correct} из ${x.total}</span><b>лучшая серия ${x.best}</b></div>
        <div class="kv"><span>💰 Чаевые</span><b class="pos">+${money(x.tips)}</b></div>
        <div class="kv"><span>${x.revBonus >= 0 ? "📈 Бонус к выручке часа" : "📉 Минус к выручке часа"}</span><b class="${x.revBonus >= 0 ? "pos" : "neg"}">${signMoney(x.revBonus)}</b></div>
        <div class="kv"><span>⭐ Оценка дня</span><b class="${x.rating >= 0 ? "pos" : "neg"}">${x.rating > 0 ? "+" : ""}${dec(x.rating, 2)}</b></div>
        <div class="kv"><span>🎓 Опыт</span><b class="gold">+${Math.round(x.xp)} XP</b></div>
        ${x.fail ? `<p class="note bad">💬 ${PEAK.text.fail} −${popWord(x.fail.pop)} в день и ${x.fail.traffic}% гостей на ${daysWord(x.fail.days)}.</p>` : ""}
        ${x.reg ? `<div class="kv"><span>⭐ ${regIco(regById(x.reg.id), "inl")} ${esc(firstName(regById(x.reg.id)))}</span><b class="${x.reg.ok ? "pos" : ""}">${x.reg.ok ? `дружба ${x.reg.fr}/${GUESTS.friendMax}` : gform(regById(x.reg.id), "ушёл недовольный", "ушла недовольной")}</b></div>` : ""}
      </div>`;
  }
  return "";
}

// Нижняя панель: что нажимать
function peakBar() {
  const pk = state.day.peak;
  if (!pk) return "";
  if (pk.stage === "ask") return bar(`<button class="btn ghost" data-action="peak-skip">Бариста справятся сами</button><button class="btn primary" data-action="peak-start">🔥 Встать за стойку</button>`);
  if (pk.stage === "play" && Peak.run) return bar(`<div class="peak-btns">${Peak.run.drinks.map((it) => `<button class="peak-btn" data-action="peak-order" data-id="${it.id}" style="--dc:${PEAK_COLOR[it.id] || "#f0c766"}"><span>${drinkIco(it, "")}</span><b><i class="pb-full">${it.name}</i><i class="pb-short">${PEAK_SHORT[it.id] || it.name}</i></b></button>`).join("")}</div>`);
  return bar(`<button class="btn primary" data-action="peak-continue">Продолжить день →</button>`);
}

// ---------- Ход мини-игры ----------
function peakStart() {
  const d = state.day;
  if (!d?.peak || Peak.run) return;
  Sound.unlock();
  Peak.run = { hour: d.peak.hour, drinks: peakDrinks(), elapsed: 0, last: performance.now(), nextAt: 500, uid: 0, guests: [], correct: 0, angry: 0, combo: 0, shield: Math.round(frFx("comboSave")), best: 0, tips: 0, ratingSum: 0, ended: false, timer: 0,
    tipScale: clamp(d.hours[d.peak.hour].served / PEAK.refGuests, PEAK.tipScale[0], PEAK.tipScale[1]) * (1 + regFx("tipsPct") / 100), training: peakTraining() };
  const drinks = Peak.run.drinks;
  if (!Peak.run.training && Math.random() < PEAK.reg.chance) { Peak.run.regPick = regPeakPick(drinks); Peak.run.regAt = rand(0.15, 0.5) * PEAK.duration; }
  d.peak.stage = "play";
  haptic("medium"); Sound.bell();
  go({});
  if (peakOnScene()) scene.canvas.scrollIntoView({ block: "start", behavior: "smooth" });
  else { document.getElementById("peakBox")?.scrollIntoView({ block: "center" }); scene.spawn(6, 0, PEAK.duration * 0.8, d.hours[d.peak.hour].revenue); }
  Peak.run.last = performance.now();
  Peak.run.timer = setInterval(peakTick, 100);
}

function peakSkip() {
  const d = state.day;
  if (!d?.peak) return;
  d.peaksDone = { ...(d.peaksDone || {}), [d.peak.hour]: "skip" };
  d.peak = null;
  go({});
}

function peakNewGuest(r) {
  const t = clamp(r.elapsed / PEAK.duration, 0, 1);
  const kind = r.training ? PEAK.kinds[0] : pickWeighted(PEAK.kinds);
  const drink = pickWeighted(r.drinks, (x) => x.pop);
  const taken = new Set(r.guests.map((g) => g.order));
  // чтобы не было двух гостей с одним заказом подряд — пробуем выбрать другой
  const free = r.drinks.filter((x) => !taken.has(x.id));
  const it = free.length && Math.random() < 0.7 ? pickWeighted(free, (x) => x.pop) : drink;
  const pat = (1 + regFx("patience") / 100) * (r.training ? PEAK.train.patience : 1);
  let patience = lerp(PEAK.patience[0], PEAK.patience[1], t) * kind.patience * pat;
  let g = { id: ++r.uid, kind, order: it.id, face: kind.face || PEAK.faces[randInt(0, PEAK.faces.length - 1)], patience, left: patience };
  if (r.regPick && !r.regSpawned && r.elapsed >= r.regAt) { // постоянный гость с ⭐
    const rg = r.regPick, rk = PEAK.reg;
    patience = lerp(PEAK.patience[0], PEAK.patience[1], t) * rk.patience * pat;
    g = { id: g.id, kind: { id: "reg", pay: rk.pay, patience: rk.patience, rating: rk.rating, face: rg.icon, tag: `⭐ ${firstName(rg)}` }, order: rg.fav, face: rg.icon, patience, left: patience, reg: rg.id };
    r.regSpawned = true;
  }
  r.guests.push(g);
  if (!peakOnScene()) document.getElementById("peakGuests")?.insertAdjacentHTML("beforeend", peakCard(g));
  Sound.tone("peakIn", [880], { type: "sine", vol: 0.025, len: 0.06, throttle: 150 });
  r.nextAt = r.elapsed + lerp(PEAK.arrive[0], PEAK.arrive[1], t) * rand(0.8, 1.2) * (r.training ? PEAK.train.arrive : 1);
}

function peakRemoveCard(g, cls) {
  const el = document.querySelector(`.pg[data-gid="${g.id}"]`);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.remove(), 380);
}
function peakCombo(r, bump) {
  const el = document.getElementById("peakCombo");
  if (!el) return;
  el.innerHTML = peakComboHtml(r);
  el.classList.remove("bump", "lost");
  void el.offsetWidth;
  el.classList.add(bump || "bump");
  el.classList.toggle("hot", peakMult(r.combo) >= 3);
}
function peakFloat(text, g, cls = "") {
  if (peakOnScene()) { scene.peakFloat(g?.id, text, cls); return; } // цифры всплывают над гостем на сцене
  const box = document.getElementById("peakBox");
  const card = g && document.querySelector(`.pg[data-gid="${g.id}"]`);
  if (!box) return;
  const el = document.createElement("span");
  el.className = `peak-pop ${cls}`;
  el.textContent = text;
  el.style.left = (card ? card.offsetLeft + card.offsetWidth / 2 : box.clientWidth / 2) + "px";
  box.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function peakServe(g) {
  const r = Peak.run;
  const before = peakMult(r.combo);
  r.combo++; r.best = Math.max(r.best, r.combo); r.correct++;
  const mult = peakMult(r.combo);
  const price = menuOf()[g.order]?.price || peakIcon(g.order).base;
  const tip = r.training ? 0 : Math.max(10, Math.round(price * g.kind.pay * PEAK.tipPct * mult * r.tipScale / 10) * 10);
  r.tips += tip;
  if (g.kind.id === "vip" || g.kind.id === "critic") questEvent(g.kind.id, 1, { nosave: true });
  r.ratingSum += PEAK.rating.ok * g.kind.rating;
  r.guests = r.guests.filter((x) => x !== g);
  peakRemoveCard(g, "ok");
  peakFloat(tip ? `+${fmt(tip)} ₸` : "Верно!", g, g.kind.id === "vip" ? "vip" : "");
  if (g.reg) { r.regRes = regPeakWin(g.reg); peakFloat(`❤️ дружба ${r.regRes.fr}/${GUESTS.friendMax}`, null, "vip"); }
  peakCombo(r);
  if (r.training && mult > before) r.praiseUntil = r.elapsed + 1500;
  if (mult > before && (mult === 3 || mult === 5)) { Sound.combo(mult); haptic("heavy"); document.getElementById("peakCombo")?.classList.add("shake-big"); }
  else { Sound.coin(); haptic(); }
}
function peakAngry(g) {
  const r = Peak.run;
  r.guests = r.guests.filter((x) => x !== g);
  r.angry++; r.ratingSum -= PEAK.rating.bad * g.kind.rating;
  if (g.reg) r.regRes = { id: g.reg, ok: false };
  const saved = peakShield(r);
  const had = saved ? 0 : r.combo; if (!saved) r.combo = 0;
  peakRemoveCard(g, "angry");
  if (peakOnScene()) scene.peakMark(g.id, "angry");
  peakFloat(g.kind.id === "critic" ? "😠 критик!" : "😠", g, "bad");
  if (saved) peakFloat("🛡️ комбо цело", g, "good");
  if (had) peakCombo(r, "lost");
  Sound.tone("peakBad", [330, 262], { type: "sawtooth", vol: 0.03, len: 0.15, gap: 0.08, throttle: 150 });
  notify("warning");
}
// Перк франшизы «Невозмутимый бариста»: первые N ошибок в часе пик не сбрасывают комбо
function peakShield(r) {
  if (r.combo > 0 && r.shield > 0) { r.shield--; return true; }
  return false;
}
function peakWrong() {
  const r = Peak.run;
  const saved = peakShield(r);
  const had = saved ? 0 : r.combo; if (!saved) r.combo = 0;
  if (saved) peakFloat("🛡️ комбо цело", null, "good");
  if (had) peakCombo(r, "lost");
  const bar = document.querySelector(".peak-btns");
  bar?.classList.remove("shake"); void bar?.offsetWidth; bar?.classList.add("shake");
  Sound.bad(); notify("error");
}
function peakOrder(id) {
  const r = Peak.run;
  if (!r || r.ended || LevelFx.open) return;
  const cands = r.guests.filter((g) => g.order === id).sort((a, b) => a.left - b.left);
  cands.length ? peakServe(cands[0]) : peakWrong();
}

function peakTick() {
  const r = Peak.run;
  if (!r || r.ended) return;
  const now = performance.now();
  const dt = LevelFx.open || state.screen !== "day" ? 0 : Math.min(250, now - r.last);
  r.last = now;
  r.elapsed += dt;
  for (const g of [...r.guests]) { g.left -= dt; if (g.left <= 0) peakAngry(g); }
  if (r.elapsed < PEAK.duration && r.guests.length < (r.training ? PEAK.train.maxQueue : PEAK.maxQueue) && r.elapsed >= r.nextAt) peakNewGuest(r);
  const t = document.getElementById("peakTime"), b = document.getElementById("peakBar");
  if (t) t.textContent = `${Math.max(0, Math.ceil((PEAK.duration - r.elapsed) / 1000))} с`;
  if (b) b.style.width = clamp((1 - r.elapsed / PEAK.duration) * 100, 0, 100) + "%";
  peakCoach();
  if (r.elapsed >= PEAK.duration && (!r.guests.length || r.elapsed >= PEAK.duration + PEAK.grace)) peakFinish();
}

// ---------- Итог часа пик ----------
function peakFinish() {
  const r = Peak.run, d = state.day;
  r.ended = true; clearInterval(r.timer); Peak.run = null;
  const total = r.correct + r.angry;
  const q = total ? r.correct / total : 0;
  const basis = d.hours[r.hour].revenue;
  let revBonus = total >= PEAK.minGuests ? Math.round(basis * lerp(PEAK.revMin, PEAK.revMax, q) / 10) * 10 : 0;
  let rating = clamp(r.ratingSum, PEAK.rating.min, PEAK.rating.max);
  if (r.training) { revBonus = 0; rating = Math.max(0, rating); } // тренировка: без денег и без штрафов
  const money_ = revBonus + r.tips;
  const xp = r.correct * PEAK.xpOrder + (total >= PEAK.minGuests ? PEAK.xpBonus * q : 0);

  const tax = Math.max(0, revBonus) * CONFIG.taxRate;
  const fee = Math.max(0, revBonus) * feeRate(); // комиссия банка с добавки к выручке
  const L = { ...state.ledger };
  L.tips += r.tips; L.revenue += revBonus; L.taxAccrued += tax; L.acq = (L.acq || 0) + fee;
  addDayFee(d, fee);
  d.tips += r.tips; d.totals.revenue += revBonus; d.handRev = (d.handRev || 0) + revBonus; d.profit += money_ - fee; d.cashAfter += money_ - fee; d.tax += tax;
  d.rating = Math.round(clamp(d.rating + rating, 1, 5) * 10) / 10;
  const ratings = [...state.ratings]; ratings[ratings.length - 1] = d.rating;
  const history = [...state.history];
  history[history.length - 1] = { ...history[history.length - 1], profit: d.profit, rating: d.rating };
  const res = { training: r.training, hour: OPEN_HOUR + r.hour, correct: r.correct, total, best: r.best, tips: r.tips, revBonus, rating, xp, q, reg: r.regRes ? { id: r.regRes.id, ok: r.regRes.ok, fr: r.regRes.fr, maxed: !!r.regRes.maxed } : null };
  // этап 23: провал — теряем постоянных гостей и получаем плохой отзыв (не чаще, чем пока действует прошлый)
  let popLost = 0;
  if (!r.training && total >= PEAK.minGuests && q < PEAK.fail.q && !state.effects.some((e) => e.source === "peak_fail")) {
    const F = PEAK.fail;
    popLost = Math.min(Math.round(curPop()), Math.max(F.popMin, Math.round(curPop() * F.popPct / 100)));
    res.fail = { pop: popLost, traffic: F.traffic, days: F.days };
    state.effects = [...state.effects, { kind: "traffic", value: F.traffic, daysLeft: F.days, source: "peak_fail", icon: "💬", title: "Отзыв после часа пик" }];
    if (popLost && !curBranch()) state.pop = Math.max(0, state.pop - popLost);
    else if (popLost) { const b = curBranch(); b.pop = Math.max(0, b.pop - popLost); }
  }
  logPeak(true, OPEN_HOUR + r.hour, Math.round(q * 100), r.best);
  d.peaks = [...(d.peaks || []), res];
  d.peaksDone = { ...(d.peaksDone || {}), [r.hour]: "done" };
  d.peak = { hour: r.hour, stage: "result", res };
  d.xp = { ...(d.xp || {}), peak: (d.xp?.peak || 0) + xp };
  questEvent("peak", 1, { nosave: true });
  passAdd("peak", q);
  questEvent("orders", r.correct, { nosave: true });
  questEvent("combo", r.best, { nosave: true });
  if (typeof contractNoteCombo === "function") contractNoteCombo(r.best);
  if (total >= PEAK.minGuests) questEvent("peakq", Math.round(q * 100), { nosave: true });

  Sound.good(); notify("success");
  go({
    cash: state.cash + money_ - fee, taxOwed: state.taxOwed + tax, ledger: L, ratings, history,
    bestCombo: Math.max(state.bestCombo || 0, r.best), peakPlayed: (state.peakPlayed || 0) + 1,
  });
  addXp(xp, { float: true });
  if (r.regRes?.maxed) setTimeout(() => regCelebrate(r.regRes.id), 500);
}

function peakContinue() {
  const d = state.day;
  if (!d?.peak) return;
  d.peak = null;
  go({});
}
