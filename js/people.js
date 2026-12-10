// ============================================================
//  Aura02 Coffee — этап 25: живые люди (бариста с характерами и историями, лента отзывов 2ГИС)
//  Грузится после real.js (index.html, tools/bot-lib.js). Конфиги — STAFF_FEMALE, BARISTA_*, REVIEWS_2GIS в data.js.
// ============================================================

function strHash(s) {
  let h = 2166136261;
  for (const c of String(s || "")) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- Бариста: черты, портреты, реплики, истории ----------
const staffGender = (m) => m?.gender || (STAFF_FEMALE.includes(m?.name) ? "f" : "m");
const bform = (m, male, fem) => (staffGender(m) === "f" ? fem : male);
const baristaTraitOf = (m) => BARISTA_TRAITS.find((t) => t.id === m?.trait) || BARISTA_TRAITS[0];

function enrichBarista(m, idx = 0) {
  const h = strHash((m.name || "b") + "|" + idx);
  const gender = staffGender(m);
  const trait = m.trait && BARISTA_TRAITS.some((t) => t.id === m.trait) ? m.trait : BARISTA_TRAITS[h % BARISTA_TRAITS.length].id;
  const basePort = gender === "f" ? 1 : 4;
  const validPort = m.port && (gender === "f" ? m.port >= 1 && m.port <= 3 : m.port >= 4 && m.port <= 6);
  const port = validPort ? m.port : (basePort + (h % 3));
  return {
    ...m,
    gender,
    trait,
    port,
    days: m.days ?? 1,
    story: m.story ?? 0,
    storyBonus: m.storyBonus || {},
  };
}

function migrateStage25() {
  if (!Array.isArray(state.reviews)) state.reviews = [];
  if (state.baristaTalk == null) state.baristaTalk = -1;
  if (state.people25Ver === 1) return;
  state.people25Ver = 1;
  if (!PLAYING.includes(state.screen)) return;
  state.team = (state.team || []).map((m, i) => enrichBarista({ ...m, days: m.days ?? Math.max(1, Math.min(state.dayNum || 1, 14)) }, i));
}

function baristaFx(key) {
  let s = 0;
  for (const m of state.team || []) {
    const t = baristaTraitOf(m);
    s += t.fx?.[key] || 0;
    s += m.storyBonus?.[key] || 0;
    if (key === "quality" && m.champ) s += (typeof BARISTA_CUP !== "undefined" ? BARISTA_CUP.first.qPerm : 4);
  }
  if (key === "quality" && state.ownerChamp) s += (typeof BARISTA_CUP !== "undefined" ? BARISTA_CUP.first.qPerm : 4);
  return s;
}

function baristaQuote(m, d = state.dayNum) {
  const band = m.mood >= 72 ? "high" : m.mood >= 42 ? "mid" : "low";
  const arr = BARISTA_QUOTES[band];
  return arr[strHash(`${m.name}|${d}|${band}`) % arr.length];
}

function baristaStoryDue(m) {
  const st = BARISTA_STORIES[m.story || 0];
  return st && (m.days || 1) >= st.day ? st : null;
}

function baristaTickDay() {
  const lines = [];
  state.team = (state.team || []).map((m, i) => {
    const bm = enrichBarista(m, i);
    const next = { ...bm, days: (bm.days || 1) + 1 };
    if (next.days === 7 || next.days === 21 || next.days === 45) {
      lines.push(`💬 ${next.name} ждёт разговора в разделе «Команда».`);
    }
    return next;
  });
  return lines;
}

function applyBaristaStory(idx, choiceIdx) {
  const team = state.team || [];
  const m = team[idx];
  if (!m) return false;
  const st = baristaStoryDue(m);
  const c = st?.choices[choiceIdx];
  if (!c || (c.cost || 0) > state.cash) return false;
  if (c.cost) {
    state.cash -= c.cost;
    state.ledger = { ...state.ledger, team: (state.ledger.team || 0) + c.cost };
  }
  const bonus = { ...(m.storyBonus || {}) };
  for (const [k, v] of Object.entries(c.fx || {})) bonus[k] = (bonus[k] || 0) + v;
  const next = {
    ...m,
    mood: clamp((m.mood || 70) + (c.mood || 0), 0, 100),
    story: (m.story || 0) + 1,
    storyBonus: bonus,
  };
  state.team = team.map((x, k) => (k === idx ? next : x));
  const note = c.note.replace(/\{name\}/g, m.name).replace(/\{a\}/g, bform(m, "", "а"));
  state.baristaTalk = -1;
  state.toast = `💬 ${m.name}: ${note}`;
  addXp(15, { nosave: true });
  return true;
}

function baristaCardsHtml(team) {
  const ico = (m) => (typeof baristaIco === "function" ? baristaIco(m, "port") : staffGender(m) === "f" ? "👩‍🍳" : "👨‍🍳");
  return team.map((m, i) => {
    const bm = enrichBarista(m, i);
    const tr = baristaTraitOf(bm);
    const trName = staffGender(bm) === "f" && tr.nameF ? tr.nameF : tr.name;
    const due = baristaStoryDue(bm);
    const q = baristaQuote(bm);
    return `
      <div class="up barista-card">
        <div class="bar-head">
          <span class="bar-port g-${staffGender(bm)}">${ico(bm)}</span>
          <div class="bar-info">
            <div class="kv"><span><b>${esc(bm.name)}</b> <small class="muted">${bm.days || 1} дн.</small></span><b class="${bm.mood < 35 ? "neg" : ""}">${moodFace(bm.mood)} ${bm.mood}/100</b></div>
            <div class="bar-trait">${tr.icon} <b>${trName}</b> · <span class="muted">${tr.desc}</span>${bm.pay ? ` · <span class="gold">+${bm.pay}% оклад</span>` : ""}</div>
          </div>
        </div>
        <span class="meter ${bm.mood < 35 ? "low" : ""}"><i style="width:${bm.mood}%"></i></span>
        <p class="bar-quote">«${esc(q)}»</p>
        <div class="row wrap">
          <button class="btn small ghost" data-action="staff-bonus" data-idx="${i}" ${bm.mood >= 100 ? 'disabled data-why="Настроение уже максимум"' : state.cash < TEAM.bonusCost ? `disabled data-why="Не хватает ${money(TEAM.bonusCost - state.cash)}"` : ""}>🎁 Премия ${money(TEAM.bonusCost)} · +${TEAM.bonusMood}</button>
          ${due ? `<button class="btn small primary" data-action="barista-talk" data-idx="${i}">💬 Поговорить</button>` : ""}
        </div>
      </div>`;
  }).join("");
}

function baristaTalkModal() {
  const idx = state.baristaTalk;
  if (idx == null || idx < 0) return "";
  const m = (state.team || [])[idx];
  const st = m && baristaStoryDue(m);
  if (!st) return "";
  const text = st.text.replace(/\{name\}/g, m.name).replace(/\{a\}/g, bform(m, "", "а"));
  const ico = typeof baristaIco === "function" ? baristaIco(m, "port") : staffGender(m) === "f" ? "👩‍🍳" : "👨‍🍳";
  return `
    <div class="lvl-overlay reg-overlay" data-action="barista-talk-close">
      <div class="lvl-card reg-card" data-action="album-keep" role="dialog" aria-label="Разговор с бариста">
        <div class="lvl-kicker">💬 Разговор в смене · ${m.days} дн.</div>
        <div class="bar-port big g-${staffGender(m)}">${ico}</div>
        <h2>${esc(m.name)}</h2>
        <p class="muted">${esc(st.title)}</p>
        <p class="reg-say">${esc(text)}</p>
        <div class="list" style="width:100%;text-align:left">
          ${st.choices.map((c, ci) => `
            <button class="opt choice" data-action="barista-story-pick" data-idx="${idx}" data-ci="${ci}" ${(c.cost || 0) > state.cash ? "disabled" : ""}>
              <span class="opt-body"><b>${esc(c.label)}</b></span>
            </button>`).join("")}
        </div>
        <div class="lvl-btns"><button class="btn ghost small" data-action="barista-talk-close">Позже</button></div>
      </div>
    </div>`;
}

// ---------- Отзывы 2ГИС ----------
const reviewsList = () => state.reviews || [];
const reviewsUnread = () => reviewsList().filter((r) => !r.reply).length;
const reviewsUnreadBad = () => reviewsList().filter((r) => !r.reply && r.stars <= 3).length;

function reviewsAvg() {
  const list = reviewsList();
  if (!list.length) return 0;
  return list.reduce((s, r) => s + r.stars, 0) / list.length;
}

function reviewsTrafficPct() {
  const list = reviewsList();
  if (!list.length) return 0;
  const badOpen = Math.min(4, reviewsUnreadBad());
  const avg = reviewsAvg();
  const goodBonus = list.length >= 3 && avg >= 4.5 ? 3 : list.length >= 3 && avg >= 4.2 ? 1 : 0;
  return goodBonus - badOpen;
}

function addReviewEntry(tag, dayNum) {
  const tplList = REVIEWS_2GIS.templates[tag] || REVIEWS_2GIS.templates.great;
  const t = tplList[randInt(0, tplList.length - 1)];
  const name = REVIEWS_2GIS.names[randInt(0, REVIEWS_2GIS.names.length - 1)];
  const entry = {
    id: `r_${dayNum}_${randInt(100, 999)}`,
    day: dayNum,
    name,
    stars: t.stars,
    tag,
    text: t.text,
    reply: null,
  };
  state.reviews = [entry, ...reviewsList()].slice(0, 25);
  return entry;
}

function maybeAddReview(day, s) {
  if (!day || day.dayNum < 2) return null;
  let tag = "";
  if (day.peaks?.some((p) => !p.training && p.q < 0.35)) tag = "peak_fail";
  else if (day.use?.out?.beans || day.use?.out?.milk || day.use?.out?.pastry) tag = "stock";
  else if (day.totals.lost > day.totals.guests * 0.16) tag = "queue";
  else if (s.priceGap > 0.14 && !day.facts?.full) tag = "price";
  else if (day.quality < 48) tag = "quality";
  else if (day.rating >= 4.55) tag = "great";
  if (!tag) return null;
  const urgent = tag === "peak_fail" || tag === "stock";
  if (!urgent && !roll(42)) return null;
  return addReviewEntry(tag, day.dayNum);
}

function replyReview(id, choiceIdx) {
  const list = reviewsList();
  const r = list.find((x) => x.id === id);
  if (!r || r.reply) return false;
  const isGood = r.stars >= 4;
  const opt = isGood ? REVIEWS_2GIS.greatReply : REVIEWS_2GIS.replies[choiceIdx];
  if (!opt || (opt.cost || 0) > state.cash) return false;
  let res = opt;
  if (opt.roll) {
    const ok = roll(rollChance(opt.roll));
    res = ok ? opt.ok : opt.fail;
    notify(ok ? "success" : "error");
  } else haptic("medium");
  if (opt.cost) {
    state.cash -= opt.cost;
    state.ledger = { ...state.ledger, events: (state.ledger.events || 0) + opt.cost };
  }
  const effects = [...state.effects];
  if (res.traffic) {
    effects.push({ kind: "traffic", value: res.traffic, daysLeft: 4, source: "review_" + r.id, icon: "⭐", title: "Ответ в 2ГИС" });
  }
  state.effects = effects;
  state.pop = Math.max(15, state.pop + (res.pop || 0));
  state.reviews = list.map((x) => (x.id === id ? { ...x, reply: { label: opt.label, note: res.note } } : x));
  addXp(5, { nosave: true });
  state.toast = `💬 Ответ опубликован: ${res.note}`;
  return true;
}

function reviewsAlertCard() {
  const bad = reviewsUnreadBad();
  if (!bad) return "";
  return `
    <div class="panel why">
      <h3>⭐ В 2ГИС ${bad} ${plural(bad, "плохой отзыв", "плохих отзыва", "плохих отзывов")} без ответа</h3>
      <p class="muted">Неотвеченные жалобы отпугивают новых гостей (−${Math.min(4, bad)}% потока). Ответь — часть гостей вернётся.</p>
      <button class="btn small primary" data-action="open-reviews">⭐ Открыть 2ГИС</button>
    </div>`;
}

const peopleScreens = {
  reviews() {
    const list = reviewsList();
    const avg = reviewsAvg();
    const fx = reviewsTrafficPct();
    return `
      <section class="screen">
        <p class="step">Репутация</p>
        <h2>⭐ Отзывы 2ГИС</h2>
        <div class="hud two">
          <div><small>Средний балл</small><b class="gold">${list.length ? `★ ${dec(avg)}` : "—"}</b></div>
          <div><small>Влияние на поток</small><b class="${fx > 0 ? "pos" : fx < 0 ? "neg" : ""}">${fx > 0 ? `+${fx}%` : fx < 0 ? `${fx}%` : "0%"}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <p class="muted">Живая лента гостей: отвечай на жалобы, чтобы вернуть людей, и благодари за пятёрки.</p>
        ${list.length ? list.map((r) => `
          <div class="panel rev-card ${r.stars <= 3 && !r.reply ? "bad" : ""}">
            <div class="kv"><span><b>${esc(r.name)}</b> <small class="muted">· день ${r.day}</small></span><b class="${r.stars >= 4 ? "gold" : "neg"}">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</b></div>
            <p class="rev-txt">«${esc(r.text)}»</p>
            ${r.reply ? `<div class="rev-ans"><small class="pos">✓ Ваш ответ: ${esc(r.reply.label)}</small><small class="muted block">${esc(r.reply.note)}</small></div>` : `
              <div class="list">
                ${(r.stars >= 4 ? [REVIEWS_2GIS.greatReply] : REVIEWS_2GIS.replies).map((op, i) => `
                  <button class="btn small ${i === 0 ? "primary" : "ghost"}" data-action="review-reply" data-id="${r.id}" data-idx="${i}" ${(op.cost || 0) > state.cash ? "disabled" : ""}>${esc(op.label)}${op.roll ? ` · шанс ${rollChance(op.roll)}%` : ""}</button>
                `).join("")}
              </div>`}
          </div>`).join("") : `<div class="panel"><p class="muted">Пока отзывов нет. Они появятся с 2-го дня работы по итогам смены.</p></div>`}
      </section>
      ${bar(backBtn())}`;
  },
};

const peopleActions = {
  "barista-talk": (el) => { Sound.click(); keepScroll({ baristaTalk: +el.dataset.idx }); },
  "barista-talk-close": () => { Sound.click(); keepScroll({ baristaTalk: -1 }); },
  "barista-story-pick": (el) => { if (applyBaristaStory(+el.dataset.idx, +el.dataset.ci)) { Sound.good(); notify("success"); keepScroll({}); } },
  "open-reviews": () => { window.scrollTo(0, 0); go({ screen: "reviews", toast: "" }); },
  "review-reply": (el) => { if (replyReview(el.dataset.id, +el.dataset.idx)) { Sound.good(); keepScroll({}); } },
};
