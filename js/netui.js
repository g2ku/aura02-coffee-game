// ============================================================
//  Aura02 Coffee — сеть кофеен: карта города, карточки точек, вкладки на главном, сундучок офлайн-выручки (этап 4)
//  Грузится после ui.js, до main.js. Логика и расчёты — в network.js, баланс и тексты — в data.js.
// ============================================================

// ---------- Вкладки точек на главном экране ----------
function pointTabs() {
  if (!branchList().length) return "";
  const at = curPoint().id;
  return `
    <div class="pt-tabs" role="tablist">
      ${points().map((p) => `<button class="pt-tab ${p.id === at ? "active" : ""}" role="tab" data-action="set-at" data-id="${p.id}"><span>${p.dist ? distIco(p.dist) : p.icon}</span><b>${esc(p.short)}</b></button>`).join("")}
      <button class="pt-tab map" data-action="open-network" aria-label="Карта города"><span>🗺️</span><b>Карта</b></button>
    </div>`;
}

// ---------- Панель сети на главном ----------
function networkPanel() {
  const br = branchList();
  if (!netAvailable()) {
    const lv = BRANCH.levels[0];
    return `<div class="panel network teaser"><div class="kv"><h3>🏙️ Сеть кофеен</h3><span class="muted">${curLevel() >= lv - 3 ? `ещё ${Math.max(0, lv - curLevel())} ур.` : "🔒"}</span></div><p class="muted">Откроется на ${lv} уровне: карта города, районы, управляющие и офлайн-выручка. Копи на вторую точку.</p></div>`;
  }
  const nextIdx = br.length;
  const nextBlock = nextIdx >= BRANCH.max ? "" : curLevel() < BRANCH.levels[nextIdx] ? `Следующая точка — с ${BRANCH.levels[nextIdx]} уровня` : `Можно открыть точку · от ${money(Math.min(...DISTRICTS.filter((d) => !openBlock(d.id)).map((d) => openCost(d.id))))}`;
  return `
    <div class="panel network">
      <div class="kv"><h3>🏙️ Сеть Aura02</h3><span class="muted">${pointCount()} из ${BRANCH.max + 1} точек</span></div>
      ${netIssueCount() ? `<p class="note bad">📞 Дел на филиалах: ${netIssueCount()} — открой точку и прими решение</p>` : ""}
      ${points().map((p) => {
        const b = p.b;
        const last = p.main ? state.history[state.history.length - 1] : null;
        return `<div class="kv net-row" data-action="${p.main ? "set-at" : "br-open"}" data-id="${p.id}"><span>${p.icon} ${esc(p.name)}${p.main ? " · главная" : ""}${b?.issue ? ' <span class="br-badge">📞 дело</span>' : ""}<br/><small class="muted">${b ? `${b.rating ? "★ " + dec(b.rating) + " · " : ""}${specOf(b) ? specOf(b).icon + " " + specOf(b).name : ""}` : last ? `★ ${numRu(last.rating)}` : ""}</small></span>
          <b class="${b ? ((branchNetDay(b) || 0) >= 0 ? "pos" : "neg") : "muted"}">${b ? (b.lastProfit != null ? signMoney(branchNetDay(b)) + "/д" : "открытие") : "ты здесь"}</b></div>`;
      }).join("")}
      ${nextBlock ? `<p class="muted">${nextBlock}</p>` : `<p class="muted">Все районы заняты 🎉</p>`}
      ${branchList().length && branchGoalsLeft() ? `<p class="muted">🎯 Целей филиалов впереди: ${branchGoalsLeft()}</p>` : ""}
      ${lateStrip()}
      <div class="row wrap"><button class="btn small primary" data-action="open-network">🗺️ Карта города</button>${lateOpen() ? `<button class="btn small gold" data-action="open-invest">💼 Вложения</button>` : ""}</div>
    </div>`;
}

// Сеть целиком в итогах дня
function netDayPanel(d) {
  if (!d.net?.length) return "";
  const tot = d.net.reduce((s, r) => s + r.profit, 0);
  return `
    <div class="panel">
      <div class="kv"><h3>🏙️ Остальные точки сети</h3></div>
      ${d.net.map((r) => `<div class="kv"><span>${r.icon} ${esc(r.name)}<br/><small class="muted">☕ ${r.guests - r.lost}${r.lost ? ` · ушли ${r.lost}` : ""} · ★ ${numRu(r.rating)}</small></span><b class="${r.profit >= 0 ? "pos" : "neg"}">${signMoney(r.profit)}</b></div>`).join("")}
      <div class="kv total"><span>Сеть сегодня${d.at && d.at !== "main" ? "" : " (без главной)"}</span><b class="${tot >= 0 ? "pos" : "neg"}">${signMoney(tot)}</b></div>
      <p class="muted">Выручка до аренды и зарплат — они платятся раз в ${CONFIG.monthDays} дней.</p>
    </div>`;
}

