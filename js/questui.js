// ============================================================
//  Aura02 Coffee — интерфейс заданий, недельного трека, события и магазина зёрен (этап 5)
//  Грузится после ui.js, до main.js. Логика — в quests.js, баланс и тексты — в data.js.
// ============================================================

const questsOpen = () => isUnlocked("feature", "quests");
const WEEK_TOTAL = WEEKLY.steps[WEEKLY.steps.length - 1].n;

// Сколько наград ждёт, пока их не забрали
function questPending() {
  const q = state.quests;
  if (!q) return 0;
  let n = [...(q.list || []), ...(q.ev?.list || [])].filter((x) => x.done && !x.claimed).length;
  n += WEEKLY.steps.filter((s, i) => (q.wn || 0) >= s.n && !(q.wc || []).includes(i)).length;
  return n;
}

// ---------- Компактный блок на главном ----------
function questMini() {
  if (!questsOpen() || !state.quests) return "";
  const q = state.quests, ev = activeEvent(), pend = questPending();
  const chip = (it, def) => `
    <div class="qc ${it.done ? "done" : ""} ${it.claimed ? "got" : ""}">
      <span class="qc-ico">${it.claimed ? "✅" : it.done ? "🎁" : def.icon}</span>
      <span class="meter"><i style="width:${questPct(it)}%"></i></span>
      <small>${it.claimed ? "готово" : it.done ? "забрать" : questProg(it, def).split(" / ").join("/")}</small>
    </div>`;
  const evDone = q.ev ? q.ev.list.filter((x) => x.done).length : 0;
  return `
    <div class="panel qmini" data-action="open-quests" role="button" aria-label="Задания">
      ${ev && q.ev ? `<div class="ev-banner"><span>${ev.icon}</span><div><b>${esc(ev.name)}</b><small>ещё ${daysWord(Math.max(1, eventDaysLeft(ev) + 1))} · задания ${evDone}/${q.ev.list.length}</small></div></div>` : ""}
      <div class="kv"><h3>📋 Задания дня</h3><span class="beans-chip">${beansOf()} ${beanIco()}</span></div>
      <div class="q-row">${q.list.map((it) => chip(it, questDef(it.id))).join("")}</div>
      <div class="kv"><span class="muted">Неделя: ${q.wn || 0} / ${WEEK_TOTAL}</span>${pend ? `<b class="gold">🎁 ждёт наград: ${pend}</b>` : `<span class="muted">подробнее ›</span>`}</div>
    </div>`;
}

// ---------- Карточка задания ----------
function questCard(it, i, isEv) {
  const def = isEv ? evQuestDef(it.id) : questDef(it.id);
  if (!def) return "";
  const r = questReward(def), q = state.quests;
  const cost = q.rr > 0 ? BEANS.reroll : 0;
  let act = "";
  if (it.claimed) act = `<span class="pos q-ok">✅</span>`;
  else if (it.done) act = `<button class="btn small primary" data-action="quest-claim" data-i="${i}" data-ev="${isEv ? 1 : 0}">Забрать</button>`;
  else if (!isEv) act = `<button class="btn small ghost q-re" data-action="quest-reroll" data-i="${i}" ${cost > beansOf() ? "disabled" : ""} aria-label="Заменить задание">🔄${cost ? ` ${cost}${beanIco()}` : "<small>бесплатно</small>"}</button>`;
  return `
    <div class="qcard ${it.done ? "done" : ""} ${it.claimed ? "got" : ""} ${isEv ? "ev" : ""}">
      <span class="q-ico">${def.icon}</span>
      <div class="q-body">
        <b>${esc(questText(it, def))}</b>
        <span class="meter"><i style="width:${questPct(it)}%"></i></span>
        <small class="muted">${questProg(it, def)} · +${r.beans} ${beanIco()}${r.xp ? ` · +${r.xp} XP` : ""}</small>
      </div>
      <div class="q-act">${act}</div>
    </div>`;
}

