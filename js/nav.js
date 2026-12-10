// ============================================================
//  Aura02 Coffee — навигация (этап 19а): нижняя панель из 5 вкладок, экран «Ещё», переключатель «Финансы · Отчёты · Развитие»
//  Грузится после social.js, до main.js. Экраны и действия подключает main.js.
// ============================================================

// Какой вкладке принадлежит экран. Экранов нет в списке (день, итоги, события, спасение…) — панели вкладок на них нет.
const TABS = [
  { id: "coffee", icon: "☕", name: "Кофейня", screen: "hub" },
  { id: "menu", icon: "📋", name: "Меню", screen: "price" },
  { id: "money", icon: "💰", name: "Деньги", screen: "finance" },
  { id: "net", icon: "🗺️", name: "Сеть", screen: "network" },
  { id: "more", icon: "🧰", name: "Ещё", screen: "more" },
];
const TAB_OF = {
  hub: "coffee", levels: "coffee", ladder: "coffee",
  price: "menu", supply: "menu",
  finance: "money", reports: "money", upgrades: "money", mreport: "money",
  network: "net", branch: "net", franchise: "net", frsell: "net", frperks: "net", frrecords: "net", frcities: "net", invest: "net",
  more: "more", mydrink: "more", settings: "more", team: "more", reviews: "more", style: "more", album: "more", quests: "more", beans: "more", pass: "more", ach: "more", friends: "more", dev: "more",
};
const tabOfScreen = (sc = state.screen) => TAB_OF[sc] || "";

function tabBar() {
  const cur = tabOfScreen();
  if (!cur) return "";
  const gap = cashGap() > 0;
  const lowStock = typeof stockCritical === "function" && stockCritical();
  const netIssues = typeof netIssueCount === "function" && netIssueCount() > 0;
  const netLock = typeof netAvailable === "function" && !netAvailable();
  return `<nav class="tabs" aria-label="Разделы">${TABS.map((t) => `
    <button class="tab ${t.id === cur ? "active" : ""}" data-action="tab" data-tab="${t.id}" aria-current="${t.id === cur ? "page" : "false"}">
      <span class="ti">${t.id === "net" && netLock ? aimg("ui_tab_lock", "🔒") : aimg("ui_tab_" + t.id, t.icon)}</span>${t.name}${t.id === "money" && gap ? '<i class="tdot" aria-label="Не хватает на платежи"></i>' : t.id === "menu" && lowStock ? '<i class="tdot" aria-label="Нужна закупка на склад"></i>' : t.id === "net" && netIssues ? '<i class="tdot" aria-label="Дело на филиале"></i>' : ""}
    </button>`).join("")}</nav>`;
}

// Два раздела вкладки «Меню» одной строкой
function menuNav(active) {
  return `<div class="seg" role="tablist" aria-label="Меню и склад">${[["price", "📋 Напитки", "open-menu-price"], ["supply", "📦 Закупки и склад", "open-supply"]]
    .map(([id, name, act]) => `<button class="${id === active ? "on" : ""}" role="tab" aria-selected="${id === active}" data-action="${act}">${name}</button>`).join("")}</div>`;
}

// Три раздела вкладки «Деньги» одной строкой
function moneyNav(active) {
  return `<div class="seg" role="tablist" aria-label="Деньги">${[["finance", "💰 Финансы", "open-finance"], ["reports", "📊 Отчёты", "open-reports"], ["upgrades", "📈 Развитие", "open-upgrades"]]
    .map(([id, name, act]) => `<button class="${id === active ? "on" : ""}" role="tab" aria-selected="${id === active}" data-action="${act}">${name}</button>`).join("")}</div>`;
}

const navScreens = {
  more() {
    const wearBad = typeof wearItems === "function" && wearItems().some(([id]) => state.wear[id] >= COSTS.wear.risk);
    return `
      <section class="screen">
        <h2>Ещё</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        ${xpBar()}
        ${questMini()}
        ${passMini()}
        <div class="more-list">
          <button class="menu-btn wide" data-action="open-supply"><span>📦</span><div><b>Склад и оборудование</b><small>${wearBad ? "⚠️ техника изношена — пора на ТО" : state.stock?.last?.out?.beans ? "⚠️ вчера кончилось зерно" : state.stock?.last?.out?.milk ? "⚠️ вчера кончилось молоко" : typeof stockCritical === "function" && stockCritical() ? "⚠️ пора закупить зерно или молоко" : "зерно, молоко, выпечка, сэндвичи, ТО"}</small></div></button>
          <button class="menu-btn wide" data-action="open-team"><span>👥</span><div><b>Команда</b><small>владелец, характер и истории бариста${(state.team || []).some((m) => m.mood < 35) ? " · ⚠️ кто-то грустит" : ""}</small></div></button>
          <button class="menu-btn wide" data-action="open-reviews"><span>⭐</span><div><b>Отзывы 2ГИС</b><small>${typeof reviewsList === "function" && reviewsList().length ? `★ ${dec(reviewsAvg())}${reviewsUnread() ? ` · ${reviewsUnread()} без ответа` : " · всё отвечено ✓"}` : "лента отзывов и ответы гостям"}</small></div></button>
          <button class="menu-btn wide" data-action="open-style"><span>🎨</span><div><b>Стиль кофейни</b><small>стены, декор, бонус к гостям</small></div></button>
          ${franchiseButton()}
          ${contentButtons()}
          ${socButton()}
          <button class="menu-btn wide ${albumOpen() ? "" : "locked"}" data-action="open-album"><span>${albumOpen() ? "📖" : "🔒"}</span><div><b>Альбом гостей</b><small>${albumOpen() ? `друзей ${regFriends().length} / ${regMain().length} · знакомых ${regMet().length}` : lockText("feature", "album")}</small></div></button>
          <button class="menu-btn wide" data-action="open-settings"><span>⚙️</span><div><b>Настройки</b><small>звук, подсказки, перенос прогресса</small></div></button>
        </div>
      </section>
      ${bar(backBtn())}`;
  },
};

const navActions = {
  tab: (el) => {
    const t = TABS.find((x) => x.id === el.dataset.tab);
    if (!t) return;
    haptic();
    if (tabOfScreen() === t.id && state.screen === t.screen) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (t.id === "net" && !netAvailable()) { Sound.bad(); window.scrollTo(0, 0); return go({ screen: "hub", toast: `🏙️ Сеть кофеен ${lockText("feature", "pt2")}.` }); }
    window.scrollTo(0, 0);
    go({ screen: t.screen, toast: "" });
  },
  "open-more": () => { window.scrollTo(0, 0); go({ screen: "more", toast: "" }); },
  "open-month": (el) => { Sound.click(); window.scrollTo(0, 0); go({ screen: "mreport", mrSel: +el.dataset.month, toast: "" }); },
};
