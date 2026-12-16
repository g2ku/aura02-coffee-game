// ============================================================
//  Aura02 Coffee — постоянные гости и альбом-коллекция (этап 3)
//  Грузится после peak.js. Контент и баланс — REGULARS / GUESTS / GUEST_FX в data.js.
//
//  Как это работает:
//   • Раз в день (с 4-го уровня, когда открывается «Альбом гостей») с шансом приходит один постоянный гость: startDay кладёт
//     в день `day.reg = { id, hour, st }` (st: pending → here → done | gone). Когда наступает его час, на сцене появляется
//     гость с ⭐; тап → диалог «Что он обычно берёт?». Верно — дружба +1 и XP, на 3-й дружбе — постоянный бонус.
//     Не тапнул — гость сам уходит, без штрафа.
//   • В часе пик иногда приходит знакомый гость с ⭐ (peak.js вызывает regPeakPick/regPeakWin).
//   • Прогресс хранится в state.regs[id] = { fr — дружба, m — промахов подряд, n — ответов, last — день последнего визита }.
//   • Бонусы дружбы читает regFx(ключ) — как levelFx/upFx; ключи описаны в GUEST_FX (data.js).
// ============================================================

const RegFx = { open: false, el: null, id: "", opts: [], res: null };

const regById = (id) => REGULARS.find((r) => r.id === id);
const regOf = (id) => ({ fr: 0, m: 0, n: 0, last: -1, ...(state.regs?.[id] || {}) });
function regSet(id, patch) { state.regs = { ...(state.regs || {}), [id]: { ...regOf(id), ...patch } }; }
// В счёт альбома (6/12/24) идут только обычные гости; событийные (ev) — отдельный раздел «праздничных»
const regIsMain = (r) => !r.ev && !r.city; // обычные гости Алматы; событийные и городские — отдельные разделы альбома
const regMain = () => REGULARS.filter(regIsMain);
const regFriends = () => regMain().filter((r) => (state.regs?.[r.id]?.fr || 0) >= GUESTS.friendMax);
const regMet = () => regMain().filter((r) => (state.regs?.[r.id]?.n || 0) > 0);
const albumOpen = () => isUnlocked("feature", "album");
const firstName = (r) => r.short || r.name.split(" ")[0];
// Форма слова по полу гостя: gform(r, "заходил", "заходила")
const gform = (r, m, f) => (REG_FEMALE.includes(r.id) ? f : m);
const heartRow = (n) => "❤️".repeat(n) + "🤍".repeat(Math.max(0, GUESTS.friendMax - n));

// Постоянные бонусы: друзья (дружба 3) + полученные награды альбома
function regFx(key) {
  let s = 0;
  for (const r of REGULARS) if ((state.regs?.[r.id]?.fr || 0) >= GUESTS.friendMax) s += r.bonus.fx[key] || 0;
  for (const w of GUESTS.rewards) if ((state.albumClaimed || []).includes(w.n)) s += w.fx[key] || 0;
  return s + frFx(key); // перки франшизы (js/franchise.js) идут в те же ключи
}

// Гость зимнего сезона раньше делил id "gulnara" с Гүлнар-апой из Шымкента — а с ним и дружбу. Разделяем один раз.
function migrateRegIds() {
  if (state.regIdVer) return;
  state.regIdVer = 1;
  const OLD = "gulnara", NEW = "gulnara_winter", fr = state.fr || {};
  const inShymkent = (fr.city === "shymkent" && state.dayNum > 0) || !!fr.sold?.shymkent || (fr.hist || []).some((h) => h.city === "shymkent");
  // «гарантированный визит» давала только награда сезона; сегодняшний гость вне Шымкента — тоже сезонный
  if (state.regGuaranteed === OLD) state.regGuaranteed = NEW;
  if (state.day?.reg?.id === OLD && fr.city !== "shymkent") state.day.reg = { ...state.day.reg, id: NEW };
  const x = state.regs?.[OLD];
  if (!x || state.regs[NEW]) return;
  if (!inShymkent) { // в Шымкенте не играл — весь прогресс принадлежит гостю сезона
    const { [OLD]: moved, ...rest } = state.regs;
    state.regs = { ...rest, [NEW]: moved };
    return;
  }
  // Чей прогресс — не понять: оставляем Шымкенту, а гостя сезона считаем знакомым, если до него дошли по ступеням
  const p = state.pass;
  const passed = !!(state.cosm?.s_skates || state.cosm?.sf_winter || (p && passThemeOf(p.n) === "winter" && p.step >= PASS.guestStep));
  if (passed && x.n > 0) regSet(NEW, { n: 1 });
}