function eventCard() {
  const ev = activeEvent(), q = state.quests;
  if (!ev || !q?.ev) return "";
  const all = q.ev.list.every((x) => x.claimed);
  return `
    <div class="panel event-card">
      <div class="kv"><h3>${ev.icon} ${esc(ev.name)}</h3><span class="muted">до ${eventEndText(ev)}</span></div>
      <p class="muted">${esc(ev.text)}</p>
      <div class="chips">
        <span class="chip">${drinkIco(MENU_ITEMS.find((x) => x.id === ev.drink))} в меню: ${esc(MENU_ITEMS.find((x) => x.id === ev.drink).name)}</span>
        <span class="chip">${regIco(regById(ev.guest), "inl")} в альбоме: ${esc(firstName(regById(ev.guest)))}</span>
        ${ev.fx?.trafficPct ? `<span class="chip">+${ev.fx.trafficPct}% гостей</span>` : ""}
      </div>
      <h3>Задания события</h3>
      ${q.ev.list.map((it, i) => questCard(it, i, true)).join("")}
      <p class="muted">${all ? "🎉 Все задания события выполнены!" : `Закроешь все три — ещё +${eventById(ev.id).bonusBeans} ${beanIco()}. Выполненные задания события идут и в недельный трек.`}</p>
    </div>`;
}

// ---------- Недельный трек ----------
function weekTrack() {
  const q = state.quests, wn = q.wn || 0, prev = weekFinalPreview();
  return `
    <div class="panel">
      <div class="kv"><h3>🗓️ Недельный трек</h3><span class="muted">до сброса ${daysWord(daysToNewWeek())}</span></div>
      <div class="kv"><span class="muted">Выполнено заданий за неделю</span><b>${wn} / ${WEEK_TOTAL}</b></div>
      <span class="meter"><i style="width:${clamp(wn / WEEK_TOTAL * 100, 0, 100)}%"></i></span>
      <div class="wk">
        ${WEEKLY.steps.map((s, i) => {
          const reached = wn >= s.n, claimed = (q.wc || []).includes(i);
          const click = reached && !claimed ? `data-action="week-claim" data-i="${i}" role="button"` : "";
          return `<div class="wk-step ${reached ? "reached" : ""} ${claimed ? "claimed" : ""} ${s.final ? "final" : ""}" ${click}>
            <small>${s.n}</small>
            <span class="wk-ico">${claimed ? "✅" : s.final ? prev.icon : reached ? "🎁" : s.cashDays ? "💰" : s.xp ? "⭐" : "✨"}</span>
            <b>${s.beans}${beanIco()}</b>
          </div>`;
        }).join("")}
      </div>
      <div class="wk-final"><span>${prev.icon}</span><div><b>Главная награда недели: ${esc(prev.title)}</b><small class="muted">${esc(prev.text)} · за ${WEEK_TOTAL} ${plural(WEEK_TOTAL, "задание", "задания", "заданий")}</small></div></div>
      <p class="muted">Каждое задание — шаг к награде. Ступени дают зёрна ✨, опыт и деньги (💰 — дни средней прибыли). Тапни по светящемуся подарку, чтобы забрать.</p>
    </div>`;
}