// ---------- Карта города (SVG) ----------
const MAP_ROADS = [["center", "tech"], ["center", "uni"], ["center", "bc"], ["center", "station"], ["center", "sleep"], ["center", "mall"], ["center", "embank"], ["uni", "sleep"], ["bc", "station"], ["station", "mall"], ["tech", "bc"], ["tech", "uni"], ["sleep", "embank"], ["mall", "embank"]];
const MAP_LABEL_UP = new Set(["bc"]); // подпись над кружком, если снизу тесно (Вокзал — ТРЦ, Офисы — Вокзал)
// Этап 19б: карта — иллюстрация (слот map_city, квадрат 340×340); районы — нажимаемые «пятна» на домиках: подпись-плашка, значок состояния кодом, у своей кофейни — флажок.
// Координаты mx, my лежат в DISTRICTS (data.js). Нет картинки — те же пятна на нарисованной схеме.
function cityMap() {
  const open = new Set(branchList().map((b) => b.locId)), mainD = mainDistId();
  const P = (id) => distById(id);
  const roads = MAP_ROADS.map(([a, b]) => `<line class="map-road" x1="${P(a).mx}" y1="${P(a).my}" x2="${P(b).mx}" y2="${P(b).my}"/>`).join("");
  const nodes = DISTRICTS.map((d) => {
    const isMain = d.id === mainD, isOpen = open.has(d.id);
    const lock = !isMain && !isOpen && openBlock(d.id) && !openBlock(d.id).startsWith("Все");
    const cls = ["mp", isMain ? "main" : "", isOpen ? "open" : "", state.netSel === d.id ? "sel" : "", lock ? "lock" : ""].join(" ");
    // этап 22: колец нет — только плашка под домиком (в ней «+», замок или галочка), у своих точек — флажок и золотая плашка
    const up = MAP_LABEL_UP.has(d.id), own = isMain || isOpen;
    const mark = own ? "" : lock ? "lock" : "add";
    const tw = Math.round(d.short.length * 6.9 + 16), lw = tw + (mark ? 15 : 0);
    const ic = mark === "add" ? `<path class="mp-bm" d="M-3.5 0 H3.5 M0 -3.5 V3.5"/>`
      : mark === "lock" ? `<rect class="mp-bf" x="-3.5" y="-1" width="7" height="5.5" rx="1.2"/><path class="mp-bm" d="M-2 -1 v-1.6 a2 2 0 0 1 4 0 v1.6"/>` : "";
    const flag = own ? `<g class="mp-flag" transform="translate(7 -17)"><text data-a="map_flag" data-asz="${isMain ? 42 : 34}" class="mp-flagtxt" text-anchor="middle" y="6">🚩</text></g>` : "";
    const star = isMain && flagStage() ? `<text class="mp-b" x="-18" y="-14" text-anchor="middle">★</text>` : "";
    const hood = (isMain ? state.late?.hood?.main : branchList().find((b) => b.locId === d.id)?.hood) ? `<text class="mp-b tree" x="-18" y="${isMain && flagStage() ? 6 : -14}" text-anchor="middle">♣</text>` : "";
    const alert = !isMain && branchList().find((b) => b.locId === d.id)?.issue ? `<text class="mp-b alert" x="18" y="-14" text-anchor="middle">!</text>` : "";
    return `<g class="${cls}" data-action="map-pick" data-id="${d.id}" transform="translate(${d.mx} ${d.my})" role="button" aria-label="${esc(d.name)}${lock ? " — закрыт" : own ? " — твоя точка" : " — можно открыть"}">
      <circle class="mp-hit" r="30"/>
      ${flag}${star}${hood}${alert}
      <g transform="translate(0 ${up ? -45 : 20})"><rect class="mp-lb" x="${-lw / 2}" y="0" width="${lw}" height="20" rx="10"/><text class="mp-l" x="${mark ? -7 : 0}" y="14" text-anchor="middle">${esc(d.short)}</text>${mark ? `<g transform="translate(${lw / 2 - 11} 10)">${ic}</g>` : ""}</g>
    </g>`;
  }).join("");
  return `
    <svg viewBox="0 0 340 340" class="city-map" role="img" aria-label="Карта города">
      <image class="map-bgimg" data-a="map_city" x="0" y="0" width="340" height="340" preserveAspectRatio="xMidYMid slice"/>
      <path class="map-river" d="M0 300 C70 280 112 322 182 308 S290 288 340 306 L340 340 L0 340 Z"/>
      <ellipse class="map-park" cx="110" cy="160" rx="30" ry="18"/><ellipse class="map-park" cx="232" cy="115" rx="22" ry="14"/><ellipse class="map-park" cx="38" cy="140" rx="20" ry="12"/>
      ${roads}${nodes}
    </svg>`;
}

