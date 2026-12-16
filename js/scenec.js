// ============================================================
//  Aura02 Coffee — сцена стиля C по слоям (этап 19б)
//  Дополняет CafeScene (scene.js): когда выбран стиль C и картинка ступени загружена, сцена рисуется так:
//    вид из окна (картинки день/вечер/ночь + дождь/снег, облака, струи, капли) → картинка ступени (стекло прозрачное)
//    → бариста → «передний план» (стойка и кофемашины рисуются поверх бариста) → гости по глубине → свет суток и лампы → цифры.
//  Все координаты здесь — в пикселях картинки ступени 960×556 (SC.w × SC.h); к размеру canvas приводит ctx.scale(K).
//  Нет картинки (не загрузилась) — сцена рисуется по-старому (scene.js).
// ============================================================

const SC = {
  w: 960, h: 556,
  // Этап 22: стойка фронтальная. Всё, что ниже верха стойки, перерисовывается поверх бариста — они видны по пояс.
  counter: [[0, 361], [553, 361], [553, 556], [0, 556]],
  showcase: [456, 307, 545, 376],       // витрина на стойке — перед бариста
  machines: (stage) => (stage >= 2 ? [[10, 248, 214, 368]] : [[10, 248, 180, 368]]),
  // где стоят бариста: x — центр фигуры; waist — доля высоты, которая видна над стойкой
  baristaH: 262, baristaWaist: 0.52, counterY: 362,
  baristaX: (n) => (n <= 1 ? [322] : n === 2 ? [290, 378] : n === 3 ? [258, 337, 416] : [244, 305, 366, 427]),
  baristaKeys: ["st_c_barista", "barista_c_2", "barista_c_3"],
  lamps: [[158, 146], [206, 158], [242, 180], [718, 188], [745, 172], [816, 160], [856, 138]],
  steam: [[74, 318]], steam2: [172, 316],
  neon: [78, 68],
  floor: { y0: 420, y1: 552 },          // по глубине: дальше от зрителя — выше
  gh: 205,                              // высота гостя на передней линии пола (y1), px картинки
  speed: 150,                           // скорость ходьбы, px картинки в секунду — постоянная
  stepMs: 166,                          // смена кадра ходьбы: шаг ↔ ноги вместе (≈3 раза в секунду)
  door: [585, 640],                     // вход — проход между стойкой и столиками
  queueMax: 5,                          // видно не больше пяти, остальные — табличка «+N»
  queue: (i) => ({ x: 486 - i * 78, y: 552 - (i % 2) * 6 }),
  more: [62, 428],                      // табличка «+N»
  peek: (i) => ({ x: 596 - i * 70, y: 553 }),
  peakZoom: 4 / 3,                      // в час пик сцену приближаем
  dayCropX: 20,                         // рабочий день: кадр 4:3, левый край кадра в пикселях картинки
  peakSlot: (i) => ({ x: 100 + i * 172, y: 553 }),
  // Куда садятся — стулья, нарисованные на ступени. x, sit — середина и верх сиденья; floor — линия пола у стула (порядок по глубине);
  // dir — куда смотрит сидящий (1 вправо, −1 влево: картинка зеркалится); at — откуда гость подходит и куда встаёт.
  seats: (stage) => [
    { x: 708, sit: 462, floor: 531, dir: 1, at: [652, 553] },
    stage >= 4 ? { x: 904, sit: 446, floor: 538, dir: -1, at: [904, 555] } : { x: 886, sit: 461, floor: 540, dir: -1, at: [904, 555] },
  ].concat(stage >= 3 ? [{ x: 630, sit: 430, floor: 482, dir: 1, at: [586, 500] }] : []),
  sitH: 0.88,                            // высота сидящего относительно стоящего
  sitAnchor: [0.34, 0.71],               // где на картинке guest_N_sit низ бёдер (доли ширины и высоты)
  tutorSpot: { x: 420, y: 552 },         // первый гость быстрого старта
  // Препятствия для маршрута: столы, стулья и скамья (x0, y0, x1, y1 — по линии ног). Низ кадра — свободный проход.
  obstacles: () => [[610, 380, 960, 536]],
  // Купленный декор (картинки decor_c_*): центр и ширина, px картинки
  decor: (stage) => ({
    painting: stage >= 4 ? [773, 262, 62] : [868, 212, 112],
    neon: [773, 138, 78],
    shelf: stage >= 3 ? [773, 332, 70] : [884, 314, 122],
    vinyl: [584, 452, 76],
    cat: [586, 528, 78],
  }),
};
const SC_K = 360 / SC.w;