// ---------- Условия появления ----------
function regCtx(dayNum, weather) {
  return { dayNum, weather: weather?.id, season: seasonKey(dayNum), rating: avgRating((state.ratings || []).slice(-7)), quality: shopStats().quality };
}
function regCondOk(r, ctx) {
  for (const [k, v] of Object.entries(r.cond || {})) {
    switch (k) {
      case "season": if (ctx.season !== v) return false; break;
      case "weather": if (ctx.weather !== v) return false; break;
      case "rating": if (ctx.rating < v) return false; break;
      case "quality": if (ctx.quality < v) return false; break;
      case "level": if (curLevel() < v) return false; break;
      case "decor": if (!state.decor?.[v]) return false; break;
      case "weekday": if (isWeekend(ctx.dayNum)) return false; break;
      case "weekend": if (!isWeekend(ctx.dayNum)) return false; break;
      case "event": if (!eventActive(v)) return false; break; // событийный гость — только пока идёт событие
      case "pass": if (passTheme() !== v || passStepNow() < PASS.guestStep) return false; break; // гость сезона (этап 13)
      case "loc": case "dist": if (curDistId() !== v) return false; break; // живёт в районе: приходит только на точку этого района
      case "points": if (pointCount() < v) return false; break;
      case "day": if (ctx.dayNum < v) return false; break; // приходит, когда кофейня в этом круге уже обжилась (этап 14)
      case "city": if (curCity().id !== v) return false; break; // гость своего города (этап 7)
      default: return false; // условие из будущих этапов (район, событие) — пока закрыто
    }
  }
  return true;
}
const regEligible = (r, ctx) => albumOpen() && isUnlocked("drink", r.fav) && regCondOk(r, ctx);
// Подсказка у закрытого силуэта
function regHintText(r) {
  const parts = [];
  if (r.condText) parts.push(r.condText);
  if (r.city) parts.push(`Живёт в городе ${cityById(r.city).name}.`);
  if (r.cond?.dist) parts.push(`Живёт в районе «${distById(r.cond.dist)?.name}» — заходит только в точку Aura02 там.`);
  if (!isUnlocked("drink", r.fav)) parts.push(`Придёт, когда в меню появится новый напиток (${lockText("drink", r.fav)}).`);
  return parts.join(" ") || "Заходит в обычный день.";
}

// ---------- Кто придёт сегодня ----------
// Вызывается из startDay. Не чаще одного гостя в день; чем дольше никого не было, тем выше шанс.
function rollRegularVisit(dayNum, weather) {
  if (!state.xpVer || !albumOpen() || dayNum < 3) return null;
  // Награда недельного трека: легендарный гость придёт в первый же день, даже если его условия не выполнены
  const gid = state.regGuaranteed;
  if (gid) {
    state.regGuaranteed = "";
    if (regById(gid) && regOf(gid).fr < GUESTS.friendMax) { state.regLast = dayNum; return { id: gid, hour: randInt(GUESTS.hours[0], GUESTS.hours[1]), st: "pending" }; }
  }
  const metAny = regMet().length > 0;
  const gap = dayNum - (state.regLast || 0) - 1;
  const ctx = regCtx(dayNum, weather);
  const ok = REGULARS.filter((r) => regOf(r.id).fr < GUESTS.friendMax && regEligible(r, ctx));
  const evOk = ok.filter((r) => r.ev); // праздничный гость ждёт своей встречи — зовём его чаще
  const chance = metAny ? clamp(GUESTS.chance + frFx("regChance") + lateNetFx("regChance") + GUESTS.pity * gap, evOk.length ? 0.9 : 0, 1) : 1; // самый первый гость — обязательно
  if (Math.random() >= chance || !ok.length) return null;
  if (evOk.length && Math.random() < 0.6) {
    const pick = evOk[randInt(0, evOk.length - 1)];
    state.regLast = dayNum;
    return { id: pick.id, hour: randInt(GUESTS.hours[0], GUESTS.hours[1]), st: "pending" };
  }
  const base = ok.filter((r) => !r.ev);
  if (!base.length) return null;
  const known = base.filter((r) => regOf(r.id).n > 0 && regOf(r.id).last < dayNum);
  const fresh = base.filter((r) => regOf(r.id).n === 0);
  let pick;
  if (known.length && (!fresh.length || Math.random() < GUESTS.returnChance)) pick = pickWeighted(known, (r) => 1 + regOf(r.id).fr * 2);
  else pick = pickWeighted(fresh.length ? fresh : base, (r) => GUESTS.rarity[r.rarity].weight);
  state.regLast = dayNum;
  return { id: pick.id, hour: randInt(GUESTS.hours[0], GUESTS.hours[1]), st: "pending" };
}