const specChip = (sp, dist, on, action, id, extra = "") => {
  const fit = dist?.fit?.[sp.id];
  return `<button class="spec ${on ? "active" : ""}" data-action="${action}" data-id="${sp.id}" ${extra}><span>${sp.icon}</span><div><b>${sp.name}</b><small>${sp.desc}</small>${fit ? `<i class="fit">👍 хорошо заходит здесь: +${fit}% гостей</i>` : ""}</div></button>`;
};
const mgrCardHtml = (m, spec, on, action, idx) => {
  const tr = traitOf(m);
  return `<button class="mgr ${on ? "active" : ""}" data-action="${action}" data-i="${idx}">
    <span class="mgr-ic">${m.ic}</span>
    <div><b>${esc(m.n)}</b><small class="gold">${mgrStars(m.sk)}</small><small>${tr.icon} ${MGR_FEMALE.includes(m.n) && tr.nameF || tr.name}: ${tr.desc}</small></div>
    <em>${money(mgrPay(m, spec))}<small>/мес</small></em></button>`;
};

// Карточка выбранного района на карте
function districtCard(id) {
  const d = distById(id);
  if (!d) return "";
  const L = distLoc(id);
  const b = branchList().find((x) => x.locId === id);
  const isMain = id === mainDistId();
  const blk = openBlock(id);
  const rv = d.rival;
  const q = shopStats().quality;
  const tol = L.fx.tolerance;
  const head = `
    <div class="dhead"><h3>${d.icon} ${esc(d.name)}</h3><span class="muted">${esc(d.aud)}</span></div>
    <p class="muted">${esc(d.desc)}</p>
    <div class="dstats">
      <div><small>Потолок</small><b>~${Math.round(L.fx.maxDaily * (d.premium?.traffic || 1) * LOC_CAP.dayMul)}</b><span class="muted">гостей в день максимум</span></div>
      <div><small>Аренда</small><b>${moneyTile(L.monthly)}</b><span class="muted">в месяц</span></div>
      <div><small>Чек</small><b>${tol >= 1.2 ? "высокий" : tol >= 1 ? "средний" : "скромный"}</b><span class="muted">${tol >= 1.2 ? "платят хорошо" : tol >= 1 ? "нормально" : "считают деньги"}</span></div>
      <div><small>Выходные</small><b class="${L.fx.weekend >= 0 ? "pos" : "neg"}">${L.fx.weekend > 0 ? "+" : ""}${L.fx.weekend}%</b><span class="muted">к гостям</span></div>
    </div>
    <div class="kv"><span>⚔️ Конкурент: «${esc(rv.name)}»</span><b class="neg">−${b ? rivalDistPct(b, withAt(b.id, () => shopStats().quality)) : Math.round(rv.pct * clamp(1.3 - (q - 50) / 60, 0.3, 1.3))}%</b></div>
    <p class="muted">Чем лучше кофе, тем меньше гостей он забирает.${d.season ? ` ${d.season.summer ? "Летом поток растёт, зимой падает." : ""}` : ""}</p>`;
  if (isMain) return `<div class="panel dcard sheet" role="dialog" aria-label="Район"><button class="sheet-x" data-action="map-pick" data-id="${id}" aria-label="Закрыть">×</button><i class="sheet-grip"></i>${head}<p class="note">☕ Здесь твоя главная точка.</p></div>`;
  if (b) {
    const iss = branchIssueOf(b);
    return `<div class="panel dcard sheet" role="dialog" aria-label="Район"><button class="sheet-x" data-action="map-pick" data-id="${id}" aria-label="Закрыть">×</button><i class="sheet-grip"></i>${head}
      ${iss ? `<p class="note bad">📞 ${esc(iss.title)} — управляющий ждёт решения</p>` : ""}
      <div class="kv"><span>${specOf(b)?.icon || ""} ${esc(specOf(b)?.name || "")} · управляющий ${esc(b.mgr?.n || "—")}</span><b class="${(branchNetDay(b) || 0) >= 0 ? "pos" : "neg"}">${b.lastProfit != null ? signMoney(branchNetDay(b)) + "/д" : "—"}</b></div>
      <div class="row wrap"><button class="btn small primary" data-action="br-open" data-id="${b.id}">${iss ? "📞 Решить дело" : "⚙️ Управлять"}</button><button class="btn small ghost" data-action="set-at" data-id="${b.id}" data-go="hub">▶ Играть здесь</button></div></div>`;
  }
  if (blk) return `<div class="panel dcard sheet" role="dialog" aria-label="Район"><button class="sheet-x" data-action="map-pick" data-id="${id}" aria-label="Закрыть">×</button><i class="sheet-grip"></i>${head}<p class="note bad">🔒 ${esc(blk)}</p></div>`;
  // открытие: помещение + специализация + управляющий
  const sel = state.openSel?.d === id ? { prem: "std", ...state.openSel } : { d: id, prem: "std", spec: defaultSpecFor(id), mi: 1 };
  const prem = typeof premiseOf === "function" ? premiseOf(sel.prem) : PREMISES[1];
  const cands = mgrCandidates(`${id}|${Math.floor(state.dayNum / 10)}`);
  const cost = openCost(id, branchList().length, sel.prem);
  const ok = cost <= state.cash;
  const risk = openRisk(id, cost);
  const baseRent = L.monthly * (d.premium?.monthly || 1);
  return `<div class="panel dcard sheet" role="dialog" aria-label="Район"><button class="sheet-x" data-action="map-pick" data-id="${id}" aria-label="Закрыть">×</button><i class="sheet-grip"></i>${head}
    <h3>Помещение</h3>
    <div class="prem-row">${PREMISES.map((p) => {
      const r = Math.round(baseRent * p.rentMul);
      return `<button class="prem-btn ${sel.prem === p.id ? "active" : ""}" data-action="open-prem" data-id="${p.id}"><b>${p.icon} ${p.short}</b><small>${moneyShort(r)}/мес</small><small>${p.hood ? "вытяжка ✓" : "без вытяжки"}</small></button>`;
    }).join("")}</div>
    <p class="muted">${premiseLine(prem, baseRent * prem.rentMul)}</p>
    <h3>Специализация</h3>
    <div class="specs">${SPECS.map((sp) => specChip(sp, d, sel.spec === sp.id, "open-spec", id)).join("")}</div>
    <h3>Управляющий <span class="muted">— один из трёх кандидатов</span></h3>
    <div class="mgrs">${cands.map((m, i) => mgrCardHtml(m, sel.spec, sel.mi === i, "open-mgr", i)).join("")}</div>
    <div class="kv"><span>Открытие (${branchList().length + 1}-й филиал)</span><b class="${ok ? "gold" : "neg"}">${money(cost)}</b></div>
    <div class="kv"><span class="muted">Расходы в месяц: аренда, команда, управляющий, взносы, коммуналка</span><b>${money(branchFixed({ locId: sel.d, spec: sel.spec, prem: sel.prem, mgr: cands[sel.mi] }).total)}</b></div>
    <p class="muted">Выходит на полную мощность постепенно — за ~${BRANCH.rampDays} дней.</p>
    ${risk.risky && ok ? `<p class="note bad">⚠️ После открытия останется ${money(risk.after)} — меньше 1,5 месяца платежей (нужно ≈ ${money(risk.need)}${risk.taxSoon ? `, и ещё налог ${money(risk.taxSoon)} через ${daysWord(risk.dt)}` : ""}). Копи ещё или потом налог придётся платить в долг.</p>` : ""}
    ${risk.risky && ok && state.openOk !== id
      ? `<button class="btn ghost" data-action="open-pt-ok">⚠️ Понимаю риск — открыть всё равно</button>`
      : `<button class="btn primary" data-action="open-pt" ${ok ? "" : "disabled"}>${ok ? `🏙️ Открыть здесь · ${money(cost)}` : `Не хватает ${money(cost - state.cash)}`}</button>`}
  </div>`;
}

