// ============================================================
//  Aura02 Coffee — Telegram: друзья, напоминания, приглашения (сервер server/) и картинка «Мой день» (без сервера).
//  Правило: нет адреса сервера, нет initData или сервер молчит — игра работает как раньше, серверные кнопки скрыты / «скоро».
// ============================================================

// Адрес сервера и initData. Подмена через ?test&server=…&init=… — только для проверки на localhost.
const socDev = () => {
  if (!TEST_MODE || !["localhost", "127.0.0.1"].includes(location.hostname)) return {};
  const q = new URLSearchParams(location.search), server = q.get("server") || "";
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(server) ? { server, init: q.get("init") || "" } : {};
};
// ?test — отдельное тестовое сохранение: в настоящий рейтинг его рекорды не отправляем
const socUrl = () => socDev().server || (TEST_MODE ? "" : SOCIAL.server);
const socInit = () => socDev().init || tg?.initData || "";
const socConfigured = () => !!(socUrl() && socInit());

// То, что знаем от сервера в этом запуске (в сохранение не пишется)
const Soc = { online: false, data: null, top: null, mini: null, busy: false, timer: 0, last: 0 };
const socState = () => state.soc || (state.soc = freshState().soc);

function migrateSoc() {
  const d = freshState().soc, o = state.soc || {};
  state.soc = { ...d, ...o, got: [...(o.got || [])] };
}

async function socApi(path, body = {}) {
  if (!socConfigured()) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    // content-type text/plain — «простой» запрос без предварительного OPTIONS
    const res = await fetch(socUrl().replace(/\/$/, "") + path, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ ...body, initData: socInit() }), signal: ctl.signal });
    const data = await res.json();
    return res.ok && data.ok ? data : null;
  } catch (_) { return null; } finally { clearTimeout(t); }
}

function socScore() {
  const rec = state.fr?.rec || {};
  return { prestige: cityScore(), stars: state.fr?.total || 0, day: rec.dayRev?.v || 0, combo: Math.max(rec.combo?.v || 0, state.bestCombo || 0) };
}

async function socSync() {
  if (!socConfigured()) return;
  Soc.last = Date.now();
  const s = socState();
  const data = await socApi("/sync", {
    level: state.xpVer ? curLevel() : 1,
    branches: (state.branches || []).length,
    tz: -new Date().getTimezoneOffset(),
    // share: null — игрок ещё не решал: не участвуем и ничего не стираем
    ...(s.share === true ? { share: true, score: socScore() } : s.share === false ? { share: false } : {}),
  });
  const changed = !!data !== Soc.online;
  Soc.online = !!data;
  if (data) Soc.data = data;
  const fresh = data?.rewards?.length;
  if (data && state.screen === "friends" && !Soc.top && s.share === true) socLoadTop(); // игру перезагрузили на экране друзей
  else if (data && s.share === true && state.screen !== "friends") socLoadMini();
  // перерисовываем только спокойные экраны: во время дня таймер трогать нельзя
  if ((changed || fresh) && ["hub", "settings", "friends", "frrecords"].includes(state.screen)) render();
}
// Место в общем рейтинге для карточки на главной
async function socLoadMini() {
  const data = await socApi("/top", { by: SOCIAL.tabs[0].id, scope: "all" });
  if (!data || socState().share !== true) return;
  Soc.mini = data;
  if (state.screen === "hub") render();
}
// Отложенный и не частый вызов: новый уровень, конец дня
function socPoke() {
  if (!socConfigured()) return;
  clearTimeout(Soc.timer);
  Soc.timer = setTimeout(socSync, Math.max(1500, 20000 - (Date.now() - Soc.last)));
}