// Вызывается из render() на экране дня: выводит гостя на сцену, когда пришёл его час
function regularTick() {
  const d = state.day;
  const R = state.screen === "day" && d?.reg;
  if (!R) return;
  if (R.st === "here" && !scene.hasReg()) { R.st = "gone"; regRefreshHero(); } // перезагрузили страницу или гость ушёл
  if (R.st !== "pending" || d.peak || RegFx.open || state.dayShown < R.hour) return;
  R.st = "here";
  const r = regById(R.id);
  scene.addRegular(r.id, r.icon, GUESTS.linger);
  save();
  regRefreshHero();
}
const regRefreshHero = () => { const box = document.getElementById("heroBox"); if (box && state.day && !state.day.peak) box.innerHTML = heroBox(state.day); };
// scene.onRegular / scene.onRegLeave подключены в main.js
const regLeft = (id) => {
  const R = state.day?.reg;
  if (R && R.id === id && R.st === "here") { R.st = "gone"; regRefreshHero(); }
};

// Строка в итогах дня
function regDayLine(d) {
  const R = d.reg;
  if (!R || R.st === "pending") return "";
  const r = regById(R.id);
  if (!r) return "";
  if (R.st === "done" && R.res) return `<div class="kv"><span>⭐ ${regIco(r, "inl")} ${esc(firstName(r))} ${R.res.ok ? "— верно!" : "— напиток не угадан"}</span><b class="${R.res.ok ? "pos" : ""}">${R.res.ok ? `дружба ${R.res.fr}/${GUESTS.friendMax}` : "в другой раз"}</b></div>`;
  return `<div class="kv"><span class="muted">⭐ ${regIco(r, "inl")} ${esc(firstName(r))} ${gform(r, "заходил", "заходила")} в час работы</span><b class="muted">без штрафа</b></div>`;
}