function netBonusesPanel() {
  return `<div class="panel">
    <div class="kv"><h3>🎁 Бонусы сети</h3><span class="muted">по числу точек</span></div>
    ${NET_BONUSES.map((n) => {
      const on = pointCount() >= n.n;
      return `<div class="kv ${on ? "" : "dim"}"><span>${on ? n.icon : "🔒"} ${n.name}<br/><small class="muted">${n.desc}</small></span><b class="${on ? "pos" : "muted"}">${on ? "работает" : `${n.n} ${plural(n.n, "точка", "точки", "точек")}`}</b></div>`;
    }).join("")}
  </div>`;
}
function netGoalsPanel() {
  const g = goalStats(), done = new Set(state.goalsDone || []);
  const list = GOALS.filter((x) => x.id.startsWith("net"));
  return `<div class="panel"><div class="kv"><h3>🏆 Путь к империи</h3></div>
    ${list.map((x) => {
      const [cur, max] = x.progress(g), ok = done.has(x.id);
      return `<div class="goal ${ok ? "done" : ""}"><div class="kv"><span>${x.icon} ${x.name}</span><b class="${ok ? "pos" : "muted"}">${ok ? "✓" : progressText(x, cur, max)}${!ok && x.reward ? ` · +${moneyShort(x.reward)}` : ""}${!ok && x.beans ? ` · +${x.beans} ✨` : ""}</b></div>${ok ? "" : `<span class="meter"><i style="width:${clamp(cur / max * 100, 0, 100)}%"></i></span>`}</div>`;
    }).join("")}</div>`;
}