// Начисление наград за приглашение (зовётся из render на главном экране)
function socClaim() {
  const list = Soc.data?.rewards;
  if (!list?.length || state.screen !== "hub") return;
  const s = socState(), r = SOCIAL.reward, ids = [], notes = [];
  for (const x of list) {
    const key = `${x.role}:${x.id}`;
    ids.push(x.id);
    if (s.got.includes(key)) continue;
    s.got = [...s.got, key].slice(-60);
    state.cash += r.cash;
    state.ledger = { ...state.ledger, eventIncome: (state.ledger.eventIncome || 0) + r.cash };
    state.beans = (state.beans || 0) + r.beans;
    state.beansTotal = (state.beansTotal || 0) + r.beans;
    notes.push(x.role === "inviter" ? `🤝 ${esc(x.name || "Друг")} дошёл до ${SOCIAL.refLevel}-го уровня` : `🤝 Подарок за приглашение${x.name ? ` от ${esc(x.name)}` : ""}`);
  }
  Soc.data = { ...Soc.data, rewards: [] };
  if (notes.length) { state.toast = `${notes.join("<br>")}: +${money(r.cash * notes.length)} и ${r.beans * notes.length} ✨`; notify("success"); Sound.good(); }
  save();
  socApi("/ack", { ids });
}

// scope: "all" — все игроки, "chat" — друзья из чата
async function socLoadTop(by = Soc.top?.by || SOCIAL.tabs[0].id, scope = Soc.top?.scope || "all") {
  const req = Soc.top = { by, scope, loading: true };
  if (state.screen === "friends") render();
  await socSync(); // сначала свежие рекорды
  const data = await socApi("/top", { by, scope });
  if (Soc.top !== req) return; // уже переключили вкладку
  Soc.top = data ? { by, scope, ...data } : { by, scope, failed: true };
  if (data && scope === "all" && by === SOCIAL.tabs[0].id) Soc.mini = data;
  if (state.screen === "friends") render();
}

// ---------- Напоминания ----------
async function socSetRemind(on) {
  const send = async (granted) => {
    const data = await socApi("/remind", { on, granted });
    if (data && Soc.data) Soc.data = { ...Soc.data, remind: data.remind };
    keepScroll({ toast: data ? (data.remind.on ? "🔔 Буду напоминать — не чаще раза в день." : "🔕 Напоминания выключены.") : "❌ Сервер не ответил, попробуй позже." });
  };
  // Включаем, а боту ещё нельзя писать — спрашиваем разрешение у Telegram
  if (on && !Soc.data?.remind.canWrite && tg?.requestWriteAccess && tg.isVersionAtLeast?.("6.9")) {
    return tg.requestWriteAccess((ok) => (ok ? send(true) : keepScroll({ toast: "Без разрешения писать бот напомнить не сможет." })));
  }
  if (on && !Soc.data?.remind.canWrite) return keepScroll({ toast: "Напиши боту /start — тогда он сможет напоминать." });
  return send(false);
}

function socSettingsRow() {
  if (!socUrl()) return "";
  if (!Soc.online) return `<div class="kv"><span>🔔 Напоминания от бота</span><b class="muted">скоро</b></div>`;
  const on = Soc.data.remind.on;
  return `<div class="kv"><span>🔔 Напоминания от бота <small class="muted">не чаще раза в день</small></span><button class="switch ${on ? "on" : ""}" data-action="toggle-remind" aria-label="Напоминания"><i></i></button></div>
    ${socState().share === true ? `<div class="kv"><span>👥 Мои рекорды видны игрокам</span><button class="switch on" data-action="soc-share" data-v="0" aria-label="Участие в рейтинге"><i></i></button></div>` : ""}`;
}