// ---------- Дружба ----------
// Верный ответ: дружба +1, XP, на 3-й — подарок и бонус. Возвращает итог для показа.
function regCorrect(id) {
  const r = regById(id), x = regOf(id);
  const fr = Math.min(GUESTS.friendMax, x.fr + 1);
  regSet(id, { fr, m: 0, n: x.n + 1, last: state.dayNum });
  let xp = XP.regRight, cash = 0;
  if (x.n === 0) xp += XP.regMeet;
  const maxed = fr >= GUESTS.friendMax && x.fr < GUESTS.friendMax;
  if (x.hurt) regSet(id, { hurt: 0 }); // помирились: бонус вернулся, подарок второй раз не дают
  if (maxed && !x.hurt) {
    xp += XP.regFriend;
    cash = GUESTS.friendCash[r.rarity] || 0;
    state.cash += cash;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + cash };
  }
  addXp(xp, { float: true, nosave: true });
  questEvent("regRight", 1, { nosave: true });
  if (typeof contractNoteRegular === "function") contractNoteRegular();
  passAdd("guest");
  if (x.n === 0) questEvent("regMeet", 1, { nosave: true });
  if (maxed) questEvent("regFriend", 1, { nosave: true });
  return { id, ok: true, fr, maxed, xp, cash };
}
// Этап 39: в плохой день друг может обидеться — дружба −1, бонус пропадает до следующего верного заказа (REG_DRIFT в data.js)
function regDriftDay(day, s, dayNum = state.dayNum) {
  const D = typeof REG_DRIFT !== "undefined" ? REG_DRIFT : null;
  if (!D || dayNum < D.fromDay) return "";
  const friends = regFriends();
  if (!friends.length) return "";
  const t = day.totals || {};
  const lostShare = (t.lost || 0) / Math.max(1, t.guests || 0);
  const bad = (day.rating || 5) < D.minRating || (s?.quality ?? 100) < D.minQuality || lostShare > D.lostShare;
  const sMul = (D.season || {})[seasonId(dayNum)] || 1; // зимой и летом друзья обидчивее
  if (!bad || Math.random() >= Math.min(D.maxChance, (D.chance + friends.length * D.perFriend) * sMul)) return "";
  const r = friends[randInt(0, friends.length - 1)];
  regSet(r.id, { fr: GUESTS.friendMax - 1, hurt: 1 });
  const why = (day.rating || 5) < D.minRating ? "низкая оценка дня" : lostShare > D.lostShare ? "долгая очередь" : "кофе стал хуже";
  return `💔 ${firstName(r)} ${gform(r, "обиделся", "обиделась")} (${why}): бонус «${r.bonus.name}» пропал, пока снова не угадаешь ${gform(r, "его", "её")} заказ.`;
}
function regWrong(id) {
  const x = regOf(id);
  regSet(id, { m: x.m + 1, n: x.n + 1, last: state.dayNum });
  if (x.n === 0) { addXp(XP.regMeet, { float: true, nosave: true }); questEvent("regMeet", 1, { nosave: true }); }
  return { id, ok: false, fr: x.fr, maxed: false };
}

// ---------- Диалог ----------
function regOptions(r, x) {
  const pool = MENU_ITEMS.filter((it) => it.id !== r.fav && isUnlocked("drink", it.id)).sort(() => Math.random() - 0.5);
  const list = [MENU_ITEMS.find((it) => it.id === r.fav), ...pool.slice(0, x.m > 0 ? 1 : 2)];
  return list.sort(() => Math.random() - 0.5);
}

function regOpen(id) {
  const d = state.day, R = d?.reg;
  if (RegFx.open || LevelFx.open || !R || R.id !== id || R.st !== "here" || d.peak || Peak.run) return;
  Sound.unlock(); haptic("medium"); Sound.bell();
  const r = regById(id);
  RegFx.open = true; RegFx.id = id; RegFx.res = null;
  RegFx.first = !regMet().length; // этап 22: самый первый постоянный гость — крупным портретом на всю карточку
  RegFx.opts = regOptions(r, regOf(id));
  scene.cfg.regHold = true;
  const el = document.createElement("div");
  el.className = "lvl-overlay reg-overlay";
  el.innerHTML = `<div class="lvl-card reg-card rar-${r.rarity}" role="dialog" aria-label="Постоянный гость"></div>`;
  document.body.appendChild(el);
  RegFx.el = el;
  regDraw("ask");
  el.addEventListener("click", regClick);
}