// Месяц филиала по тем же статьям, что у главной (по вчерашнему дню × 30)
function branchPnlPanel(b) {
  const m = CONFIG.monthDays, has = b.lastRevenue > 0;
  const p = branchPnl(b, (b.lastRevenue || 0) * m, (b.lastCogs || 0) * m);
  const rows = [
    ["Себестоимость и списания", p.cogs + p.waste], ["Аренда", p.rent], ["Бариста (со сменными) и управляющий", p.staff + p.mgr], ["Взносы с зарплат", p.payroll],
    ["Коммуналка, интернет, касса", p.utilities], ["Техника и эквайринг", p.maint + p.fees], ["Налог с выручки", p.tax], ["НДС", p.vat],
  ].filter((x) => x[1] >= 1);
  const pct = (v) => (has ? ` <i>${Math.round(v / p.rev * 100)}%</i>` : "");
  return `<div class="panel">
    <h3>Месяц точки ${has ? "(по вчерашнему дню)" : "— расходы"}</h3>
    ${has ? `<div class="kv"><span>Выручка</span><b>${money(p.rev)}</b></div>` : ""}
    ${rows.map(([n, v]) => `<div class="kv"><span>${n}</span><b>${money(v)}${pct(v)}</b></div>`).join("")}
    ${has ? `<div class="kv total"><span>Чистыми</span><b class="${p.net >= 0 ? "pos" : "neg"}">${signMoney(p.net)}${pct(p.net)}</b></div>` : ""}
    <p class="muted">Хорошая точка оставляет 8–15% выручки. Первые месяцы, пока копятся гости, она в минусе — это нормально.</p>
  </div>`;
}

function branchIssueCard(b) {
  const iss = branchIssueOf(b);
  if (!iss) return "";
  const age = (state.dayNum || 0) - (b.issue.day || 0);
  const sick = state.owner?.sick > 0;
  return `
    <div class="panel br-issue">
      <div class="kv"><h3>${iss.icon} ${esc(iss.title)}</h3><span class="br-badge">звонок</span></div>
      <p>${b.mgr ? `${b.mgr.ic} <b>${esc(b.mgr.n)}</b>: ` : ""}${esc(iss.text)}</p>
      ${age >= 2 ? `<p class="muted neg">⚠️ Висит уже ${daysWord(age)} — точка теряет 3% потока.</p>` : ""}
      <div class="br-issue-btns">
        ${iss.choices.map((c, i) => {
          const cant = (c.cost || 0) > state.cash || (c.fatigue && sick);
          const tag = c.cost ? ` · ${money(c.cost)}` : c.fatigue ? ` · +${c.fatigue} уст.` : " · бесплатно";
          return `<button class="btn small ${i === 0 ? "primary" : "ghost"}" data-action="br-issue" data-id="${b.id}" data-i="${i}" ${cant ? "disabled" : ""}>${esc(c.label)}${tag}</button>`;
        }).join("")}
      </div>
    </div>`;
}

function branchBuffStrip(b) {
  if (!b.buff || (b.buff.untilDay || 0) < (state.dayNum || 0)) return "";
  const left = Math.max(1, b.buff.untilDay - state.dayNum + 1);
  const parts = [];
  if (b.buff.quality) parts.push(`${b.buff.quality > 0 ? "+" : ""}${b.buff.quality} качество`);
  if (b.buff.trafficPct) parts.push(`${b.buff.trafficPct > 0 ? "+" : ""}${b.buff.trafficPct}% гостей`);
  const neg = (b.buff.quality || 0) < 0 || (b.buff.trafficPct || 0) < 0;
  return `<p class="note ${neg ? "bad" : ""} br-buff">✨ ${esc(b.buff.label)}${parts.length ? ` (${parts.join(", ")})` : ""} · ещё ${daysWord(left)}</p>`;
}

function branchPaybackPanel(b) {
  const pb = branchPayback(b);
  return `
    <div class="panel">
      <div class="kv"><h3>📊 Окупаемость точки</h3><b class="${pb.pct >= 100 ? "pos" : "gold"}">${pb.pct}%</b></div>
      <span class="meter"><i style="width:${pb.pct}%"></i></span>
      <div class="kv"><span class="muted">Отбилось ${money(pb.earned)} из ${money(pb.invested)}</span><span class="muted">${pb.daysLeft === 0 ? "окупилась ✓" : pb.daysLeft ? `ещё ~${daysWord(pb.daysLeft)}` : "выходит в плюс"}</span></div>
    </div>`;
}

function branchAuditPanel(b) {
  const ready = branchAuditReady(b);
  const left = branchAuditCooldownLeft(b);
  const sick = state.owner?.sick > 0;
  const la = b.lastAudit;
  const sCfg = BRANCH_AUDIT.self, mCfg = BRANCH_AUDIT.mystery;
  return `
    <div class="panel">
      <div class="kv"><h3>🔎 Проверка стандартов</h3><span class="muted">${ready ? "доступна" : `через ${daysWord(left)}`}</span></div>
      <p class="muted">Подтягивает качество и поток на ${sCfg.days} дней. Можно приехать самому или нанять тайного гостя.</p>
      ${la ? `<div class="br-audit-scores"><span>☕ Вкус <b>${la.espresso}/5</b></span><span>✨ Зал <b>${la.clean}/5</b></span><span>⚡ Скорость <b>${la.speed}/5</b></span></div>` : ""}
      <div class="row wrap">
        <button class="btn small primary" data-action="br-audit" data-id="${b.id}" data-mode="self" ${!ready || sick ? "disabled" : ""}>🚶 Сам (+${sCfg.fatigue} уст.)</button>
        <button class="btn small ghost" data-action="br-audit" data-id="${b.id}" data-mode="mystery" ${!ready || mCfg.cost > state.cash ? "disabled" : ""}>🕵️ Тайный гость · ${money(mCfg.cost)}</button>
      </div>
    </div>`;
}