(() => {
  const P = CafeScene.prototype;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerpN = (a, b, t) => a + (b - a) * t;
  const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- ступень сцены по купленному и уровню ----------
  P.stageC = function () {
    const c = this.cfg, lv = c.level || 1, d = c.decor || {};
    let st = lv >= 15 ? 4 : lv >= 10 ? 3 : lv >= 4 ? 2 : 1;      // этап 22: первая перемена — в первые дни
    if (c.machines >= 2) st = Math.max(st, 2);                    // вторая машина куплена
    if (d.fl1) st = Math.max(st, 4);                               // флагман
    return st;
  };
  // Картинка ступени, если стиль C включён и она уже загрузилась (иначе — ближайшая из загруженных, иначе null → старая сцена)
  // Пока новая ступень качается, остаётся прежняя картинка: иначе на миг включалась старая сцена и гости получали её координаты
  P.sceneImgC = function () {
    if (this.cfg.style !== "c") return null;
    const now = this.pickImgC();
    if (now) this._lastC = now;
    return now || this._lastC || null;
  };
  P.pickImgC = function () {
    const want = this.stageC();
    const tid = this.cfg.theme?.id;
    if (tid && tid !== "classic" && ASSETS[`scene_c_${tid}_1`]) {
      const tk = `scene_c_${tid}_${want}`;
      const stt = Assets.state(tk);
      if (stt === "ok") return { st: want, im: Assets.get(tk), themed: true };
    }
    for (let st = want; st >= 1; st--) { // качаем только нужную ступень; запасные — лишь если она не нашлась
      const stt = Assets.state("scene_c_" + st);
      if (stt === "ok") return { st, im: Assets.get("scene_c_" + st), themed: false };
      if (stt === "load") return null;
    }
    return null;
  };
  P.isC = function () { return !!this.sceneImgC(); };

  // Прямоугольник стекла окна — по прозрачным пикселям картинки ступени (один раз на ступень)
  P.glassOf = function (st, im) {
    this._gr = this._gr || {};
    if (this._gr[st]) return this._gr[st];
    let r = { x: 278, y: 123, w: 397, h: 239 };
    try {
      const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, cv.width, cv.height).data, k = SC.w / cv.width;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < cv.height; y++) for (let xx = 0; xx < cv.width; xx++) if (d[(y * cv.width + xx) * 4 + 3] < 128) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 > 0) r = { x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k };
    } catch (_) { /* canvas «грязный» — берём запасной прямоугольник */ }
    return (this._gr[st] = r);
  };

  // ---------- размер canvas под картинку ступени (без обрезки) ----------
  const _configure = P.configure;
  P.configure = function (cfg) {
    _configure.call(this, cfg);
    // в рабочем дне кадр 4:3 — кофейня крупнее, правый край зала уходит за кадр
    const wantH = this.cfg.style === "c" ? this.cfg.frame43 ? this.W * 0.75 : this.W * SC.h / SC.w : 220;
    if (Math.abs(this.H - wantH) > 0.01) { this.H = wantH; this.resize(); this.bgKey = ""; }
  };

  // ---------- гости ----------
  const _addGuest = P.addGuest;
  P.addGuest = function (lost, value, group = 1) {
    const g = _addGuest.call(this, lost, value, group);
    if (this.isC()) { // входят снизу кадра (из-за спины зрителя), а не справа
      g.x = SC.door[0] + Math.random() * 20 - 10; g.y = SC.door[1]; g.cx = true; g.path = []; g.dest = null; g.walkT = Math.random() * 400; g.flip = false;
      g.state = lost ? "peek" : "enter";
    }
    return g;
  };
  // старые вызовы floatText (main.js, scene.js) дают координаты сцены 360×220 — переводим в пиксели картинки
  const _float = P.floatText;
  P.floatText = function (text, x = 120, y = 70, color) {
    if (this.isC() && x <= 360 && y <= 220) { x /= SC_K; y /= SC_K; }
    _float.call(this, text, x, y, color);
  };
  // масштаб и сдвиг картинки в кадре — общие для рисования и касаний
  P.view = function () {
    const f = this.cfg.frame43;
    const z = f ? this.H / (SC.h * SC_K) : this.zoom || 1;
    return { z, x: f ? SC.dayCropX : 0, y: SC.h - this.H / (SC_K * z) };
  };
  const _clear = P.clear;
  P.clear = function () { _clear.call(this); this.peakIds = null; this.zoom = 1; };

  // одна сумма на сцене за раз: новые продажи складываются в ту, что ещё не растаяла
  P.moneyFloat = function (v) {
    let f = this.floats.find((x) => x.money != null && this.t - x.born < 1200);
    const sum = (f ? f.money : 0) + v, text = "+" + fmt(Math.round(sum)) + " ₸";
    if (f) { f.money = sum; f.text = text; f.born = this.t - 200; return; }
    this.floats = this.floats.filter((x) => x.money == null);
    this.floats.push({ text, money: sum, x: 600, y: 300, color: "#fff", life: 1600, born: this.t });
  };

  // первый гость быстрого старта (этап 20): подходит, ждёт с пузырём «капучино», пока его не обслужат
  P.addTutor = function () {
    if (this.guests.some((g) => g.tutor)) return;
    const g = _addGuest.call(this, false, 0, 1);
    g.upsell = false;
    Object.assign(g, { x: 430, y: SC.door[1], cx: true, path: [], dest: null, walkT: 0, flip: false, state: "tutorIn", tutor: true });
  };
  P.tutorServed = function () {
    const g = this.guests.find((x) => x.tutor);
    if (!g) return;
    g.tutor = false; g.cup = true; g.say = "Спасибо!"; g.sayUntil = this.t + 1600; g.dest = null;
    g.seat = this.freeSeat(g); g.state = g.seat ? "toTable" : "leave"; g.stay = 14000; this.emote(g, "heart");
  };
  // один стул — один гость
  P.freeSeat = function (me) {
    return SC.seats(this.stageC()).find((s) => !this.guests.some((o) => o !== me && o.seat?.x === s.x)) || null;
  };
  P.emote = function (g, kind, ms = 1500) { g.emo = kind; g.emoUntil = this.t + ms; };

  // путь в обход препятствий: прямая, если чисто; иначе через углы прямоугольников (кратчайший по узлам)
  P.route = function (x0, y0, x1, y1) {
    const pad = 14, obs = SC.obstacles(this.stageC()).map((r) => [r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad]);
    const inside = (x, y) => obs.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
    const hits = (ax, ay, bx, by) => obs.some((r) => {
      for (let i = 1; i < 12; i++) { const t = i / 12, x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; }
      return false;
    });
    if (!hits(x0, y0, x1, y1)) return [[x1, y1]];
    const nodes = [[x0, y0], [x1, y1]];
    for (const r of obs) for (const [cx, cy] of [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]]) {
      const y = Math.max(SC.floor.y0, Math.min(SC.floor.y1 + 4, cy)), x = Math.max(10, Math.min(950, cx));
      if (!inside(x, y)) nodes.push([x, y]);
    }
    const n = nodes.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
    dist[0] = 0;
    for (let it = 0; it < n; it++) {
      let u = -1; for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || dist[u] === Infinity) break;
      done[u] = true;
      for (let v = 0; v < n; v++) if (!done[v] && !hits(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1])) {
        const dd = dist[u] + Math.hypot(nodes[u][0] - nodes[v][0], nodes[u][1] - nodes[v][1]);
        if (dd < dist[v]) { dist[v] = dd; prev[v] = u; }
      }
    }
    if (prev[1] < 0) return [[x1, y1]];
    const out = []; for (let v = 1; v > 0; v = prev[v]) out.unshift(nodes[v]);
    return out;
  };
  P.goTo = function (g, x, y) {
    if (g.dest && Math.abs(g.dest[0] - x) < 1 && Math.abs(g.dest[1] - y) < 1) return;
    g.dest = [x, y]; g.path = this.route(g.x, g.y, x, y);
  };
  P.stepGuest = function (g, dt) {
    g.moving = false;
    if (!g.path || !g.path.length) return true;
    let left = SC.speed * dt / 1000;
    while (left > 0 && g.path.length) {
      const [tx, ty] = g.path[0], dx = tx - g.x, dy = ty - g.y, d = Math.hypot(dx, dy);
      if (d <= left) { g.x = tx; g.y = ty; g.path.shift(); left -= d; if (d > 0.01) g.flip = dx < 0; }
      else { g.x += dx / d * left; g.y += dy / d * left; g.flip = dx < -0.5 ? true : dx > 0.5 ? false : g.flip; left = 0; g.moving = true; }
    }
    if (g.moving) g.walkT = (g.walkT || 0) + dt;
    return !g.path.length;
  };

  // Гости часа пик: Peak.run.guests (peak.js) → фигуры на сцене с пузырём заказа
  P.syncPeak = function () {
    const src = (typeof Peak !== "undefined" && Peak.run && !Peak.run.ended) ? Peak.run.guests : [];
    const ids = new Set(src.map((x) => x.id));
    for (const x of src) if (!this.guests.some((g) => g.peakId === x.id)) {
      const g = _addGuest.call(this, false, 0, 1);
      g.upsell = false;
      const busy = new Set(this.guests.filter((o) => o.state === "peakIn").map((o) => o.slot));
      let slot = 0; while (busy.has(slot) && slot < 2) slot++;
      Object.assign(g, { x: SC.door[0] - 60 + Math.random() * 50, y: SC.door[1], cx: true, path: [], dest: null, walkT: 0, state: "peakIn", peakId: x.id, peakRef: x, slot });
    }
    for (const g of this.guests) if (g.peakId && !ids.has(g.peakId) && g.state !== "leave") { g.state = "leave"; g.peakRef = null; g.cup = !g.peakAngry; g.dest = null; }
  };

  P.peakFloat = function (id, text, cls) {
    const g = id && this.guests.find((x) => x.peakId === id), col = cls === "bad" ? "#ffd6c8" : "#fff";
    this.floatText(text.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, "").trim() || "!", g ? g.x : 420, g ? g.y - (g.sh || 190) - 90 : 260, col);
  };
  P.peakMark = function (id, res) { const g = this.guests.find((x) => x.peakId === id); if (g) { g.peakAngry = res === "angry"; this.emote(g, g.peakAngry ? "angry" : "heart"); } };

  const _update = P.update;
  P.update = function (dt) {
    if (!this.isC()) return _update.call(this, dt);
    this.updateC(dt);
  };
  P.updateC = function (dt) {
    const cfg = this.cfg, dh = (cfg.hour ?? 12) - this.hour;
    this.hour += Math.abs(dh) < 0.01 ? dh : dh * Math.min(1, dt / 700);
    this.syncPeak();
    while (this.pending.length && this.pending[0].at <= this.t) { const p = this.pending.shift(); this.addGuest(p.lost, p.value, p.group); }
    if (this.idleRate && this.t >= this.nextIdle) {
      if (this.guests.length < 6) this.addGuest(false, cfg.price);
      this.nextIdle = this.t + 60000 / this.idleRate * (0.5 + Math.random());
    }
    const peakN = this.guests.filter((g) => g.peakId && g.state !== "leave").length;
    const queue = this.guests.filter((g) => g.state === "queue" || g.state === "enter");
    const service = (this.serviceMs || Math.max(SERVE_MIN_MS, SERVE_MS / Math.max(1, cfg.baristas))) * (cfg.broken ? 2 : 1);
    const stage = this.stageC(), seats = SC.seats(stage);
    // видимых в очереди — не больше пяти; остальные ждут за кадром (в час пик обычная очередь скрыта)
    queue.forEach((g, i) => { const vis = !peakN && i < SC.queueMax, s = SC.queue(Math.min(i, SC.queueMax - 1)); g.hidden = !vis; g.tx = s.x; g.ty = s.y; if (!vis && !peakN) { g.x = SC.door[0]; g.y = SC.door[1]; g.dest = null; g.path = []; } });
    this.queueMore = peakN ? 0 : Math.max(0, queue.length - SC.queueMax);
    this.guests.filter((g) => g.state === "peek" || g.state === "angry").forEach((g, i) => { g.peekAt = i; g.hidden = i > 1 || peakN > 0; });
    const peakG = this.guests.filter((g) => g.peakId && g.state !== "leave").sort((a, b) => a.peakId - b.peakId);

    for (const g of this.guests) {
      if (!g.cx) { // гость создан старой сценой (её координаты 360×220) — ставим ко входу, чтобы не летел через окно и стойку
        Object.assign(g, { cx: true, x: SC.door[0], y: SC.door[1], path: [], dest: null, walkT: 0, flip: false });
        if (g.state === "sit" || g.state === "toTable") g.state = "leave";
      }
      g.phase += dt * 0.012;
      // гость пошёл к столу, пока картинка стиля ещё грузилась (старая сцена не знает наших мест) — пусть уходит
      if ((g.state === "toTable" || g.state === "sit") && !g.seat) { g.state = "leave"; g.dest = null; }
      if (g.state === "enter") {
        if (g.hidden) continue;
        this.goTo(g, g.tx, g.ty);
        if (this.stepGuest(g, dt)) { g.state = "queue"; g.flip = false; }
      } else if (g.state === "queue") {
        this.goTo(g, g.tx, g.ty);
        const arrived = g.hidden ? true : this.stepGuest(g, dt);
        if (arrived) g.flip = false; // лицом к витрине
        g.makeP = null;
        if (queue[0] === g && arrived) {
          g.timer += dt;
          g.makeP = g.hidden ? null : Math.min(1, g.timer / service); // кольцо «готовим ваш напиток» над головой
          if (g.timer > service) {
            g.cup = true; g.timer = 0; g.upsell = false;
            this.onServe?.();
            this.moneyFloat(g.value || cfg.price);
            if (Math.random() < 0.3) this.emote(g, "heart");
            const free = this.freeSeat(g);
            if (free && Math.random() < 0.55) { g.state = "toTable"; g.seat = free; g.dest = null; }
            else { g.state = "leave"; g.dest = null; }
          }
        }
      } else if (g.state === "toTable") {
        this.goTo(g, g.seat.at[0], g.seat.at[1]);
        if (this.stepGuest(g, dt)) { this.sitDown(g, "sit"); g.timer = g.stay || 5000 + Math.random() * 6000; }
      } else if (g.state === "sit") {
        g.timer -= dt;
        if (g.timer <= 0) this.standUp(g);
      } else if (g.state === "leave") {
        this.goTo(g, SC.door[0] + (g.phase * 7 % 30) - 15, SC.door[1]);
        if (this.stepGuest(g, dt) || g.y > 612) g.dead = true;
      } else if (g.state === "regIn") {
        if (!g.seat) { // постоянному гостю всегда есть место: если всё занято, кто-то из обычных встаёт
          g.seat = this.freeSeat(g);
          if (!g.seat) { const o = this.guests.find((x) => x.state === "sit" && !x.reg) || this.guests.find((x) => x.state === "toTable" && !x.reg); const s = o?.seat; if (o) this.standUp(o); g.seat = s || seats[0]; }
        }
        this.goTo(g, g.seat.at[0], g.seat.at[1]);
        if (this.stepGuest(g, dt)) this.sitDown(g, "regSit");
      } else if (g.state === "regSit") {
        if (g.regDone || !cfg.regHold) g.timer -= dt;
        if (g.timer <= 0) this.standUp(g);
      } else if (g.state === "peek") {
        const s = SC.peek(Math.min(1, g.peekAt || 0));
        this.goTo(g, s.x, s.y);
        if (this.stepGuest(g, dt)) { g.state = "angry"; g.timer = cfg.interactive ? 2200 : 1200; this.emote(g, "angry", g.timer + 900); }
      } else if (g.state === "angry") {
        g.timer -= dt; if (g.timer <= 0) { g.state = "leave"; g.dest = null; }
      } else if (g.state === "tutorIn") {
        this.goTo(g, SC.tutorSpot.x, SC.tutorSpot.y);
        if (this.stepGuest(g, dt)) g.flip = false;
      } else if (g.state === "peakIn") {
        const s = SC.peakSlot(g.slot || 0);
        this.goTo(g, s.x, s.y);
        if (this.stepGuest(g, dt)) g.flip = false;
      }
    }
    const zt = peakN ? SC.peakZoom : 1;
    this.zoom = REDUCED ? zt : (this.zoom || 1) + (zt - (this.zoom || 1)) * Math.min(1, dt / 260);
    for (const g of this.guests) if (g.dead && g.reg) this.onRegLeave?.(g.reg.id);
    this.guests = this.guests.filter((g) => !g.dead);
    this.floats = this.floats.filter((f) => this.t - f.born < f.life);
    this.updateWeatherC(dt);
  };

  // сесть на стул / встать со стула
  P.sitDown = function (g, state) {
    g.state = state; g.moving = false; g.path = []; g.dest = null;
    g.x = g.seat.x; g.y = g.seat.floor; g.flip = g.seat.dir < 0;
  };
  P.standUp = function (g) {
    if (g.seat) { g.x = g.seat.at[0]; g.y = g.seat.at[1]; }
    g.state = "leave"; g.seat = null; g.dest = null; g.stay = 0;
  };

  // ---------- погода за окном ----------
  P.updateWeatherC = function (dt) {
    const wt = this.cfg.weather, g = this.glassRect || { x: 278, y: 123, w: 397, h: 239 };
    this.wx = this.wx || { rain: 0, snow: 0, streaks: [], drops: [], flakes: [], clouds: null, frames: 0, ft: 0, q: 1 };
    const w = this.wx, step = Math.min(1, dt / 2800); // смена погоды и времени суток — плавно, за ~3 секунды
    w.rain += Math.sign((wt === "rain" ? 1 : 0) - w.rain) * Math.min(step, Math.abs((wt === "rain" ? 1 : 0) - w.rain));
    w.snow += Math.sign((wt === "snow" ? 1 : 0) - w.snow) * Math.min(step, Math.abs((wt === "snow" ? 1 : 0) - w.snow));
    // качество: на слабом телефоне (кадр дольше 30 мс) частиц вдвое меньше
    w.ft += dt; w.frames++;
    if (w.frames >= 90) { const avg = w.ft / w.frames; w.q = avg > 30 ? 0.4 : avg > 22 ? 0.7 : 1; w.frames = 0; w.ft = 0; }
    if (REDUCED) { w.streaks.length = w.drops.length = w.flakes.length = 0; return; }
    const night = skyAt(this.hour).night, r = this.glassRect || g, dts = dt / 1000;
    const nStreak = Math.round(46 * w.q * w.rain), nDrop = Math.round(14 * w.q * w.rain), nFlake = Math.round(70 * w.q * w.snow);
    while (w.streaks.length < nStreak) w.streaks.push({ x: Math.random() * (r.w + 80), y: Math.random() * r.h, v: 300 + Math.random() * 160, l: 12 + Math.random() * 14 });
    w.streaks.length = Math.min(w.streaks.length, nStreak);
    for (const s of w.streaks) { s.y += s.v * dts; s.x -= s.v * dts * 0.22; if (s.y > r.h + 20 || s.x < -30) { s.y = -s.l; s.x = Math.random() * (r.w + 80); } }
    while (w.drops.length < nDrop) w.drops.push({ x: 10 + Math.random() * (r.w - 20), y: Math.random() * r.h * 0.6, rad: 2 + Math.random() * 2.6, v: 0, hold: Math.random() * 900, trail: [] });
    w.drops.length = Math.min(w.drops.length, nDrop);
    for (const d of w.drops) { // капля стоит, потом срывается и сползает с остановками
      d.hold -= dt;
      if (d.hold <= 0) { d.v = 60 + Math.random() * 70; d.hold = 700 + Math.random() * 1400; d.run = 160 + Math.random() * 260; }
      if (d.run > 0) { const m = d.v * dts; d.y += m; d.run -= m * 3; d.trail.push([d.x + Math.sin(d.y / 17) * 0.6, d.y]); if (d.trail.length > 14) d.trail.shift(); if (d.run <= 0) d.v = 0; }
      else if (d.trail.length) d.trail.shift();
      if (d.y > r.h + 6) { d.y = -4; d.x = 10 + Math.random() * (r.w - 20); d.trail.length = 0; d.rad = 2 + Math.random() * 2.6; }
    }
    while (w.flakes.length < nFlake) w.flakes.push({ x: Math.random() * r.w, y: Math.random() * r.h, v: 18 + Math.random() * 34, s: 1.1 + Math.random() * 2.6, ph: Math.random() * 6 });
    w.flakes.length = Math.min(w.flakes.length, nFlake);
    for (const f of w.flakes) { f.y += f.v * dts; f.x += Math.sin(this.t / 700 + f.ph) * 8 * dts; if (f.y > r.h + 4) { f.y = -4; f.x = Math.random() * r.w; } }
    void night;
  };

  // ---------- рисование ----------
  const _draw = P.draw;
  P.draw = function () {
    const S = this.sceneImgC();
    if (!S) {
      // стиль C выбран, но картинка ступени ещё грузится — не мигаем старой сценой, а ждём (если картинок нет совсем — старая сцена)
      if (this.cfg.style === "c" && Assets.state("scene_c_" + this.stageC()) === "load") { this.ctx.clearRect(0, 0, this.W, this.H); this.ctx.fillStyle = "#f6ece2"; this.ctx.fillRect(0, 0, this.W, this.H); return; }
      return _draw.call(this);
    }
    this.drawC(S);
  };

  // слой «вид из окна»: небо по часу, дождь/снег поверх, облака; рисуется ПОД картинкой ступени (стекло в ней прозрачное)
  P.drawWindowC = function (r, night) {
    const c = this.ctx, h = this.hour, w = this.wx || { rain: 0, snow: 0, streaks: [], drops: [], flakes: [] };
    const im = (k) => Assets.get(k);
    c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
    const put = (k, a) => { if (a <= 0.005) return false; const i = im(k); if (i) { c.globalAlpha = a; c.drawImage(i, r.x, r.y, r.w, r.h); c.globalAlpha = 1; } return !!i; }; // картинка грузится, только когда она нужна
    // небо: фон на случай, если картинок ещё нет — градиент суток в палитре C
    const sky = skyAt(h), g = c.createLinearGradient(0, r.y, 0, r.y + r.h);
    g.addColorStop(0, rgbStr(sky.top)); g.addColorStop(1, rgbStr(sky.bot)); c.fillStyle = g; c.fillRect(r.x, r.y, r.w, r.h);
    put("window_day", 1);
    put("window_evening", smooth(15.5, 18, h));
    put("window_night", smooth(19, 20.5, h));
    if (w.rain > 0.01) { put("window_rain", w.rain * (1 - 0.8 * night)); c.fillStyle = `rgba(22,32,64,${0.3 * w.rain * night})`; c.fillRect(r.x, r.y, r.w, r.h); }
    if (w.snow > 0.01) { put("window_snow", w.snow * (1 - 0.7 * night)); c.fillStyle = `rgba(30,40,80,${0.25 * w.snow * night})`; c.fillRect(r.x, r.y, r.w, r.h); }
    // облака плывут (тонкие, кремовые; ночью — синеватые)
    const cloudA = (0.5 - 0.2 * w.rain) * (1 - 0.55 * night), rgb = night > 0.5 ? "176,190,226" : w.rain > 0.5 ? "214,222,232" : "255,250,243";
    const drift = REDUCED ? 0 : this.t / 1000;
    for (const [k, sp, yy, sc] of [[0, 5, 0.17, 1], [1, 3.2, 0.32, 0.75], [2, 4.2, 0.1, 0.55]]) {
      const span = r.w + 220, x = r.x + ((k * 140 + drift * sp * 3.2) % span) - 110, y = r.y + r.h * yy, s = 46 * sc;
      c.fillStyle = `rgba(${rgb},${cloudA})`; c.beginPath();
      c.ellipse(x, y, s, s * 0.34, 0, 0, 7); c.ellipse(x - s * 0.5, y + s * 0.07, s * 0.55, s * 0.26, 0, 0, 7); c.ellipse(x + s * 0.55, y + s * 0.05, s * 0.6, s * 0.27, 0, 0, 7); c.ellipse(x + s * 0.1, y - s * 0.2, s * 0.5, s * 0.24, 0, 0, 7);
      c.fill();
    }
    // дождь: косые струи за стеклом и капли, стекающие по нему
    if (w.rain > 0.01) {
      c.lineCap = "round"; c.lineWidth = 1.6; c.strokeStyle = `rgba(226,238,252,${0.5 * w.rain})`;
      c.beginPath(); for (const s of w.streaks) { c.moveTo(r.x + s.x, r.y + s.y); c.lineTo(r.x + s.x - s.l * 0.22, r.y + s.y + s.l); } c.stroke();
      for (const d of w.drops) {
        if (d.trail.length > 1) { c.strokeStyle = `rgba(255,250,243,${0.22 * w.rain})`; c.lineWidth = d.rad * 0.5; c.beginPath(); d.trail.forEach(([x, y], i) => (i ? c.lineTo(r.x + x, r.y + y) : c.moveTo(r.x + x, r.y + y))); c.stroke(); }
        const X = r.x + d.x, Y = r.y + d.y;
        c.fillStyle = `rgba(255,250,243,${0.5 * w.rain})`; c.beginPath(); c.ellipse(X, Y, d.rad * 0.78, d.rad * 1.15, 0, 0, 7); c.fill();
        c.fillStyle = `rgba(255,255,255,${0.7 * w.rain})`; c.beginPath(); c.arc(X - d.rad * 0.25, Y - d.rad * 0.3, d.rad * 0.28, 0, 7); c.fill();
      }
    }
    if (w.snow > 0.01) {
      for (const f of w.flakes) { c.fillStyle = `rgba(255,250,243,${(0.55 + f.s * 0.12) * w.snow})`; c.beginPath(); c.arc(r.x + f.x, r.y + f.y, f.s, 0, 7); c.fill(); }
    }
    c.restore();
  };

  // перерисовать часть картинки ступени поверх бариста
  P.fgC = function (im, k, st) {
    const c = this.ctx;
    c.save(); c.beginPath(); SC.counter.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.clip();
    c.drawImage(im, 0, 0, SC.w, SC.h); c.restore();
    for (const [x0, y0, x1, y1] of [...SC.machines(st), SC.showcase]) { c.drawImage(im, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0); }
  };

  // Покраска стен: светлые «кремовые» пиксели верхней части картинки окрашиваются в цвет темы (маска считается один раз на пару ступень+тема)
  P.wallC = function (st, im) {
    const t = this.cfg.theme;
    if (!t || !t.id || t.id === "classic") return null;
    const key = st + ":" + t.id;
    this._walls = this._walls || {};
    if (key in this._walls) return this._walls[key];
    try {
      const W = im.naturalWidth, H = Math.round(im.naturalHeight * 0.64);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, W, H), p = d.data, [r, g, b] = hex2rgb(t.wall[1]);
      const lum = 0.3 * r + 0.59 * g + 0.11 * b, mix = lum < 100 ? 0.42 : 0.2; // тёмные цвета светлим сильнее — рисунок остаётся читаемым
      const tint = [r, g, b].map((v) => v + (255 - v) * mix);
      for (let i = 0; i < p.length; i += 4) {
        const wall = p[i + 3] > 200 && p[i] > 215 && p[i + 1] > 200 && p[i + 2] > 178 && p[i] - p[i + 2] < 62;
        if (!wall) { p[i + 3] = 0; continue; }
        const shade = (p[i] + p[i + 1] + p[i + 2]) / 720;
        p[i] = tint[0] * shade; p[i + 1] = tint[1] * shade; p[i + 2] = tint[2] * shade;
      }
      x.putImageData(d, 0, 0);
      return (this._walls[key] = { cv, h: H / im.naturalHeight * SC.h });
    } catch (_) { return (this._walls[key] = null); }
  };

  // Купленный декор: картинки на своих местах; редкий декор без картинки — значком на плашке над окном
  P.decorC = function (st) {
    const c = this.ctx, d = this.cfg.decor || {}, spots = SC.decor(st);
    for (const [id, [x, y, w]] of Object.entries(spots)) {
      if (!d[id]) continue;
      const img = Assets.get("decor_c_" + id);
      if (!img) { this.plaqueC((DECOR.find((v) => v.id === id) || {}).icon, x, y); continue; }
      const h = w * img.naturalHeight / img.naturalWidth;
      c.drawImage(img, x - w / 2, y - h / 2, w, h);
    }
    const extra = [...BEAN_DECOR, ...WEEK_DECOR, ...(typeof passDecorAll === "function" ? passDecorAll() : [])].filter((v) => d[v.id] && !spots[v.id]);
    extra.slice(0, 8).forEach((v, i) => this.plaqueC(v.icon, 308 + i * 48, 96));
  };
  P.plaqueC = function (icon, x, y) {
    if (!icon) return;
    const c = this.ctx;
    c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 2.4; c.beginPath(); c.arc(x, y, 21, 0, 7); c.fill(); c.stroke();
    c.font = "24px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#3a2619"; c.fillText(icon, x, y + 1);
    c.textAlign = "start"; c.textBaseline = "alphabetic";
  };

  P.drawC = function (S) {
    const c = this.ctx, cfg = this.cfg, st = S.st, im = S.im, k = im.naturalWidth / SC.w;
    if (!this.firstC) this.firstC = performance.now(); // для замера «первый кадр сцены» (мс от начала загрузки страницы)
    const sky = skyAt(this.hour), night = sky.night, h = this.hour;
    const eve = smooth(15.5, 18, h) * (1 - smooth(19, 20.5, h));
    c.clearRect(0, 0, this.W, this.H);
    const v = this.view();
    c.save(); c.scale(SC_K * v.z, SC_K * v.z); c.translate(-v.x, -v.y);
    const r = this.glassRect = this.glassOf(st, im);
    this.drawWindowC(r, night);
    c.drawImage(im, 0, 0, SC.w, SC.h);
    const wall = S.themed ? null : this.wallC(st, im);
    if (wall) c.drawImage(wall.cv, 0, 0, SC.w, wall.h);

    // бариста по пояс за стойкой — все нанятые (до четырёх)
    const nb = Math.min(4, Math.max(1, cfg.baristas)), xs = SC.baristaX(nb);
    for (let i = 0; i < nb; i++) {
      const img = Assets.get(SC.baristaKeys[i % SC.baristaKeys.length]);
      if (!img) continue;
      const hh = SC.baristaH, w = hh * img.naturalWidth / img.naturalHeight, vis = hh * SC.baristaWaist;
      const bob = REDUCED ? 0 : Math.sin(this.t / 420 + i * 1.7) * 1.4, sway = REDUCED ? 0 : Math.sin(this.t / 900 + i * 1.3) * 0.012;
      c.save(); c.translate(xs[i], SC.counterY); c.rotate(sway); if (i >= SC.baristaKeys.length) c.scale(-1, 1); c.drawImage(img, -w / 2, -vis + bob, w, hh); c.restore();
    }
    this.fgC(im, k, st);   // стойка, машины и витрина — поверх бариста
    this.decorC(st);

    // пар над кофемашинами и чашками
    if (!REDUCED && !cfg.broken) {
      const busy = this.guests.some((g) => g.state === "queue" || g.peakId);
      const spots = [...SC.steam]; if (st >= 2) spots.push(SC.steam2);
      for (const [sx, sy] of spots) for (let j = 0; j < 3; j++) {
        const ph = (this.t / (busy ? 1500 : 2300) + j / 3 + sx / 97) % 1;
        c.fillStyle = `rgba(255,250,243,${(busy ? 0.55 : 0.32) * Math.sin(ph * Math.PI)})`;
        c.beginPath(); c.arc(sx + Math.sin(this.t / 520 + j * 2 + sx) * 4 + (j - 1) * 4, sy - ph * 40, 3 + ph * 6, 0, 7); c.fill();
      }
    }

    // гости (по глубине)
    const gs = [];
    for (let i = 1; i <= ASSET_COUNTS.guests; i++) { // гости подгружаются по одному: следующий — когда готов предыдущий
      if (Assets.has("guest_" + i) && Assets.has(`guest_${i}_stand`)) gs.push(i); else break;
    }
    const sorted = this.guests.filter((g) => !g.hidden).sort((a, b) => a.y - b.y);
    for (const g of this.guests) if (g.hidden) g.sw = g.sh = 0;
    for (const g of sorted) this.personC(g, gs);
    // реплики не накладываются: видны две самые свежие и только если между ними есть место
    const talk = sorted.filter((g) => g.say && this.t < g.sayUntil).sort((a, b) => b.sayUntil - a.sayUntil), shown = [];
    for (const g of talk) { g.mute = shown.length > 1 || shown.some((o) => Math.abs(o.x - g.x) < 250); if (!g.mute) shown.push(g); }
    for (const g of sorted) this.bubbleC(g);
    if (this.queueMore > 0) { // остальная очередь
      const [x, y] = SC.more, text = "+" + this.queueMore;
      c.font = "800 34px Manrope, sans-serif"; const w = Math.max(66, c.measureText(text).width + 28);
      c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.roundRect(x - w / 2, y - 28, w, 52, 18); c.fill(); c.stroke();
      c.fillStyle = "#3a2619"; c.textAlign = "center"; c.fillText(text, x, y + 11); c.textAlign = "start";
    }

    // поломка кофемашины — предупреждающий знак
    if (cfg.broken) {
      const bob = Math.sin(this.t / 200) * 3; c.fillStyle = "#f0c766"; c.strokeStyle = "#3a2619"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(80, 205 + bob); c.lineTo(104, 248 + bob); c.lineTo(56, 248 + bob); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#3a2619"; c.font = "bold 26px Manrope, sans-serif"; c.textAlign = "center"; c.fillText("!", 80, 242 + bob); c.textAlign = "start";
    }

    this.lightC(r, night, eve, st);
    // всплывающие цифры: белые с обводкой 2px #3a2619
    c.textAlign = "center"; c.lineJoin = "round";
    for (const f of this.floats) {
      const kk = (this.t - f.born) / f.life, y = f.y - kk * 60;
      c.globalAlpha = 1 - kk * kk; c.font = "800 34px Manrope, sans-serif";
      c.lineWidth = 5; c.strokeStyle = "#3a2619"; c.strokeText(f.text, f.x, y);
      c.fillStyle = "#fff"; c.fillText(f.text, f.x, y); c.globalAlpha = 1;
    }
    c.textAlign = "start";
    c.restore();
  };

  // свет суток: тёплое утро, закат, ночь; лампы, неон и витрина светятся; тёплое пятно света из окна на полу
  P.lightC = function (r, night, eve, st) {
    const c = this.ctx, h = this.hour, W = SC.w, H = SC.h;
    const morning = 1 - smooth(8, 10.5, h);
    if (morning > 0.02) { c.fillStyle = `rgba(255,214,176,${0.08 * morning})`; c.fillRect(0, 0, W, H); }
    if (eve > 0.02) { c.fillStyle = `rgba(255,150,80,${0.11 * eve})`; c.fillRect(0, 0, W, H); }
    if (night > 0.02) { c.fillStyle = `rgba(28,24,84,${0.3 * night})`; c.fillRect(0, 0, W, H); }
    const warm = Math.max(eve, night), glow = 0.25 + 0.75 * night;
    const halo = (x, y, rad, rgb, a) => { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
    c.save(); c.globalCompositeOperation = "lighter";
    const flick = REDUCED ? 1 : 0.94 + 0.06 * Math.sin(this.t / 260);
    for (const [x, y] of SC.lamps) halo(x, y, 70, "255,196,110", (0.1 + 0.34 * warm) * glow * flick);
    if (st >= 3) halo(SC.neon[0], SC.neon[1], 120, "255,150,90", (0.1 + 0.3 * night) * flick);
    halo(500, 340, 60, "255,214,150", (0.06 + 0.22 * warm));
    if (this.cfg.decor?.neon) { const [x, y] = SC.decor(st).neon; halo(x, y, 80, "255,150,90", (0.14 + 0.32 * night) * flick); }
    // тёплое пятно света из окна на полу — на закате
    if (eve > 0.02) {
      c.save(); c.translate(r.x + r.w * 0.5, 480); c.scale(1, 0.26);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r.w * 0.55); g.addColorStop(0, `rgba(255,176,96,${0.3 * eve})`); g.addColorStop(1, "rgba(255,176,96,0)");
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r.w * 0.55, 0, 7); c.fill(); c.restore();
    }
    c.restore();
  };

  // ---------- гость стиля C ----------
  P.perspC = (y) => lerpN(0.8, 1, clamp01((y - SC.floor.y0) / (SC.floor.y1 - SC.floor.y0)));
  P.personC = function (g, sprites) {
    const c = this.ctx;
    if (g.spr == null && sprites.length) { // разные люди: берём картинку, которой ещё нет в зале
      const used = new Set(this.guests.map((o) => o.spr)), free = sprites.filter((n) => !used.has(n)), pool = free.length ? free : sprites;
      g.spr = pool[(Math.random() * pool.length) | 0];
    }
    if (!g.spr) return;
    if ((g.state === "sit" || g.state === "regSit") && g.seat && this.sitterC(g)) return;
    const walking = g.moving, p = walking ? ((g.walkT || 0) / (SC.stepMs * 2)) % 1 : 0;
    const key = `guest_${g.spr}${walking && p < 0.5 ? "" : "_stand"}`, img = Assets.get(key) || Assets.get(`guest_${g.spr}`);
    if (!img) return;
    const sc = this.perspC(Math.min(g.y, SC.floor.y1 + 10)), hh = SC.gh * sc, w = hh * img.naturalWidth / img.naturalHeight;
    const bob = walking && !REDUCED ? Math.abs(Math.sin(p * Math.PI * 2)) * 6.5 : 0;   // ≈2,4 px на экране
    const breath = !walking && !REDUCED ? 1 + 0.01 * Math.sin(this.t / 650 + g.phase) : 1;
    g.sw = w; g.sh = hh;
    // уходящего гостя можно уговорить — кольцо под ногами
    if (g.lost && this.cfg.interactive) {
      const q = (this.t % 700) / 700;
      c.strokeStyle = `rgba(201,111,74,${0.9 - q * 0.7})`; c.lineWidth = 4; c.beginPath(); c.ellipse(g.x, g.y, w * (0.32 + q * 0.2), w * (0.09 + q * 0.05), 0, 0, 7); c.stroke();
    }
    // мягкая овальная тень под ногами
    const sg = c.createRadialGradient(g.x, g.y, 0, g.x, g.y, w * 0.42);
    sg.addColorStop(0, "rgba(58,38,25,0.34)"); sg.addColorStop(1, "rgba(58,38,25,0)");
    c.save(); c.translate(g.x, g.y); c.scale(1, 0.24); c.translate(-g.x, -g.y); c.fillStyle = sg; c.beginPath(); c.arc(g.x, g.y, w * 0.42, 0, 7); c.fill(); c.restore();
    c.save(); c.translate(g.x, g.y - bob); c.scale((g.flip ? -1 : 1), breath); c.drawImage(img, -w / 2, -hh, w, hh);
    c.restore();
    // этап 41: напиток готовится — кольцо над головой первого в очереди
    if (g.makeP != null && g.state === "queue" && !g.cup) {
      const rx = g.x - w * 0.46, ry = g.y - hh * 0.62; // сбоку, у плеча: над головой бывает пузырь допродажи
      c.fillStyle = "rgba(255,250,243,0.92)"; c.strokeStyle = "#3a2619"; c.lineWidth = 3;
      c.beginPath(); c.arc(rx, ry, 20, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = "#c96f4a"; c.lineWidth = 6; c.lineCap = "round";
      c.beginPath(); c.arc(rx, ry, 13, -Math.PI / 2, -Math.PI / 2 + g.makeP * Math.PI * 2); c.stroke(); c.lineCap = "butt";
      c.fillStyle = "#3a2619"; c.beginPath(); c.arc(rx, ry + 2, 4, 0, 7); c.fill();
    }
    // кофе в руке: небольшая чашка (рисуется кодом в палитре C)
    if (g.cup) {
      const cx = g.x + (g.flip ? -w * 0.3 : w * 0.3), cy = g.y - hh * 0.46 - bob;
      c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(cx - 9, cy - 14); c.lineTo(cx + 9, cy - 14); c.lineTo(cx + 6, cy + 8); c.lineTo(cx - 6, cy + 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#c96f4a"; c.fillRect(cx - 8, cy - 8, 16, 7);
    }
  };

  // сидящий гость: низ бёдер — на сиденье стула сцены; нет картинки — стоит рядом, как раньше
  P.sitterC = function (g) {
    const img = Assets.get(`guest_${g.spr}_sit`);
    if (!img) return false;
    const c = this.ctx, s = g.seat, hh = SC.gh * this.perspC(s.floor) * SC.sitH, w = hh * img.naturalWidth / img.naturalHeight;
    const [ax, ay] = SC.sitAnchor, breath = REDUCED ? 1 : 1 + 0.007 * Math.sin(this.t / 700 + g.phase);
    g.sw = w; g.sh = g.y - (s.sit - hh * ay); // для пузырей и касаний
    c.save(); c.translate(s.x, s.sit); c.scale(s.dir, breath); c.drawImage(img, -w * ax, -hh * ay, w, hh); c.restore();
    if (!REDUCED) { // пар над стаканом
      const cx = s.x + s.dir * w * (0.8 - ax), cy = s.sit - hh * (ay - 0.37);
      for (let j = 0; j < 2; j++) {
        const ph = (this.t / 1700 + j / 2 + g.phase) % 1;
        c.fillStyle = `rgba(255,250,243,${0.7 * Math.sin(ph * Math.PI)})`;
        c.beginPath(); c.arc(cx + Math.sin(this.t / 360 + j * 3) * 3, cy - ph * 24, 2.5 + ph * 3.5, 0, 7); c.fill();
      }
    }
    return true;
  };

  // пузырь над головой: заказ часа пик, допродажа, постоянный гость, реплика
  P.bubbleC = function (g) {
    const c = this.ctx;
    if (!g.sh) return;
    const top = g.y - g.sh - 14 - (g.moving ? 4 : 0);
    const bubble = (cx, cy, rad, fill) => {
      c.fillStyle = fill; c.strokeStyle = "#3a2619"; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, rad, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(cx - 7, cy + rad - 3); c.lineTo(cx, cy + rad + 10); c.lineTo(cx + 7, cy + rad - 3); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = fill; c.fillRect(cx - 6, cy + rad - 5, 12, 5);
    };
    const drinkIcon = (id, cx, cy, s) => {
      const key = id === "cappuccino" ? "st_c_drink" : "drink_" + id, img = Assets.get(key);
      if (img) { const a = img.naturalWidth / img.naturalHeight, w = a >= 1 ? s : s * a, hh = a >= 1 ? s / a : s; c.drawImage(img, cx - w / 2, cy - hh / 2, w, hh); return; }
      c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, s / 2, 0, 7); c.fill(); c.stroke();
      c.fillStyle = "#c96f4a"; c.fillRect(cx - s * 0.2, cy - s * 0.12, s * 0.4, s * 0.3);
    };
    if (g.peakRef && g.state === "peakIn") {
      // пока гость идёт от двери, пузырь маленький и не накрывает чужие
      const spot = SC.peakSlot(g.slot || 0);
      if (Math.hypot(g.x - spot.x, g.y - spot.y) > 70) { bubble(g.x, top - 20, 22, PEAK_COLOR[g.peakRef.order] || "#f0c766"); return; }
      const pk = g.peakRef, left = Math.max(0, Math.min(1, pk.left / pk.patience)), rad = 66, cy = SC.peakSlot(g.slot || 0).y - SC.gh - 70 - (g.slot === 1 ? 74 : 0);
      const ring = pk.kind?.id === "vip" ? "#e0a93a" : pk.kind?.id === "critic" ? "#c96f4a" : left < 0.3 ? "#c96f4a" : "#6f9a73";
      c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.arc(g.x, cy, rad, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = ring; c.lineWidth = 8; c.lineCap = "round"; c.beginPath(); c.arc(g.x, cy, rad - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); c.stroke();
      drinkIcon(pk.order, g.x, cy - 3, 96);
      const name = (typeof PEAK_SHORT !== "undefined" && PEAK_SHORT[pk.order]) || peakIcon(pk.order)?.name || "";
      c.font = "800 28px Manrope, sans-serif"; const w = c.measureText(name).width + 18, x = Math.max(w / 2 + 3, g.x), y = cy + rad - 8;
      c.fillStyle = PEAK_COLOR[pk.order] || "#f0c766"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.roundRect(x - w / 2, y, w, 38, 14); c.fill(); c.stroke();
      c.fillStyle = "#3a2619"; c.textAlign = "center"; c.fillText(name, x, y + 29); c.textAlign = "start";
      if (g.emo && this.t < g.emoUntil) this.emoteC(g.emo, g.x + rad - 4, cy - rad + 8, 22);
      return;
    }
    if (g.tutor && g.state === "tutorIn") { // «налей мне капучино»: пузырь и кольцо-приглашение под ногами
      const q = (this.t % 900) / 900, cy = top - 46 + Math.sin(this.t / 260) * 4;
      c.strokeStyle = `rgba(201,111,74,${0.95 - q * 0.75})`; c.lineWidth = 5; c.beginPath(); c.ellipse(g.x, g.y, g.sw * (0.36 + q * 0.34), g.sw * (0.1 + q * 0.09), 0, 0, 7); c.stroke();
      bubble(g.x, cy, 52, "#fffaf3");
      drinkIcon("cappuccino", g.x, cy, 70);
      return;
    }
    const saying = g.say && this.t < g.sayUntil;
    if (g.upsell && !saying) { // «предложи выпечку» — тот же значок, что и в подсказке
      const p = 1 + Math.sin(this.t / 160) * 0.07; c.save(); c.translate(g.x, top - 30); c.scale(p, p); bubble(0, 0, 36, "#f0c766");
      this.iconC("ui_bubble_pastry", "🥐", 0, 0, 56); c.restore();
    }
    if (g.emo && this.t < g.emoUntil && !saying) this.emoteC(g.emo, g.x, top - 24 + Math.sin(this.t / 220) * 2, g.emo === "angry" ? 36 : 22);
    if (g.reg && !g.regDone && !(g.say && this.t < g.sayUntil)) {
      const p = 1 + Math.sin(this.t / 180) * 0.08; c.save(); c.translate(g.x, top - 22 + Math.sin(this.t / 300) * 3); c.scale(p, p); bubble(0, 0, 28, "#f0c766");
      c.fillStyle = "#3a2619"; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 6.5 : 15; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + 1); }
      c.closePath(); c.fill(); c.restore();
    }
    if (saying && !g.mute) {
      const v = this.view(), x0 = Math.max(0, v.x), x1 = Math.min(SC.w, v.x + this.W / (SC_K * v.z)); // видимая часть кадра
      c.font = "700 21px Manrope, sans-serif"; const w = c.measureText(g.say).width + 24, x = Math.max(x0 + w / 2 + 4, Math.min(x1 - w / 2 - 4, g.x)), y = top - 14;
      c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.roundRect(x - w / 2, y - 34, w, 40, 12); c.fill(); c.stroke();
      c.fillStyle = "#3a2619"; c.textAlign = "center"; c.fillText(g.say, x, y - 6); c.textAlign = "start";
    }
  };

  P.iconC = function (key, fallback, x, y, size) {
    const c = this.ctx, img = Assets.get(key);
    if (img) { const a = img.naturalWidth / img.naturalHeight, w = a >= 1 ? size : size * a, h = a >= 1 ? size / a : size; c.drawImage(img, x - w / 2, y - h / 2, w, h); return; }
    c.font = Math.round(size * 0.7) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#3a2619"; c.fillText(fallback, x, y); c.textAlign = "start"; c.textBaseline = "alphabetic";
  };
  // эмоция над головой: злое лицо в пузыре или сердечко
  P.emoteC = function (kind, x, y, r) {
    const c = this.ctx;
    if (kind === "angry") { c.fillStyle = "#fffaf3"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); this.iconC("ui_bubble_angry", "😤", x, y, r * 1.6); return; }
    const s = r * 0.8;
    c.fillStyle = "#e8685a"; c.strokeStyle = "#3a2619"; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + s);
    c.bezierCurveTo(x - s * 1.7, y - s * 0.1, x - s * 0.8, y - s * 1.5, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.8, y - s * 1.5, x + s * 1.7, y - s * 0.1, x, y + s); c.closePath(); c.fill(); c.stroke();
  };

  // ---------- касание ----------
  const _tap = P.tap;
  P.tap = function (e) {
    if (!this.isC()) return _tap.call(this, e);
    const r = this.canvas.getBoundingClientRect(), k = this.scale * SC_K;
    const v = this.view(), x = (e.clientX - r.left) / (k * v.z) + v.x, y = (e.clientY - r.top) / (k * v.z) + v.y;
    const hit = (g, pad = 0) => g.sw && Math.abs(g.x - x) < g.sw * 0.5 + pad && y > g.y - g.sh - pad && y < g.y + 12;
    if (this.cfg.interactive) {
      // первый гость: попасть легко — по нему самому или по пузырю над головой
      const first = this.guests.find((g) => g.tutor && g.sw && Math.abs(g.x - x) < g.sw * 0.5 + 50 && y > g.y - g.sh - 130 && y < g.y + 40);
      if (first) { this.onFirst?.(); return; }
      const star = this.guests.find((g) => g.reg && !g.regDone && hit(g, 30));
      if (star) { this.onRegular?.(star.reg.id); return; }
      const lost = this.guests.find((g) => g.lost && hit(g, 12));
      if (lost) {
        lost.lost = false; lost.state = "enter"; lost.value = this.cfg.price; lost.dest = null;
        lost.say = ["Ладно, подожду!", "Ну раз так…", "Уговорили"][(Math.random() * 3) | 0]; lost.sayUntil = this.t + 1500;
        this.emote(lost, "heart");
        this.floatText("Остался!", lost.x, lost.y - lost.sh - 40);
        this.onSave?.(lost.group || 1);
        return;
      }
      const up = this.guests.find((g) => g.upsell && hit(g, 14));
      if (up) { up.upsell = false; this.emote(up, "heart"); up.say = "Давайте!"; up.sayUntil = this.t + 1200; this.onUpsell?.(up.group || 1); return; }
    }
    const g = this.guests.find((gg) => !gg.peakId && hit(gg, 6));
    const lines = ["Вкусно!", "Можно овсяное?", "Wi-Fi есть?", "Ещё один, пожалуйста", "Отличное место", "Долго…", "Флэт уайт!"];
    if (g && !(g.say && this.t < g.sayUntil)) { g.say = lines[(Math.random() * lines.length) | 0]; g.sayUntil = this.t + 1600; }
  };
})();