function regDraw(stage) {
  const r = regById(RegFx.id), x = regOf(RegFx.id), card = RegFx.el?.querySelector(".reg-card");
  if (!card) return;
  const fav = MENU_ITEMS.find((it) => it.id === r.fav);
  const head = (cls = "") => `
    <div class="lvl-kicker">⭐ ${RegFx.first ? "Твой первый постоянный гость!" : `Постоянный гость · ${GUESTS.rarity[r.rarity].name}`}</div>
    <div class="reg-portrait ${(RegFx.first && stage === "ask") || (stage !== "ask" && RegFx.res?.maxed) ? "first" : ""} ${cls}">${regIco(r, "port")}</div>
    <h2>${esc(r.name)}</h2><p class="muted">${esc(r.title)}</p>`;
  if (stage === "ask") {
    card.innerHTML = `${head()}
      <div class="reg-hearts">${heartRow(x.fr)}<small>дружба ${x.fr}/${GUESTS.friendMax}</small></div>
      <p class="reg-say">${esc(r.story[Math.min(x.fr, r.story.length - 1)])}</p>
      <h3>Что ${esc(firstName(r))} обычно берёт?</h3>
      <p class="muted">${x.m > 0 ? "💡 Подсказка: " + esc(r.hint) + " Теперь вариантов два." : "💭 " + esc(r.clue)}</p>
      <div class="reg-opts">${RegFx.opts.map((it) => `<button class="reg-opt" data-drink="${it.id}"><span>${drinkIco(it, "")}</span><b>${esc(it.name)}</b></button>`).join("")}</div>
      <div class="lvl-btns"><button class="btn ghost small" data-close>Не сейчас</button></div>`;
  } else {
    const o = RegFx.res;
    card.innerHTML = `${head(o.ok ? "ok" : "sad")}
      <div class="reg-hearts big">${heartRow(o.fr)}<small>дружба ${o.fr}/${GUESTS.friendMax}</small></div>
      ${o.ok
        ? `<p><b class="pos">✅ Верно!</b> ${esc(firstName(r))} всегда берёт ${fav.icon} ${esc(fav.name)}.</p>
           <div class="lvl-reward">+${Math.round(o.xp)} XP${o.cash ? ` · 🎁 ${money(o.cash)}` : ""}</div>`
        : `<p><b>😅 Мимо.</b> ${esc(firstName(r))} не ${gform(r, "обиделся", "обиделась")}.</p>
           <p class="muted">💡 ${esc(r.hint)}<br>В следующий раз будет два варианта — и подсказка сразу.</p>`}
      ${o.maxed ? `<div class="reg-moment"><div class="lvl-kicker">📸 Момент на память</div>
        <div class="lvl-unlock perk"><span class="ico">${r.bonus.icon}</span><div><b>${esc(r.bonus.name)}</b><small>Бонус навсегда: ${esc(r.bonus.desc)}</small></div></div>
        <p class="muted">${esc(r.story[2] || "")}</p></div>` : ""}
      <div class="lvl-btns"><button class="btn primary" data-close>Дальше</button></div>`;
  }
}

function regClick(e) {
  Sound.unlock();
  const drink = e.target.closest("[data-drink]")?.dataset.drink;
  if (drink && !RegFx.res) return regAnswer(drink);
  if (e.target.closest("[data-close]")) regClose();
}

function regAnswer(drinkId) {
  const id = RegFx.id, r = regById(id), d = state.day;
  const out = drinkId === r.fav ? regCorrect(id) : regWrong(id);
  RegFx.res = out;
  if (d?.reg) { d.reg.st = "done"; d.reg.res = { ok: out.ok, fr: out.fr }; }
  scene.regFinish(id, out.ok);
  if (out.ok) { Sound.good(); notify("success"); haptic("heavy"); } else { Sound.bad(); notify("warning"); }
  save();
  regDraw("result");
}

function regClose() {
  RegFx.el?.remove();
  const done = !!RegFx.res;
  RegFx.open = false; RegFx.el = null; RegFx.res = null;
  scene.cfg.regHold = false;
  save();
  if (state.screen === "day" && !state.day.peak && done) render(); // обновить деньги и опыт на экране
  setTimeout(maybeShowLevelUp, 200);
}

// Праздник 3-й дружбы, когда гость стал другом не через диалог (час пик)
function regCelebrate(id) {
  if (RegFx.open) return;
  RegFx.first = false;
  const r = regById(id);
  RegFx.open = true; RegFx.id = id;
  RegFx.res = { ok: true, fr: GUESTS.friendMax, maxed: true, xp: XP.regRight + XP.regFriend, cash: GUESTS.friendCash[r.rarity] || 0 };
  const el = document.createElement("div");
  el.className = "lvl-overlay reg-overlay";
  el.innerHTML = `<div class="lvl-card reg-card rar-${r.rarity}" role="dialog"></div>`;
  document.body.appendChild(el);
  RegFx.el = el;
  regDraw("result");
  el.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) regClose(); });
  Sound.levelUp();
}