// ---------- Экраны ----------
const questScreens = {
  quests() {
    questSync();
    const q = state.quests;
    if (!q) return `<section class="screen"><h2>📋 Задания</h2><p class="muted">${lockText("feature", "quests")}.</p></section>${bar(backBtn())}`;
    const pend = questPending();
    return `
      <section class="screen">
        <p class="step">Задания</p>
        <h2>📋 Сегодня</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="hud two">
          <div><small>Зёрна</small><b class="gold">${beansOf()} ${beanIco()}</b></div>
          <div><small>Новые задания через</small><b>${leftText(hoursToNewDay())}</b></div>
        </div>
        ${eventCard()}
        ${passMini()}
        <div class="panel">
          <div class="kv"><h3>Три задания дня</h3>${pend ? `<b class="gold">🎁 ${pend}</b>` : ""}</div>
          ${q.list.map((it, i) => questCard(it, i, false)).join("")}
          <p class="muted">Одно задание в день можно заменить бесплатно, дальше — за ${BEANS.reroll} ${beanIco()}. Невыполненные задания пропадают в полночь, а выполненные — забираются сами.</p>
        </div>
        ${weekTrack()}
        <button class="menu-btn wide" data-action="open-beans"><span>${beanIco()}</span><div><b>Магазин зёрен</b><small>${beansOf()} ${beanIco()} · темы стен, декор, рамки альбома, ускорения</small></div></button>
      </section>
      ${bar(backBtn())}`;
  },

  beans() {
    const th = themeOf().id, boost = BEANS.chestBoost, q = state.quests;
    const used = (q?.boost || 0) >= boost.perDay, amount = branchList().length ? boostAmount() : 0;
    const itemRow = (kind, it, extra = "") => {
      const own = ownsCosm(it.id);
      const on = kind === "theme" ? th === it.id : kind === "frame" ? state.frame === it.id : false;
      const btn = !own
        ? `<button class="btn small ${it.beans > beansOf() ? "ghost" : "primary"}" data-action="bean-buy" data-kind="${kind}" data-id="${it.id}" ${it.beans > beansOf() ? "disabled" : ""}>${it.beans} ${beanIco()}</button>`
        : kind === "decor" ? `<span class="pos">✅ в кофейне</span>`
        : on ? `<button class="btn small ghost" data-action="bean-apply" data-kind="${kind}" data-id="${it.id}" ${kind === "theme" ? "disabled" : ""}>${kind === "frame" ? "Снять" : "Сейчас"}</button>`
        : `<button class="btn small primary" data-action="bean-apply" data-kind="${kind}" data-id="${it.id}">Применить</button>`;
      return `<div class="up ${own ? "done" : ""}"><div class="up-head"><span class="opt-ico">${it.icon}</span><div class="opt-body"><b>${esc(it.name)}</b><span class="muted">${esc(it.desc || "")}${extra}</span></div></div>${btn}</div>`;
    };
    return `
      <section class="screen">
        <p class="step">Магазин</p>
        <h2>${beanIco()} Зёрна кофейни</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="hud two">
          <div><small>Твои зёрна</small><b class="gold">${beansOf()} ${beanIco()}</b></div>
          <div><small>Заработано всего</small><b>${state.beansTotal || 0}</b></div>
        </div>
        <p class="muted">Зёрна дают за задания, недельный трек, события и награды альбома. Тратятся на красоту и мелкие ускорения — на деньги и победу почти не влияют.</p>

        <div class="group">
          <h3>🖌️ Стены</h3>
          <div class="themes">
            ${BEAN_THEMES.map((t) => {
              const own = ownsCosm(t.id), on = th === t.id, can = beansOf() >= t.beans;
              return `<button class="theme ${on ? "active" : ""}" data-action="${own ? (on ? "bean-keep" : "bean-apply") : "bean-buy"}" data-kind="theme" data-id="${t.id}" ${!own && !can ? "disabled" : ""}>
                <span class="swatch" style="background:linear-gradient(180deg, ${t.wall[0]} 0 60%, ${t.floor} 60% 100%)"></span>
                <b>${t.icon} ${esc(t.name)}</b><small>${on ? "сейчас" : own ? "применить" : `${t.beans} ${beanIco()}`}</small>
              </button>`;
            }).join("")}
          </div>
          <p class="muted">Только внешний вид: гостей и деньги стены за зёрна не меняют.</p>
        </div>

        <div class="group">
          <h3>🪴 Декор</h3>
          ${BEAN_DECOR.map((d) => itemRow("decor", d)).join("")}
          ${WEEK_DECOR.map((d) => `<div class="up ${ownsCosm(d.id) ? "done" : "locked"}"><div class="up-head"><span class="opt-ico">${ownsCosm(d.id) ? d.icon : "🔒"}</span><div class="opt-body"><b>${esc(d.name)}</b><span class="muted">${esc(d.desc)}</span></div></div>${ownsCosm(d.id) ? `<span class="pos">✅ в кофейне</span>` : `<span class="muted">за недельный трек</span>`}</div>`).join("")}
        </div>

        <div class="group">
          <h3>🖼️ Рамки альбома</h3>
          ${BEAN_FRAMES.map((f) => itemRow("frame", f)).join("")}
        </div>

        <div class="group">
          <h3>⚡ Ускорения</h3>
          <div class="up">
            <div class="up-head"><span class="opt-ico">💰</span><div class="opt-body"><b>Досрочная выручка</b>
              <span class="muted">${branchList().length ? `Сразу получить прибыль филиалов за ещё ${boost.hours} ч — сверх лимита сундучка (+${money(amount)}). Раз в день.` : "Нужен хотя бы один филиал."}</span></div></div>
            <button class="btn small ${boost.cost > beansOf() || used || !amount ? "ghost" : "primary"}" data-action="bean-boost" ${boost.cost > beansOf() || used || !amount ? "disabled" : ""}>${used ? "Уже сегодня" : `${boost.cost} ${beanIco()}`}</button>
          </div>
          <div class="up"><div class="up-head"><span class="opt-ico">🔄</span><div class="opt-body"><b>Замена задания</b><span class="muted">Первая в день бесплатна, дальше ${BEANS.reroll} ${beanIco()}. Кнопка — на экране заданий.</span></div></div></div>
        </div>
      </section>
      ${bar(`<button class="btn ghost" data-action="open-quests">← К заданиям</button>`)}`;
  },
};