const netScreens = {
  network() {
    const idx = branchList().length;
    const gate = idx >= BRANCH.max ? "Весь город твой" : curLevel() < BRANCH.levels[idx] ? `Следующая точка — с ${BRANCH.levels[idx]} уровня` : "Тапни по району — и открой там точку";
    return `
      <section class="screen">
        <p class="step">Сеть</p>
        <h2>Карта города</h2>
        <div class="hud two">
          <div><small>Свободные деньги</small><b class="gold">${money(state.cash)}</b></div>
          <div><small>Точек в сети</small><b>${pointCount()} / ${BRANCH.max + 1}</b></div>
        </div>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="panel map-wrap">${cityMap()}<p class="muted map-hint">${gate}</p>${lateStrip()}</div>
        <button class="btn ${lateOpen() ? "gold" : "ghost"}" data-action="open-invest">💼 Вложения сети${lateOpen() ? "" : " 🔒"}</button>
        ${state.netSel ? `<div class="sheet-bd" data-action="map-pick" data-id="${state.netSel}"></div>${districtCard(state.netSel)}` : ""}
        ${netBonusesPanel()}
        ${netGoalsPanel()}
        ${branchList().length ? `<div class="panel"><h3>Мои точки</h3>${points().map((p) => `<div class="kv net-row" data-action="${p.main ? "set-at" : "br-open"}" data-id="${p.id}" data-go="${p.main ? "hub" : ""}"><span>${p.icon} ${esc(p.name)}${p.main ? " · главная" : ""}${p.b?.issue ? ' <span class="br-badge">📞 дело</span>' : ""}</span><b class="muted">${p.main ? "играть" : "управлять ›"}</b></div>`).join("")}</div>` : ""}
      </section>
      ${bar(backBtn())}`;
  },

  branch() {
    const b = branchList().find((x) => x.id === state.brSel);
    if (!b) return netScreens.network();
    const p = pointById(b.id), d = p.dist, L = distLoc(b.locId);
    const costs = branchCosts(b);
    const s = withAt(b.id, () => shopStats());
    const cap = s.maxDaily * BRANCH.share;
    const rv = rivalDistPct(b, s.quality);
    const playing = state.at === b.id;
    return `
      <section class="screen">
        <p class="step">Точка сети · с дня ${b.opened}</p>
        <h2>${p.icon} ${esc(p.name)}</h2>
        ${state.toast ? `<p class="note">${state.toast}</p>` : ""}
        <div class="hud">
          <div><small>Оценка</small><b>${b.rating ? "★ " + dec(b.rating) : "—"}</b></div>
          <div><small>Гостей вчера</small><b>${b.lastGuests ?? "—"}</b></div>
          <div><small>Чистыми/день</small><b class="${(branchNetDay(b) || 0) >= 0 ? "pos" : "neg"}">${b.lastProfit != null ? moneyShort(branchNetDay(b)) : "—"}</b></div>
        </div>
        ${branchIssueCard(b)}
        ${branchBuffStrip(b)}
        ${branchPaybackPanel(b)}
        ${branchAuditPanel(b)}
        <div class="panel">
          <div class="kv"><span>🙂 Постоянный поток</span><b>~${Math.round(Math.min(b.pop, cap))} из ${Math.round(cap)}</b></div>
          <span class="meter"><i style="width:${clamp(b.pop / cap * 100, 0, 100)}%"></i></span>
          <p class="muted">${b.pop >= cap * 0.95 ? "Точка вышла на полную мощность." : `Растёт постепенно. Управляющий и качество кофе ускоряют рост.`}</p>
          <div class="kv"><span>⚔️ Конкурент «${esc(d.rival.name)}»</span><b class="neg">−${rv}% гостей</b></div>
          <div class="kv"><span>📦 Качество кофе здесь</span><b>${s.quality}/100</b></div>
          <div class="kv"><span>⚡ Чашек/час</span><b>${s.capacity}</b></div>
          <button class="btn ${playing ? "ghost" : "primary"}" data-action="set-at" data-id="${b.id}" data-go="hub">${playing ? "▶ Играешь здесь — на главный" : "▶ Играть день на этой точке"}</button>
        </div>

        <div class="panel">
          <div class="kv"><h3>🧑‍💼 Управляющий</h3><b class="muted">${money(mgrPay(b.mgr, b.spec))}/мес</b></div>
          ${b.mgr ? mgrCardHtml(b.mgr, b.spec, true, "br-keep", 0) : ""}
          ${state.brHire ? `<p class="muted">Три кандидата. Замена стоит ${money(BRANCH.mgrChange)}.</p><div class="mgrs">${hireCandidates(b).map((m, i) => mgrCardHtml(m, b.spec, false, "br-hire", i)).join("")}</div>
            <button class="btn small ghost" data-action="br-hire-x">Отмена</button>`
          : `<button class="btn small ghost" data-action="br-hire-open">🔄 Найти нового · ${money(BRANCH.mgrChange)}</button>`}
        </div>

        ${branchGoalsPanel(b)}

        <div class="panel">
          <h3>Специализация</h3>
          <div class="specs">${SPECS.map((sp) => specChip(sp, d, b.spec === sp.id, "br-spec", b.id)).join("")}</div>
          <p class="muted">Смена стоит ${money(BRANCH.specChange)} и сбрасывает 30% постоянного потока — гости привыкают заново.</p>
        </div>

        <div class="panel">
          <h3>Улучшения точки</h3>
          ${BRANCH_UPS.map((u) => {
            const lvl = b.ups?.[u.id] || 0, price = u.levels[lvl];
            return `<div class="up ${price == null ? "done" : ""}"><div class="opt-body"><b>${u.icon} ${u.name} ${u.levels.length > 1 ? `<span class="muted">${lvl}/${u.levels.length}</span>` : ""}</b><span class="muted">${u.desc}</span></div>
              ${price == null ? `<p class="muted">Максимум ✓</p>` : `<button class="btn small ${price > state.cash ? "ghost" : "primary"}" data-action="br-up" data-id="${u.id}" ${price > state.cash ? "disabled" : ""}>${money(price)}</button>`}</div>`;
          }).join("")}
        </div>

        ${branchTrainPanel(b)}

        ${branchPnlPanel(b)}
        ${branchClosePanel(b)}
      </section>
      ${bar(`<button class="btn ghost" data-action="open-network">← К карте</button>`)}`;
  },
};