// ---------- Час пик ----------
// Знакомый гость (дружба 1–2), который любит один из показанных напитков и сегодня ещё не заходил
function regPeakPick(drinks) {
  const d = state.day;
  if (!d || !albumOpen()) return null;
  const ctx = regCtx(state.dayNum, d.weather);
  const ids = new Set(drinks.map((x) => x.id));
  const ok = REGULARS.filter((r) => { const x = regOf(r.id); return x.n > 0 && x.fr < GUESTS.friendMax && x.last !== state.dayNum && ids.has(r.fav) && regEligible(r, ctx); });
  return ok.length ? ok[randInt(0, ok.length - 1)] : null;
}
// Верный заказ в часе пик → дружба +1 (один раз за день)
function regPeakWin(id) {
  const out = regCorrect(id);
  if (state.day?.reg?.id === id) state.day.reg.st = "done";
  return out;
}

// ---------- Альбом ----------
function albumClaim(n) {
  const w = GUESTS.rewards.find((x) => x.n === n);
  if (!w || (state.albumClaimed || []).includes(n) || regFriends().length < n) return;
  Sound.levelUp(); notify("success");
  addXp(w.xp, { nosave: true });
  addBeans(w.beans || 0);
  keepScroll({
    cash: state.cash + Math.round(w.cash * (1 + frFx("goalPct") / 100)), albumClaimed: [...(state.albumClaimed || []), n],
    ledger: { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + Math.round(w.cash * (1 + frFx("goalPct") / 100)) },
    toast: `${w.icon} «${w.name}»: ${money(w.cash)}, ${w.desc}${w.beans ? `, +${beanText(w.beans)}` : ""}.`,
  });
}

function albumCard(r) {
  const x = regOf(r.id), met = x.n > 0, sel = state.albumSel === r.id;
  return `
    <button class="alb-card rar-${r.rarity} ${met ? "met" : "closed"} ${sel ? "sel" : ""} ${x.fr >= GUESTS.friendMax ? "friend" : ""}" data-action="album-pick" data-id="${r.id}">
      <span class="alb-ico">${regIco(r, "port")}</span>
      <b>${met ? esc(firstName(r)) : "???"}</b>
      ${met ? `<span class="alb-hearts">${heartRow(x.fr)}</span>` : `<small>${esc(r.condText || (isUnlocked("drink", r.fav) ? "Заходит в обычный день." : `Придёт, когда в меню будет нужный напиток (${lockText("drink", r.fav)}).`))}</small>`}
    </button>`;
}

function albumDetail(r) {
  const x = regOf(r.id), met = x.n > 0, fav = MENU_ITEMS.find((it) => it.id === r.fav);
  const friend = x.fr >= GUESTS.friendMax;
  const moment = friend && state.albumMoment === r.id;
  return `
    <div class="lvl-overlay reg-overlay" data-action="album-close">
    <div class="lvl-card reg-card alb-detail rar-${r.rarity}" data-action="album-keep">
      ${moment ? `
        <div class="lvl-kicker">📸 Момент на память</div>
        <div class="reg-portrait first">${regIco(r, "port")}</div>
        <h2>${esc(r.name)}</h2>
        <p class="reg-say">«${esc((r.story[2] || r.story[0] || "").replace(/[«»]/g, ""))}»</p>
        <div class="lvl-unlock perk"><span class="ico">${r.bonus.icon}</span><div><b>${esc(r.bonus.name)}</b><small>${esc(r.bonus.desc)}</small></div></div>
        <div class="lvl-btns"><button class="btn ghost small" data-action="album-moment" data-id="">← К карточке</button><button class="btn primary small" data-action="album-close">Закрыть</button></div>
      ` : `
      <div class="alb-head">
        <span class="alb-big ${met ? "" : "closed"}">${regIco(r, "port")}</span>
        <div><b>${met ? esc(r.name) : "Неизвестный гость"}</b><span class="muted">${met ? esc(r.title) : "Ещё не знакомы"}</span>
          <span class="rar-tag">${GUESTS.rarity[r.rarity].name}</span></div>
      </div>
      ${met ? `
        <div class="kv"><span>Дружба</span><b>${heartRow(x.fr)}</b></div>
        <div class="kv"><span>Любимый напиток</span><b>${x.fr >= 1 ? `${fav.icon} ${esc(fav.name)}` : "❓ угадай при встрече"}</b></div>
        ${r.story.map((line, i) => `<p class="${i <= x.fr ? "alb-line" : "muted"}">${i <= x.fr ? "«" + esc(line.replace(/[«»]/g, "")) + "»" : `🔒 Реплика откроется на ${i + 1}-й дружбе`}</p>`).join("")}
        <div class="lvl-unlock ${friend ? "perk" : "off"}"><span class="ico">${friend ? r.bonus.icon : "🔒"}</span><div><b>${esc(r.bonus.name)}</b><small>${friend ? "Работает: " : `На ${GUESTS.friendMax}-й дружбе: `}${esc(r.bonus.desc)}</small></div></div>
        ${r.condText ? `<p class="muted">📍 ${esc(r.condText)}</p>` : ""}`
      : `<p>📍 ${esc(regHintText(r))}</p>
         <p class="muted">Как только он зайдёт — над ним появится ⭐. Тапни по гостю на сцене.</p>`}
      <div class="lvl-btns">${friend ? `<button class="btn small primary" data-action="album-moment" data-id="${r.id}">📸 Момент на память</button>` : ""}<button class="btn ghost small" data-action="album-close">Закрыть</button></div>`}
    </div></div>`;
}