// ---------- Позвать друга ----------
const socInviteLink = () => Soc.data?.link || (SOCIAL.appLink && Soc.myId() ? `${SOCIAL.appLink}?startapp=ref_${Soc.myId()}` : "");
Soc.myId = () => { try { return JSON.parse(new URLSearchParams(socInit()).get("user")).id; } catch (_) { return 0; } };
function socInvite() {
  const link = socInviteLink();
  if (!link) return;
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(SOCIAL.inviteText)}`;
  haptic();
  try { if (tg?.platform && tg.platform !== "unknown" && tg.openTelegramLink) return tg.openTelegramLink(url); } catch (_) {}
  window.open(url, "_blank");
}

// ---------- Экран «Друзья» ----------
const socButton = () => (Soc.online ? `
  <button class="menu-btn wide" data-action="open-friends"><span>🏆</span><div><b>Рейтинг игроков</b><small>топ лидеров, друзья и приглашения</small></div></button>` : "");

// Карточка рейтинга на главном экране: место, лидер и сколько осталось до следующего места
function socHubStrip() {
  if (!Soc.online) return "";
  const joined = socState().share === true, t = joined ? Soc.mini : null, unit = SOCIAL.tabs[0].unit;
  const rank = t?.me?.rank || 0, lead = t?.list?.[0], above = rank > 1 ? t.list[rank - 2] : null;
  const right = !joined ? "Участвовать →" : rank ? `${["🥇", "🥈", "🥉"][rank - 1] || ""} ${rank} место из ${fmt(t.total)} →` : "Открыть →";
  const sub = !joined ? "Соревнуйся с живыми игроками: престиж, лучший день и комбо"
    : rank === 1 ? (t.total > 1 ? "Ты на вершине! Удержи первое место" : "Ты пока один — позови друзей")
    : above ? `До ${rank - 1} места: +${unit(Math.max(1, above.v - t.me.v + 1))} престижа · лидер ${esc(lead.name)}`
    : lead ? `Лидер: ${esc(lead.name)} · ${unit(lead.v)} престижа` : "Престиж, звёзды, лучший день и комбо живых игроков";
  return `
    <button class="pay-strip top-strip" data-action="open-friends">
      <span class="pay-top"><span>🏆 Рейтинг игроков</span><b>${right}</b></span>
      <small>${sub}</small>
    </button>`;
}

function socTopPanel() {
  const t = Soc.top, tab = SOCIAL.tabs.find((x) => x.id === t?.by) || SOCIAL.tabs[0], all = t?.scope !== "chat";
  if (socState().share !== true) return `
    <div class="panel">
      <h3>🏆 Топ лидеров</h3>
      <p class="muted">Здесь соревнуются живые игроки. Все участники увидят твоё имя в Telegram, уровень и рекорды: престиж, звёзды франшизы, лучший день и комбо. Больше ничего. Выйти можно в любой момент в настройках.</p>
      <button class="btn small primary" data-action="soc-share" data-v="1">Участвовать</button>
    </div>`;
  const body = !t || t.loading ? `<p class="muted">Загружаю…</p>`
    : t.failed ? `<p class="muted">Сервер не ответил. Попробуй позже.</p>`
    : !all && !t.chat ? `<p class="muted">Пока не знаю, из какого ты чата. Отправь ссылку-приглашение в чат с друзьями и открой игру по ней.</p>`
    : `${t.list.map((r, i) => `<div class="kv ${r.me ? "me" : ""}"><span>${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${esc(r.name)} <small class="muted">ур. ${r.level}</small></span><b class="gold">${tab.unit(r.v)}</b></div>`).join("")}
       ${t.me?.rank > t.list.length ? `<div class="kv me"><span>${t.me.rank}. Ты</span><b class="gold">${tab.unit(t.me.v)}</b></div>` : ""}
       ${!t.me?.rank ? `<p class="muted">Твоего рекорда здесь пока нет — сыграй ещё день.</p>` : ""}
       <p class="muted">${t.total < 2 ? "Соперников пока нет — позови друзей." : `Всего в таблице: ${fmt(t.total)}. Твой лучший результат сохраняется, даже если начать заново.`}</p>`;
  return `
    <div class="panel">
      <h3>🏆 Топ лидеров</h3>
      <div class="seg" role="tablist" aria-label="Кого показать">${[["all", "🌍 Все игроки"], ["chat", "👥 Мой чат"]].map(([id, name]) => `<button class="${(id === "all") === all ? "on" : ""}" role="tab" aria-selected="${(id === "all") === all}" data-action="friends-scope" data-id="${id}">${name}</button>`).join("")}</div>
      <div class="row soc-tabs">${SOCIAL.tabs.map((x) => `<button class="btn small ${x.id === tab.id ? "primary" : "ghost"}" data-action="friends-tab" data-id="${x.id}">${x.name}</button>`).join("")}</div>
      ${body}
    </div>`;
}

const socScreens = {
  friends() {
    const r = SOCIAL.reward, inv = Soc.data?.invited || { total: 0, done: 0 };
    return `
      <section class="screen">
        <p class="step">Telegram</p>
        <h2>🏆 Рейтинг игроков</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${!Soc.online ? `<div class="panel"><p class="muted">Рейтинг игроков — скоро.</p></div>` : `
        ${socTopPanel()}
        ${socInviteLink() ? `<div class="panel">
          <h3>🤝 Позвать друга</h3>
          <p class="muted">Когда новый игрок по твоей ссылке дойдёт до ${SOCIAL.refLevel}-го уровня, вы оба получите ${money(r.cash)} и ${r.beans} ✨.</p>
          <button class="btn small primary" data-action="invite-friend">📨 Отправить приглашение</button>
          ${inv.total ? `<div class="kv"><span class="muted">Перешли по ссылке · дошли до ${SOCIAL.refLevel}-го</span><b>${inv.total} · ${inv.done}</b></div>` : ""}
        </div>` : ""}`}
      </section>
      ${bar(backBtn())}`;
  },
};

const socActions = {
  "open-friends": () => { window.scrollTo(0, 0); go({ screen: "friends", toast: "" }); socLoadTop(); },
  "friends-tab": (el) => { haptic(); socLoadTop(el.dataset.id); },
  "friends-scope": (el) => { haptic(); socLoadTop(undefined, el.dataset.id); },
  "soc-share": (el) => {
    haptic();
    socState().share = el.dataset.v === "1";
    Soc.mini = null;
    keepScroll({ toast: socState().share ? "" : "Тебя больше нет в рейтинге." });
    if (state.screen === "friends") socLoadTop(); else socSync();
  },
  "toggle-remind": () => { haptic(); socSetRemind(!Soc.data?.remind.on); },
  "invite-friend": () => socInvite(),
  "day-card": () => dayCardOpen(),
};

// ============================================================
//  Картинка «Мой день»: canvas → PNG, без сервера
// ============================================================
function dayCardData() {
  const d = state.day, t = d.totals;
  const reg = d.reg ? REGULARS.find((r) => r.id === d.reg.id) : null;
  return {
    title: `${state.name} · Aura02 ${curCity().title}`,
    sub: `День ${d.dayNum} · уровень ${curLevel()}`,
    revenue: money(t.revenue + (d.net || []).reduce((s, x) => s + x.revenue, 0)),
    cups: fmt(t.served), rating: `★ ${numRu(d.rating)}`,
    combo: Math.max(0, ...(d.peaks || []).map((x) => x.best)),
    best: state.bestCombo || 0,
    guest: reg ? { img: Assets.get("regular_" + reg.id), name: reg.name } : { name: `${fmt(t.guests)} ${plural(t.guests, "гость", "гостя", "гостей")} за день` },
  };
}
// Этап 22: стиль C — кремовый фон, бариста с заставки, крупная выручка, только непустые клетки
function drawDayCard(x, art) {
  const W = 1080, H = 1350, c = document.createElement("canvas"), INK = "#3a2619", MUTED = "#7a5a45";
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#f6ece2"; g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  const text = (s, y, size, color = INK, font = "Manrope", px = W / 2, max = W - 120) => {
    g.fillStyle = color; g.font = `700 ${size}px ${font}, sans-serif`; g.fillText(s, px, y, max);
  };
  const round = (px, y, w, h, r) => {
    g.beginPath(); g.moveTo(px + r, y);
    g.arcTo(px + w, y, px + w, y + h, r); g.arcTo(px + w, y + h, px, y + h, r); g.arcTo(px, y + h, px, y, r); g.arcTo(px, y, px + w, y, r);
    g.closePath();
  };
  const plate = (px, y, w, h, r, fill = "#fffaf3") => { round(px, y, w, h, r); g.fillStyle = fill; g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); };
  text("Мой день", 108, 64, INK, "Unbounded");
  text(x.title, 172, 38);
  text(x.sub, 222, 32, MUTED);
  plate(60, 254, 960, 520, 40);
  if (art) {
    const sw = art.naturalWidth, sh = sw * 520 / 960, sy = art.naturalHeight * 0.34;
    g.save(); round(60, 254, 960, 520, 40); g.clip(); g.drawImage(art, 0, sy, sw, sh, 60, 254, 960, 520); g.restore();
    round(60, 254, 960, 520, 40); g.stroke();
  }
  text("Выручка за день", 850, 36, MUTED);
  text(x.revenue, 950, 96, INK, "Unbounded");
  const cells = [["Чашек", x.cups], ["Оценка гостей", x.rating]];
  if (x.combo) cells.push(["Комбо дня", `×${x.combo}`]);
  if (x.best) cells.push(["Рекорд комбо", `×${x.best}`]);
  const gap = 20, w = (960 - gap * (cells.length - 1)) / cells.length;
  cells.forEach(([label, value], i) => {
    const px = 60 + i * (w + gap);
    plate(px, 995, w, 150, 28);
    text(label, 1047, 28, MUTED, "Manrope", px + w / 2, w - 24);
    text(value, 1115, 52, INK, "Unbounded", px + w / 2, w - 24);
  });
  if (x.guest.img) {
    g.save(); g.beginPath(); g.arc(150, 1220, 54, 0, 7); g.clip(); g.fillStyle = "#fffaf3"; g.fill(); g.drawImage(x.guest.img, 96, 1166, 108, 108); g.restore();
    g.beginPath(); g.arc(150, 1220, 54, 0, 7); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
    g.textAlign = "left";
    text("Гость дня", 1205, 28, MUTED, "Manrope", 230, 790);
    text(x.guest.name, 1255, 40, INK, "Manrope", 230, 790);
    g.textAlign = "center";
  } else text(x.guest.name, 1230, 40);
  text("Aura02 Coffee — открой свою кофейню", 1318, 28, "#8a4f22");
  return c;
}
// картинка бариста для карточки; не загрузилась — карточка соберётся без неё
function dayCardArt(done) {
  const e = Assets.load("splash_c");
  const t0 = Date.now();
  const wait = () => { if (e.st === "ok") done(e.img); else if (e.st === "fail" || Date.now() - t0 > 4000) done(null); else setTimeout(wait, 60); };
  wait();
}
function dayCardClose() { document.querySelector(".day-card")?.remove(); }
function dayCardOpen() {
  if (!state.day) return;
  haptic();
  const data = dayCardData(), name = `aura02-day-${state.day.dayNum}.png`;
  dayCardArt((art) => {
  const canvas = drawDayCard(data, art);
  canvas.toBlob((blob) => {
    if (!blob) return;
    dayCardClose();
    const url = canvas.toDataURL("image/png");
    const file = typeof File === "function" ? new File([blob], name, { type: "image/png" }) : null;
    const canShare = !!(file && navigator.canShare?.({ files: [file] }));
    const el = document.createElement("div");
    el.className = "lvl-overlay day-card";
    el.innerHTML = `<div class="lvl-card" role="dialog" aria-label="Мой день">
      <img src="${url}" alt="Картинка «Мой день»" />
      <p class="muted">Если кнопка не сработала — подержи палец на картинке и сохрани её.</p>
      ${canShare ? `<button class="btn small primary" data-card="share">📤 Отправить</button>` : ""}
      <a class="btn small ${canShare ? "ghost" : "primary"}" href="${url}" download="${name}">⬇️ Скачать</a>
      <button class="btn small ghost" data-card="close">Закрыть</button>
    </div>`;
    el.addEventListener("click", (e) => {
      const a = e.target.closest("[data-card]")?.dataset.card;
      if (a === "close" || e.target === el) dayCardClose();
      if (a === "share") navigator.share({ files: [file] }).catch(() => {});
    });
    document.body.appendChild(el);
  }, "image/png");
  });
}