// ---------- Действия ----------
const netActions = {
  "open-network": () => {
    if (!netAvailable()) { Sound.bad(); return keepScroll({ toast: `🏙️ Сеть кофеен ${lockText("feature", "pt2")}.` }); }
    window.scrollTo(0, 0); go({ screen: "network", toast: "" });
  },
  "map-pick": (el) => {
    Sound.click(); haptic();
    const id = el.dataset.id;
    const off = state.netSel === id;
    const patch = { netSel: off ? "" : id, openOk: "" };
    if (!off && !branchList().some((b) => b.locId === id) && id !== mainDistId() && !openBlock(id)) patch.openSel = { d: id, prem: "std", spec: defaultSpecFor(id), mi: 1 };
    keepScroll(patch);
  },
  "open-prem": (el) => { Sound.click(); keepScroll({ openSel: { mi: 1, spec: defaultSpecFor(state.netSel), ...(state.openSel || {}), d: state.netSel, prem: el.dataset.id } }); },
  "open-spec": (el) => { Sound.click(); keepScroll({ openSel: { mi: 1, prem: "std", ...(state.openSel || {}), d: state.netSel, spec: el.dataset.id } }); },
  "open-mgr": (el) => { Sound.click(); keepScroll({ openSel: { spec: defaultSpecFor(state.netSel), prem: "std", ...(state.openSel || {}), d: state.netSel, mi: +el.dataset.i } }); },
  "open-pt": () => {
    const sel = state.openSel;
    if (!sel || sel.d !== state.netSel) return;
    if (openRisk(sel.d).risky && state.openOk !== sel.d) return; // «налоговая стена»: сначала подтверждение
    if (!openPoint()) return;
    state.openOk = "";
    notify("success"); Sound.good();
    const g = checkGoals(); // «Вторая точка» и дальше по цепочке целей сети
    if (g.msgs.length) state.toast += "<br/>" + g.msgs.join("<br/>");
    window.scrollTo(0, 0);
    if (g.won) return go({ screen: "victory", won: true });
    go({});
  },
  "br-open": (el) => { Sound.click(); window.scrollTo(0, 0); go({ screen: "branch", brSel: el.dataset.id, brHire: false, toast: "" }); },
  "br-keep": () => {},
  "br-hire-open": () => { Sound.click(); keepScroll({ brHire: true }); },
  "br-hire-x": () => { Sound.click(); keepScroll({ brHire: false }); },
  "br-hire": (el) => {
    const b = branchList().find((x) => x.id === state.brSel);
    if (!b || !hireManager(b, +el.dataset.i)) return;
    Sound.good(); keepScroll({ brHire: false, toast: `🧑‍💼 Новый управляющий — ${state.branches.find((x) => x.id === b.id).mgr.n}.` });
  },
  "br-spec": (el) => {
    const b = branchList().find((x) => x.id === state.brSel);
    if (!b || !setSpec(b, el.dataset.id)) return;
    Sound.good(); keepScroll({ toast: `${SPECS.find((x) => x.id === el.dataset.id).icon} Точка переоборудована.` });
  },
  "br-up": (el) => {
    const b = branchList().find((x) => x.id === state.brSel);
    if (!b || !buyBranchUp(b, el.dataset.id)) return;
    questEvent("upgrade", 1, { nosave: true });
    Sound.good(); notify("success"); keepScroll({ toast: `✅ ${BRANCH_UPS.find((x) => x.id === el.dataset.id).name} — готово.` });
  },
  "br-issue": (el) => {
    if (!resolveBranchIssue(el.dataset.id, +el.dataset.i)) return;
    Sound.good(); notify("success"); keepScroll({});
  },
  "br-audit": (el) => {
    if (!runBranchAudit(el.dataset.id, el.dataset.mode)) return;
    Sound.good(); notify("success"); keepScroll({});
  },
  "set-at": (el) => {
    const id = el.dataset.id;
    if (id !== "main" && !branchList().some((b) => b.id === id)) return;
    Sound.click(); haptic();
    if (el.dataset.go === "hub" || state.screen !== "hub") { window.scrollTo(0, 0); return go({ at: id, screen: "hub", toast: "" }); }
    const y = window.scrollY; go({ at: id, toast: "" }); window.scrollTo(0, y);
  },
};