// ---------- Действия ----------
const questActions = {
  "open-quests": () => {
    if (!questsOpen()) { Sound.bad(); return keepScroll({ toast: `📋 Задания и зёрна ${lockText("feature", "quests")}.` }); }
    window.scrollTo(0, 0); go({ screen: "quests", toast: "" });
  },
  "quest-claim": (el) => {
    const r = questClaim(+el.dataset.i, el.dataset.ev === "1");
    if (!r) return;
    Sound.good(); notify("success");
    save();
    keepScroll({ toast: `✅ ${r.def.icon} +${beanText(r.beans)}${r.xp ? ` · +${r.xp} XP` : ""}${r.bonus ? `<br/>🎉 Все задания события выполнены: +${beanText(r.bonus)}` : ""}` });
  },
  "quest-reroll": (el) => {
    if (!questReroll(+el.dataset.i)) { Sound.bad(); return; }
    Sound.click(); haptic("medium");
    save();
    keepScroll({ toast: "🔄 Задание заменено." });
  },
  "week-claim": (el) => {
    const r = weekClaim(+el.dataset.i);
    if (!r) return;
    r.final ? Sound.levelUp() : Sound.good(); notify("success");
    save();
    keepScroll({ toast: `🎁 Ступень ${r.s.n}: +${beanText(r.s.beans)}${r.s.xp ? ` · +${r.s.xp} XP` : ""}${r.cash ? ` · +${money(r.cash)}` : ""}${r.final ? `<br/>🏆 ${r.final}` : ""}` });
  },
  "open-beans": () => { Sound.click(); window.scrollTo(0, 0); go({ screen: "beans", toast: "" }); },
  "bean-keep": () => {},
  "bean-buy": (el) => {
    const kind = el.dataset.kind, it = beanItems(kind).find((x) => x.id === el.dataset.id);
    if (!it || !beanBuy(kind, it.id)) { Sound.bad(); return; }
    Sound.good(); notify("success");
    save();
    keepScroll({ toast: `${it.icon} «${it.name}» — теперь твоё!` });
  },
  "bean-apply": (el) => {
    const kind = el.dataset.kind, id = el.dataset.id;
    if (!ownsCosm(id)) return;
    Sound.click();
    if (kind === "theme") keepScroll({ theme: id, toast: `🖌️ Стены: «${BEAN_THEMES.find((x) => x.id === id).name}».` });
    else keepScroll({ frame: state.frame === id ? "" : id, toast: state.frame === id ? "Рамка снята." : `🖼️ Рамка «${BEAN_FRAMES.find((x) => x.id === id).name}» в альбоме.` });
  },
  "bean-boost": () => {
    const why = boostChest();
    if (why) { Sound.bad(); return keepScroll({ toast: `❌ ${why}` }); }
    Sound.good(); notify("success");
    save();
    keepScroll({});
  },
};