function albumScreen() {
  const main = regMain(), evs = REGULARS.filter((r) => r.ev);
  const total = main.length, friends = regFriends().length, met = regMet().length;
  const sel = REGULARS.find((r) => r.id === state.albumSel);
  const claimed = state.albumClaimed || [];
  const active = REGULARS.filter((r) => regOf(r.id).fr >= GUESTS.friendMax);
  return `
    <section class="screen">
      <p class="step">Альбом гостей</p>
      <h2>📖 Постоянные гости</h2>
      ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
      <div class="hud two">
        <div><small>Знакомы</small><b>${met} / ${total}</b></div>
        <div><small>Друзья · ❤️ ${GUESTS.friendMax}</small><b class="gold">${friends} / ${total}</b></div>
      </div>
      <div class="panel">
        <h3>🎁 Награды альбома</h3>
        ${GUESTS.rewards.map((w) => {
          const got = claimed.includes(w.n), can = !got && friends >= w.n;
          return `<div class="alb-reward ${got ? "got" : can ? "can" : ""}">
            <span class="ico">${w.icon}</span>
            <div><b>${esc(w.name)}</b><small>${w.n} ${plural(w.n, "друг", "друга", "друзей")} · ${money(w.cash)} · +${w.xp} XP${w.beans ? ` · +${w.beans} ${BEANS.icon}` : ""} · ${esc(w.desc)}</small></div>
            ${got ? `<span class="pos">✓</span>` : can ? `<button class="btn small primary" data-action="album-claim" data-n="${w.n}">Забрать</button>` : `<span class="muted">${Math.min(friends, w.n)}/${w.n}</span>`}
          </div>`; }).join("")}
      </div>
      <p class="muted">Приходят в обычные дни: над гостем на сцене появляется ⭐ — тапни и угадай, что он обычно берёт. Три верных ответа — дружба и бонус навсегда. Закрытые гости приходят при условии — смотри подсказки под силуэтами.</p>
      <div class="alb-grid" data-frame="${esc(state.frame || "")}">${main.map(albumCard).join("")}</div>
      ${evs.length ? `<div class="panel"><div class="kv"><h3>🎉 Праздничные гости</h3><span class="muted">${evs.filter((r) => regOf(r.id).fr >= GUESTS.friendMax).length} / ${evs.length}</span></div>
        <p class="muted">Заходят только во время своего события или коллекции наград — смотри «Задания» и «Путь наград». Не входят в счёт наград альбома, но их бонус остаётся навсегда.</p></div>
        <div class="alb-grid" data-frame="${esc(state.frame || "")}">${evs.map(albumCard).join("")}</div>` : ""}
      ${albumCitySections()}
      ${sel ? albumDetail(sel) : ""}
      <div class="panel">
        <h3>✨ Бонусы друзей</h3>
        ${active.length ? active.map((r) => `<div class="kv"><span>${r.bonus.icon} ${esc(r.name)}</span><b class="wrap pos">${esc(r.bonus.desc)}</b></div>`).join("") : `<p class="muted">Пока нет. Доведи любого гостя до 3-й дружбы — и бонус заработает сам.</p>`}
      </div>
    </section>
    ${bar(backBtn())}`;
}