// ---------- Сундучок: выручка, накопленная пока тебя не было ----------
const ChestFx = { open: false, el: null };
function maybeShowChest() {
  if (ChestFx.open || LevelFx.open || RegFx.open || !state.chest || state.screen !== "hub") return;
  showChest();
}
function showChest() {
  const c = state.chest;
  const el = document.createElement("div");
  el.className = "lvl-overlay chest-overlay";
  const rows = (c.parts || []).map((x) => { const p = pointById(x.id); return `<div class="kv"><span>${p.icon} ${esc(p.name)}</span><b class="pos">+${money(x.amount)}</b></div>`; }).join("");
  el.innerHTML = `
    <div class="lvl-card chest-card" role="dialog" aria-label="Выручка сети">
      <div class="lvl-kicker">Пока тебя не было</div>
      <div class="chest-ico" id="chestIco">${aimg("ui_chest", "💰", "big")}</div>
      <h2>Выручка сети</h2>
      <p class="muted">Филиалы работали ${c.hours >= BRANCH.offline.capHours ? `целых ${BRANCH.offline.capHours}+ ч` : `около ${Math.max(1, Math.round(c.hours))} ч`} и копили прибыль.</p>
      <div class="chest-amt" id="chestAmt">+0 ${CONFIG.currency}</div>
      <div class="chest-rows">${rows}</div>
      <div class="lvl-btns"><button class="btn primary" data-claim>💰 Забрать выручку сети</button></div>
    </div>`;
  document.body.appendChild(el);
  ChestFx.open = true; ChestFx.el = el;
  haptic("heavy"); Sound.levelUp?.();
  const amtEl = el.querySelector("#chestAmt"), t0 = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / 1100);
    amtEl.textContent = "+" + money(c.amount * (1 - Math.pow(1 - k, 3)));
    if (k < 1 && ChestFx.open) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  burstCoins(el.querySelector("#chestIco"), 14);
  el.addEventListener("click", (e) => {
    Sound.unlock();
    if (!e.target.closest("[data-claim]")) return;
    const ico = el.querySelector("#chestIco").getBoundingClientRect();
    const sum = claimChest();
    questEvent("chest", 1);
    Sound.good(); notify("success");
    el.remove(); ChestFx.open = false; ChestFx.el = null;
    keepScroll({ toast: `💰 Выручка сети: +${money(sum)}` });
    flyCoins(12, { rect: ico });
  });
}
// Монетки выпрыгивают из сундучка
function burstCoins(anchor, n) {
  if (!anchor?.animate) return;
  const r = anchor.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const c = document.createElement("span");
    c.className = "coin-fly";
    c.style.left = r.left + r.width / 2 + "px"; c.style.top = r.top + r.height / 3 + "px";
    document.body.appendChild(c);
    const a = (-Math.PI / 2) + (Math.random() - 0.5) * 2.4, v = 60 + Math.random() * 90;
    c.animate([
      { transform: "translate(0,0) scale(.6)", opacity: 0 },
      { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v}px) scale(1.1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${Math.cos(a) * v * 1.2}px,${Math.sin(a) * v * 0.6 + 70}px) scale(.9)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 400, delay: i * 60, easing: "ease-out", fill: "both" }).onfinish = () => c.remove();
  }
}
// Приветствие после переезда старой сети на карту
function netWelcomeToast() {
  if (!state.netWelcome || state.screen !== "hub") return;
  state.netWelcome = false;
  state.toast = `🏙️ Сеть переехала на карту города! Твои ${branchList().length} филиала на месте: у каждого теперь есть управляющий, специализация и свои улучшения. Загляни в «🗺️ Карта».`;
  save();
}
