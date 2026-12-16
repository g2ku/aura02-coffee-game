// ============================================================
//  Aura02 Coffee — живая 2D-сцена кофейни (canvas)
//  Гости заходят, стоят в очереди, забирают кофе, садятся или уходят.
// ============================================================

// ---------- Время суток за окном (этап 6) ----------
// Ключевые кадры по часам игрового дня (8:00 — открытие, 21:00 — ночь): цвета неба сверху/снизу и «ночность» 0…1.
const TOD = [
  [6,    "#b9c8e8", "#f7d9c4", 0.00],
  [8,    "#9fc4e8", "#f7dcc0", 0.00],
  [11,   "#6fb7ff", "#bfe3ff", 0.00],
  [15.5, "#6fb7ff", "#cfe6ff", 0.00],
  [17.5, "#e8905a", "#f6c27a", 0.10],
  [19,   "#4a4a86", "#d9774f", 0.45],
  [20.5, "#141a38", "#2a3566", 0.95],
  [24,   "#0e1230", "#1c2550", 1.00],
];
const hex2rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgbStr = (a, al = 1) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function skyAt(h) {
  let i = 0;
  while (i < TOD.length - 2 && h > TOD[i + 1][0]) i++;
  const a = TOD[i], b = TOD[i + 1], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  return { top: mixRgb(hex2rgb(a[1]), hex2rgb(b[1]), t), bot: mixRgb(hex2rgb(a[2]), hex2rgb(b[2]), t), night: a[3] + (b[3] - a[3]) * t };
}

// Этап 41: сколько мс сцены бариста готовит одну чашку (делится на число бариста, но не быстрее SERVE_MIN_MS)
const SERVE_MS = 2600, SERVE_MIN_MS = 1000;
class CafeScene {
  constructor() {
    this.W = 360; this.H = 220;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "scene";
    this.ctx = this.canvas.getContext("2d");
    this.guests = [];
    this.floats = [];
    this.drops = [];
    this.pending = [];      // запланированные появления гостей
    this.cfg = { baristas: 1, machines: 1, pastry: false, plants: 0, weather: "cloud", price: 1200, broken: false, lights: false, terrace: false,
      theme: { wall: ["#3a2619", "#4a3122"], floor: "#6b4630", brick: 0.03 }, decor: {}, event: "", level: 1, hour: 12 };
    this.hour = 12;          // текущий «час» за окном, плавно подтягивается к cfg.hour
    this.bgKey = ""; this.bgCanvas = null;
    this.cat = { x: 178, y: 150, blink: 0, say: "", sayUntil: 0 };
    this.tables = this.makeTables(1);
    this.t = 0;
    this.idleRate = 0;
    this.nextIdle = 0;
    this.servingUntil = 0;
    this.last = performance.now();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.canvas.addEventListener("click", (e) => this.tap(e));
    requestAnimationFrame((ts) => this.loop(ts));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.min(448, (this.canvas.parentElement?.clientWidth || window.innerWidth - 32));
    this.scale = cssW / this.W;
    this.canvas.style.width = cssW + "px";
    this.canvas.style.height = this.H * this.scale + "px";
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(this.H * this.scale * dpr);
    this.ctx.setTransform(this.scale * dpr, 0, 0, this.scale * dpr, 0, 0);
  }

  attach(slot) {
    if (!slot) return;
    slot.appendChild(this.canvas);
    this.resize();
  }

  // Столики растут вместе с уровнем кофейни: 3 → 4 (ур. 5) → 5 (ур. 12). Объекты сохраняем, чтобы сидящие гости не «теряли» стол.
  makeTables(level) {
    const T = [{ x: 212, y: 196 }, { x: 262, y: 196 }, { x: 300, y: 158 }];
    if (level >= 5) T.push({ x: 162, y: 208 });
    if (level >= 12) T.push({ x: 316, y: 206 });
    return T.map((t) => (this.tables || []).find((o) => o.x === t.x && o.y === t.y) || t);
  }

  configure(cfg) {
    Object.assign(this.cfg, cfg);
    const lv = this.cfg.level || 1;
    if (!this.tables || this.tables.length !== this.makeTables(lv).length) this.tables = this.makeTables(lv);
    if (cfg.hour != null && this.firstHour == null) { this.hour = cfg.hour; this.firstHour = 1; }
  }

  clear() { this.guests = []; this.pending = []; this.floats = []; }

  // Гости за отрезок времени: served — купят, lost — развернутся у двери
  spawn(served, lost, spreadMs, revenue = 0) {
    // этап 41: чашка готовится заметное время (SERVE_MS на одного бариста), без выдачи «за полсекунды».
    // На сцене столько гостей, сколько бариста реально успеют за отрезок; каждый человечек — группа настоящих гостей.
    const gap = Math.max(SERVE_MIN_MS, SERVE_MS / Math.max(1, this.cfg.baristas));
    const shownServed = served > 0 ? Math.min(served, 5, Math.max(1, Math.floor(spreadMs / gap))) : 0;
    const shownLost = Math.min(lost, 3);
    const now = this.t;
    this.serviceMs = gap;
    const servedGroup = Math.max(1, Math.round(served / Math.max(1, shownServed)));
    for (let i = 0; i < shownServed; i++) this.pending.push({ at: now + Math.random() * spreadMs, lost: false, group: servedGroup, value: revenue ? revenue / shownServed : this.cfg.price });
    // один ушедший человечек на сцене = группа реальных гостей, чтобы вместе они давали ровно lost
    for (let i = 0; i < shownLost; i++) {
      const group = Math.floor(lost / shownLost) + (i < lost % shownLost ? 1 : 0);
      this.pending.push({ at: now + Math.random() * spreadMs, lost: true, group });
    }
    this.pending.sort((a, b) => a.at - b.at);
  }

  // Кофейня закрылась: новые не входят, очередь расходится, сидящие допивают и уходят. Постоянного гостя с ⭐ не выгоняем
  closeDay() {
    this.pending = []; this.idleRate = 0;
    for (const g of this.guests) {
      g.upsell = false; g.lost = false;
      if (g.reg || g.tutor) continue;
      if (["enter", "queue", "peek", "angry"].includes(g.state)) { g.state = "leave"; g.dest = null; }
      else if (g.state === "sit") g.timer = Math.min(g.timer, 1500 + Math.random() * 2500);
      else if (g.state === "toTable") g.stay = 1500;
    }
  }

  // Постоянный гость с ⭐: заходит, садится за столик и ждёт тапа (linger мс)
  addRegular(id, icon, linger = 8000) {
    const g = this.addGuest(false, 0, 1);
    g.reg = { id, icon }; g.upsell = false; g.state = "regIn"; g.timer = linger; g.speed = 70;
    return g;
  }
  hasReg() { return this.guests.some((g) => g.reg); }
  // Ответил на вопрос: гость благодарит и вскоре уходит
  regFinish(id, ok) {
    const g = this.guests.find((x) => x.reg?.id === id);
    if (!g) return;
    g.regDone = true; g.timer = 1800; g.say = ok ? "Спасибо! ❤" : "Ну ладно…"; g.sayUntil = this.t + 1800;
    this.floatText(ok ? "❤" : "☕", g.x - 3, g.y - 46, ok ? "#ef8a7a" : "#f6ece2");
  }

  idle(perMinute) { this.idleRate = perMinute; this.nextIdle = this.t + 800; }

  floatText(text, x = 120, y = 70, color = "#f0c766") {
    this.floats.push({ text, x, y, color, life: 1600, born: this.t });
  }

  tap(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / this.scale, y = (e.clientY - r.top) / this.scale;
    // нажатие на гостя — он что-нибудь скажет
    if (this.cfg.decor.cat && Math.abs(x - this.cat.x) < 14 && y > this.cat.y - 20 && y < this.cat.y + 4) {
      const lines = ["Мяу!", "Мррр...", "Мяу? 🐟", "*мурчит*"];
      this.cat.say = lines[(Math.random() * lines.length) | 0]; this.cat.sayUntil = this.t + 1400;
      this.floatText("❤", this.cat.x - 3, this.cat.y - 22, "#ef8a7a");
      this.onCat?.();
      return;
    }
    const hit = (g, r) => Math.abs(g.x - x) < r && y > g.y - 38 && y < g.y + 6;
    // работа за стойкой: уговорить уходящего гостя остаться
    if (this.cfg.interactive) {
      const star = this.guests.find((g) => g.reg && !g.regDone && Math.abs(g.x - x) < 17 && y > g.y - 58 && y < g.y + 6);
      if (star) { this.onRegular?.(star.reg.id); return; }
      const lost = this.guests.find((g) => g.lost && g.x < 362 && hit(g, 15));
      if (lost) {
        lost.lost = false; lost.state = "enter"; lost.value = this.cfg.price;
        lost.say = ["Ладно, подожду!", "Ну раз так…", "Уговорили ☕"][(Math.random() * 3) | 0]; lost.sayUntil = this.t + 1500;
        this.floatText("🙌", lost.x - 4, lost.y - 40, "#8fd18a");
        this.onSave?.(lost.group || 1);
        return;
      }
      const up = this.guests.find((g) => g.upsell && hit(g, 13));
      if (up) {
        up.upsell = false; up.say = "Давайте!"; up.sayUntil = this.t + 1200;
        this.floatText(this.cfg.upsellIcon || "🥐", up.x - 5, up.y - 40, "#f0c766");
        this.onUpsell?.(up.group || 1);
        return;
      }
    }
    const g = this.guests.find((g) => hit(g, 10));
    const lines = ["Вкусно!", "Можно овсяное?", "Wi-Fi есть?", "☕❤️", "Ещё один, пожалуйста", "Отличное место", "Долго...", "Флэт уайт!"];
    if (g) { g.say = lines[(Math.random() * lines.length) | 0]; g.sayUntil = this.t + 1600; }
    else this.floatText("☕", x, y, "#f6ece2");
  }

  // ---------- логика ----------
  queueSlot(i) { return { x: 152 + i * 17, y: 176 }; }

  addGuest(lost, value, group = 1) {
    const skins = ["#f1c7a5", "#d9a37c", "#a8714a", "#7a4b2c", "#f5d3b8"];
    const shirts = ["#5b8bd9", "#d96a5b", "#6bb38a", "#c9a24b", "#9a6bd9", "#e0e0e0", "#3c3c46", "#d9739e"];
    const hairs = ["#2a1a10", "#5a3a20", "#c9a06a", "#1a1a1a", "#8a4a2a", "#d9d9d9"];
    this.guests.push({
      x: 352, y: 176, state: lost ? "peek" : "enter", lost, value, group,
      upsell: !lost && this.cfg.interactive && Math.random() < (this.cfg.upsell || 0),
      skin: skins[(Math.random() * skins.length) | 0], shirt: shirts[(Math.random() * shirts.length) | 0],
      hair: hairs[(Math.random() * hairs.length) | 0], long: Math.random() < 0.45,
      speed: 85 + Math.random() * 35, phase: Math.random() * 6, timer: 0, cup: false, flip: true,
      spr: null,   // номер картинки гостя (guest_N), выбирается при отрисовке, когда картинки загружены
    });
    this.onEnter?.();
    return this.guests[this.guests.length - 1];
  }

  update(dt) {
    // час за окном плавно движется к целевому (в дне — по часам игры, на главной — по настоящим часам)
    const dh = (this.cfg.hour ?? 12) - this.hour;
    this.hour += Math.abs(dh) < 0.01 ? dh : dh * Math.min(1, dt / 700);
    while (this.pending.length && this.pending[0].at <= this.t) {
      const p = this.pending.shift();
      this.addGuest(p.lost, p.value, p.group);
    }
    if (this.idleRate && this.t >= this.nextIdle) {
      if (this.guests.length < 6) this.addGuest(false, this.cfg.price);
      this.nextIdle = this.t + 60000 / this.idleRate * (0.5 + Math.random());
    }

    const queue = this.guests.filter((g) => g.state === "queue" || g.state === "enter");
    const service = (this.serviceMs || Math.max(SERVE_MIN_MS, SERVE_MS / Math.max(1, this.cfg.baristas))) * (this.cfg.broken ? 2 : 1);
    const tables = this.tables;

    queue.forEach((g, i) => {
      const slot = this.queueSlot(i);
      g.tx = slot.x; g.ty = slot.y;
    });

    for (const g of this.guests) {
      g.phase += dt * 0.012;
      const move = (tx, ty) => {
        const dx = tx - g.x, dy = ty - g.y, d = Math.hypot(dx, dy);
        if (d < 1) { g.x = tx; g.y = ty; g.moving = false; return true; }
        const step = Math.min(d, g.speed * dt / 1000);
        g.x += dx / d * step; g.y += dy / d * step; g.moving = true; g.flip = dx < 0;
        return false;
      };
      if (g.state === "enter") {
        if (move(g.tx, g.ty)) g.state = "queue";
      } else if (g.state === "queue") {
        move(g.tx, g.ty);
        const first = queue[0] === g;
        if (first && !g.moving) {
          g.timer += dt;
          if (g.timer > service) {
            g.cup = true; g.timer = 0; g.upsell = false;
            this.onServe?.();
            this.floatText("+" + Math.round(g.value || this.cfg.price).toLocaleString("ru-RU").replace(/,/g, " ") + " ₸", 124, 120);
            const free = tables.find((t) => !this.guests.some((o) => o.table === t));
            if (free && Math.random() < 0.55) { g.state = "toTable"; g.table = free; }
            else g.state = "leave";
          }
        }
      } else if (g.state === "toTable") {
        if (!g.table) { g.state = "leave"; continue; }
        if (move(g.table.x, g.table.y)) { g.state = "sit"; g.timer = 3000 + Math.random() * 5000; }
      } else if (g.state === "sit") {
        if (!g.table) { g.state = "leave"; continue; }
        g.timer -= dt; g.flip = g.table.x > 240;
        if (g.timer <= 0) { g.state = "leave"; g.table = null; }
      } else if (g.state === "leave") {
        if (move(372, 176)) g.dead = true;
      } else if (g.state === "regIn") {
        if (!g.table) g.table = tables.find((t) => !this.guests.some((o) => o !== g && o.table === t)) || tables[1];
        if (move(g.table.x, g.table.y)) g.state = "regSit";
      } else if (g.state === "regSit") {
        if (!g.table) { g.state = "leave"; continue; }
        g.flip = g.table.x > 240;
        if (g.regDone || !this.cfg.regHold) g.timer -= dt; // пока открыт диалог — гость ждёт
        if (g.timer <= 0) { g.state = "leave"; g.table = null; }
      } else if (g.state === "peek") {
        if (move(318, 176)) { g.state = "angry"; g.timer = this.cfg.interactive ? 1500 : 900; g.say = "😤"; g.sayUntil = this.t + g.timer + 900; }
      } else if (g.state === "angry") {
        g.timer -= dt;
        if (g.timer <= 0) g.state = "leave";
      }
    }
    for (const g of this.guests) if (g.dead && g.reg) this.onRegLeave?.(g.reg.id);
    this.guests = this.guests.filter((g) => !g.dead);
    this.floats = this.floats.filter((f) => this.t - f.born < f.life);

    // дождь
    if (this.cfg.weather === "rain") {
      for (let i = 0; i < 3; i++) this.drops.push({ x: 166 + Math.random() * 110, y: 40, v: 160 + Math.random() * 80 });
    }
    if (this.cfg.weather === "snow" && Math.random() < 0.5) {
      this.drops.push({ x: 166 + Math.random() * 110, y: 34, v: 18 + Math.random() * 14, snow: true, ph: Math.random() * 6 });
    }
    this.drops = this.drops.filter((d) => { d.y += d.v * dt / 1000; if (d.snow) d.x += Math.sin(this.t / 400 + d.ph) * 0.15; return d.y < 124; });
  }

  // ---------- рисование ----------
  // Картинка-слот: рисуем PNG, если он загружен, иначе возвращаем false (и вызывающий рисует по-старому).
  // Размер по высоте h (ширина — по пропорциям файла), якорь — низ по центру.
  spr(key, x, yBottom, h, flip = false, extra) {
    const im = Assets.get(key);
    if (!im) return false;
    const c = this.ctx, w = h * im.naturalWidth / im.naturalHeight;
    if (!flip && !extra) { c.drawImage(im, x - w / 2, yBottom - h, w, h); return true; }
    c.save(); c.translate(x, yBottom);
    if (extra?.rot) c.rotate(extra.rot);
    if (extra?.sy) c.scale(1, extra.sy);
    if (flip) c.scale(-1, 1);
    c.drawImage(im, -w / 2, -h, w, h);
    c.restore();
    return true;
  }
  // Номера загруженных картинок вида prefix_N (бариста, гости)
  loadedSprites(prefix, n) {
    const out = [];
    for (let i = 1; i <= n; i++) if (Assets.has(prefix + i)) out.push(i);
    return out;
  }

  // Этап 18: стиль A/B/C. Возвращает { def, im }, когда стиль выбран и картинка сцены уже загружена; иначе null (рисуем как раньше).
  styled() {
    const id = this.cfg.style;
    if (!id) return null;
    const def = VIS_STYLES.find((v) => v.id === id), im = def && Assets.get(`st_${id}_scene`);
    return im ? { def, im } : null;
  }
  // Фон-сцена стиля: «cover» по размеру сцены, берём ту часть картинки, где стойка (focus)
  drawStyleBg(S) {
    const W = this.W, H = this.H, im = S.im, key = `style|${S.def.id}|${this.canvas.width}`;
    if (key !== this.bgKey || !this.bgCanvas) {
      const off = this.bgCanvas || document.createElement("canvas");
      off.width = this.canvas.width; off.height = this.canvas.height;
      const o = off.getContext("2d"), k = this.canvas.width / W;
      o.setTransform(k, 0, 0, k, 0, 0);
      const r = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
      o.drawImage(im, -(w - W) * (S.def.focus ?? 0.5), -(h - H) * 0.5, w, h);
      this.bgCanvas = off; this.bgKey = key;
    }
    const c = this.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bgCanvas, 0, 0); c.restore();
  }
  // Бариста стиля: стоит у стойки, дышит и покачивается
  styleBarista(S, i) {
    const b = S.def.barista, bob = Math.sin(this.t / 250 + i) * 0.6, sway = Math.sin(this.t / 700 + i * 1.3) * 0.03;
    // clip — линия, ниже которой спрайт не рисуется: бариста «за стойкой» без отдельного слоя передней панели (его даст этап 19б)
    const c = this.ctx; if (b.clip) { c.save(); c.beginPath(); c.rect(0, 0, this.W, b.clip); c.clip(); }
    const ok = this.spr(`st_${S.def.id}_barista`, b.x + i * 30, b.y + bob, b.h, false, { rot: sway });
    if (b.clip) c.restore();
    return ok;
  }

  // Статичный фон (стена, кирпичики, пол) кладём в offscreen — не перерисовываем 150 прямоугольников каждый кадр
  drawBackground() {
    const c = this.ctx, W = this.W, H = this.H, th = this.cfg.theme;
    const im = Assets.get("bg_" + th.id);
    const key = `${th.id}|${th.wall[0]}|${th.floor}|${th.brick}|${im ? 1 : 0}|${this.canvas.width}`;
    if (key !== this.bgKey || !this.bgCanvas) {
      const off = this.bgCanvas || document.createElement("canvas");
      off.width = this.canvas.width; off.height = this.canvas.height;
      const o = off.getContext("2d"), k = this.canvas.width / W;
      o.setTransform(k, 0, 0, k, 0, 0);
      if (im) { // готовый фон из Gemini: «cover» по размеру сцены
        const r = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
        o.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
      } else {
        const wall = o.createLinearGradient(0, 0, 0, 150);
        wall.addColorStop(0, th.wall[0]); wall.addColorStop(1, th.wall[1]);
        o.fillStyle = wall; o.fillRect(0, 0, W, 150);
        o.fillStyle = `rgba(${th.brick > 0.04 ? "0,0,0" : "255,255,255"},${th.brick})`;
        for (let y = 8; y < 140; y += 14) for (let x = (y / 14) % 2 ? 0 : 12; x < W; x += 24) o.fillRect(x, y, 20, 10);
        o.fillStyle = th.floor; o.fillRect(0, 150, W, H - 150);
        o.fillStyle = "rgba(0,0,0,0.12)";
        for (let x = 0; x < W; x += 30) o.fillRect(x, 150, 1, H - 150);
        o.fillStyle = "rgba(0,0,0,0.25)"; o.fillRect(0, 150, W, 3);
      }
      this.bgCanvas = off; this.bgKey = key;
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bgCanvas, 0, 0); c.restore();
  }

  draw() {
    const c = this.ctx, W = this.W, H = this.H, cfg = this.cfg, lv = cfg.level || 1;
    c.clearRect(0, 0, W, H);
    const sky = skyAt(this.hour), night = sky.night;       // night: 0 — день … 1 — глубокая ночь
    const glow = 0.3 + 0.7 * night;                          // сила свечения ламп, неона и гирлянд

    const S = this.styled();   // стиль A/B/C: сцена целиком из картинки, мебель и окно не рисуем
    if (S) this.drawStyleBg(S); else this.drawBackground();

    // окно
    if (!S) {
      this.drawWindow(166, 34, 110, 90, sky);
      this.drawDecor();
      this.drawCosm();
      this.drawSeason(false);
    }

    // гирлянда (с лёгким мерцанием лампочек)
    const garland = !S && (cfg.lights || lv >= 20);
    if (garland) {
      c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, 14); c.quadraticCurveTo(W / 2, 34, W, 14); c.stroke();
      for (let i = 0; i < 14; i++) {
        const x = 12 + i * 25.5, y = 14 + Math.sin(i / 13 * Math.PI) * 10;
        const tw = Math.sin(this.t / 300 + i * 1.7) * 0.5 + 0.5;
        c.fillStyle = `hsla(${40 + (i % 3) * 10},90%,${55 + tw * 22}%,0.95)`;
        c.beginPath(); c.arc(x, y + 3, 2.4, 0, 7); c.fill();
      }
    }

    if (!S) {
    // дверь
    c.fillStyle = "#2a1b12"; c.fillRect(312, 70, 40, 82);
    c.fillStyle = night > 0.5 ? "rgba(255,200,120,0.28)" : "rgba(170,210,255,0.25)"; c.fillRect(318, 78, 28, 40);
    c.fillStyle = "#d4a373"; c.fillRect(342, 112, 3, 8);
    c.fillStyle = "#f0c766"; c.font = "bold 7px Manrope, sans-serif"; c.fillText("OPEN", 322, 132);

    // меню-доска
    c.fillStyle = "#1d1d1d"; this.round(16, 18, 118, 46, 4); c.fill();
    c.strokeStyle = "#8a5a3a"; c.lineWidth = 3; this.round(16, 18, 118, 46, 4); c.stroke();
    c.fillStyle = "#f6ece2"; c.font = "bold 11px Unbounded, sans-serif"; c.fillText("AURA02", 28, 36);
    c.font = "7px Manrope, sans-serif"; c.fillStyle = "#cbb";
    c.fillText("эспрессо · капучино · латте", 28, 48);
    c.fillStyle = "#f0c766"; c.font = "bold 8px Manrope, sans-serif";
    c.fillText("от " + cfg.price.toLocaleString("ru-RU").replace(/,/g, " ") + " ₸", 28, 58);

    // ковёр под столиками (ур. 16+)
    if (lv >= 16) this.rug(238, 198);

    // растения: из обстановки (furniture), + прибавка за уровень кофейни
    const plant = (x, y, s) => { if (!this.spr("prop_plant", x + 7 * s, y, 34 * s)) this.plant(x, y, s); };
    if (cfg.plants >= 1) { plant(150, 150, 1); plant(292, 150, 0.8); }
    if (cfg.plants >= 2) { plant(4, 150, 0.9); this.hangingPlant(250, 0); }
    if (lv >= 3) plant(342, 152, 0.75);
    if (lv >= 8) this.hangingPlant(300, 0);
    if (lv >= 24 && !cfg.decor.monstera) plant(14, 218, 1.35);

    // столики (задние)
    for (const tb of this.tables) if (tb.y < 170) this.table(tb.x, tb.y, lv >= 10);
    } // конец «обстановки, нарисованной в игре» (в стиле A/B/C её заменяет картинка)

    // бариста за стойкой
    const bs = this.loadedSprites("barista_", ASSET_COUNTS.barista);
    for (let i = 0; i < (S ? Math.min(2, cfg.baristas) : cfg.baristas); i++) if (!(S && this.styleBarista(S, i))) this.barista(S ? S.def.barista.x + i * 30 : 30 + i * 30, S ? S.def.barista.y - 14 : 100, i, bs);

    if (!S) {
    // стойка
    if (!this.spr("prop_counter", 78, 158, 148 * 176 / 576)) {
      c.fillStyle = "#2c1d14"; c.fillRect(8, 118, 140, 40);
      c.fillStyle = "#d4a373"; c.fillRect(6, 114, 144, 6);
      c.fillStyle = "rgba(255,255,255,0.05)"; for (let x = 14; x < 146; x += 14) c.fillRect(x, 124, 8, 30);
    }

    this.drawFlag();
    this.drawProjects();

    // кофемашины (вторая появляется на 14-м уровне) и пар над чашками
    const machines = Math.min(3, Math.max(cfg.machines, lv >= 14 ? 2 : 1));
    for (let i = 0; i < machines; i++) this.machine(20 + i * 44, 92);
    // витрина
    if (cfg.pastry) this.showcase(104, 94);
    this.steamCups(machines);
    }

    if (cfg.decor.cat) this.drawCat();
    // гости (сортировка по глубине)
    const gs = this.loadedSprites("guest_", ASSET_COUNTS.guests);
    const sorted = [...this.guests].sort((a, b) => a.y - b.y);
    for (const g of sorted) this.person(g, gs);

    // столики (передние)
    if (!S) {
      for (const tb of this.tables) if (tb.y >= 170) this.table(tb.x, tb.y, lv >= 10);
      this.drawSeason(true);
    }

    // поломка
    if (cfg.broken) {
      c.font = "14px serif"; c.fillText("🔧", 26, 80 + Math.sin(this.t / 200) * 2);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = `rgba(200,200,200,${0.3 - i * 0.08})`;
        c.beginPath(); c.arc(40 + i * 6, 84 - ((this.t / 20 + i * 12) % 30), 4 + i, 0, 7); c.fill();
      }
    }

    // свет суток: тёплое утро, закат, ночь (поверх всей сцены)
    this.drawDaylight(night);
    if (!S) this.drawGlows(glow, garland);

    // всплывающие тексты
    for (const f of this.floats) {
      const k = (this.t - f.born) / f.life;
      c.globalAlpha = 1 - k;
      c.fillStyle = f.color; c.font = "bold 10px Manrope, sans-serif";
      c.fillText(f.text, f.x, f.y - k * 26);
      c.globalAlpha = 1;
    }

    // главный экран: слегка приглушённая сцена
    if (cfg.dim) { c.fillStyle = "rgba(10,6,4,0.25)"; c.fillRect(0, 0, W, H); }
  }

  // Общий оттенок времени суток. Утро — прохладно-розовое, закат — оранжевый, ночь — синяя.
  drawDaylight(night) {
    const c = this.ctx, W = this.W, H = this.H, h = this.hour;
    const morning = 1 - smooth(8, 10.5, h);                     // самое начало дня
    const sunset = smooth(16.5, 18.2, h) * (1 - smooth(18.8, 20, h));
    if (morning > 0.02) { c.fillStyle = `rgba(255,205,170,${0.07 * morning})`; c.fillRect(0, 0, W, H); }
    if (sunset > 0.02) { c.fillStyle = `rgba(255,140,60,${0.10 * sunset})`; c.fillRect(0, 0, W, H); }
    if (night > 0.02) { c.fillStyle = `rgba(16,12,52,${0.34 * night})`; c.fillRect(0, 0, W, H); }
  }

  // Светящиеся источники поверх ночного оттенка: неон, гирлянда, лампа, фонарики. Ночью яркие, днём еле заметные.
  drawGlows(glow, garland) {
    const c = this.ctx, d = this.cfg.decor, t = this.t;
    const halo = (x, y, r, rgb, a) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    c.save(); c.globalCompositeOperation = "lighter";
    if (d.neon) { const fl = Math.sin(t / 90) > -0.97 ? 1 : 0.4; halo(216, 22, 40, "255,95,162", 0.22 * glow * fl); }
    if (garland) for (let i = 0; i < 14; i += 2) { // каждая вторая лампочка даёт ореол — не грузим телефон
      const x = 12 + i * 25.5, y = 17 + Math.sin(i / 13 * Math.PI) * 10, tw = Math.sin(t / 300 + i * 1.7) * 0.5 + 0.5;
      halo(x, y, 11, "255,200,110", (0.12 + tw * 0.16) * glow);
    }
    if (d.lamp) halo(150, 34, 34, "255,190,100", 0.2 * glow);
    if (d.wk_lanterns) for (let i = 0; i < 5; i += 2) halo(186 + i * 25, 18, 16, "255,150,90", 0.14 * glow);
    if (this.cfg.level >= 8) for (const tb of this.tables) if (tb.y >= 170) halo(tb.x, tb.y - 22, 18, "255,200,130", 0.07 * glow);
    c.restore();
  }

  // Чашка под кофемашиной и пар над ней
  steamCups(machines) {
    const c = this.ctx, t = this.t, busy = this.guests.some((g) => g.state === "queue") && !this.cfg.broken;
    for (let i = 0; i < machines; i++) {
      const x = 20 + i * 44 + 17, y = 114;
      c.fillStyle = "#f6ece2"; c.fillRect(x - 3, y - 6, 6, 6);
      c.fillStyle = "#3a2619"; c.fillRect(x - 3, y - 6, 6, 1.6);
      c.strokeStyle = "#f6ece2"; c.lineWidth = 1; c.beginPath(); c.arc(x + 3.4, y - 3.4, 1.8, -1.5, 1.5); c.stroke();
      if (this.cfg.broken) continue;
      for (let k = 0; k < 3; k++) { // три струйки пара с разной фазой
        const ph = ((t / (busy ? 900 : 1500) + k / 3) % 1), sx = x - 2 + k * 2 + Math.sin(t / 380 + k * 2 + i) * 1.6;
        c.fillStyle = `rgba(255,255,255,${(busy ? 0.5 : 0.28) * (1 - ph)})`;
        c.beginPath(); c.arc(sx, y - 8 - ph * 13, 1.2 + ph * 1.8, 0, 7); c.fill();
      }
    }
  }

  rug(x, y) {
    const c = this.ctx;
    c.fillStyle = "rgba(122,40,40,0.55)"; c.beginPath(); c.ellipse(x, y, 68, 14, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(240,199,102,0.55)"; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y, 62, 11.5, 0, 0, 7); c.stroke();
    c.strokeStyle = "rgba(240,199,102,0.3)"; c.beginPath(); c.ellipse(x, y, 48, 8.5, 0, 0, 7); c.stroke();
  }

  drawWindow(x, y, w, h, tod) {
    const c = this.ctx, wt = this.cfg.weather, hr = this.hour, night = tod.night;
    const bad = wt === "rain" || wt === "snow";
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    // небо: цвета времени суток; в дождь и снег смешиваем с серым
    const gray = wt === "rain" ? [[90, 103, 120], [123, 135, 150]] : wt === "snow" ? [[154, 167, 182], [217, 226, 234]] : wt === "cloud" ? [[143, 170, 200], [205, 221, 240]] : null;
    const k = gray ? (wt === "cloud" ? 0.4 : 0.75) : 0;
    const top = gray ? mixRgb(tod.top, gray[0].map((v) => v * (1 - 0.55 * night)), k) : tod.top;
    const bot = gray ? mixRgb(tod.bot, gray[1].map((v) => v * (1 - 0.55 * night)), k) : tod.bot;
    const sky = c.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, rgbStr(top)); sky.addColorStop(1, rgbStr(bot));
    c.fillStyle = sky; c.fillRect(x, y, w, h);

    // картинки вида из окна (если есть): день → вечер → ночь с плавным переходом
    const wDay = 1 - smooth(16, 18, hr), wEve = smooth(16, 18, hr) * (1 - smooth(19, 20.5, hr)), wNight = smooth(19, 20.5, hr);
    let anyImg = false;
    for (const [key, a] of [["bg_window_day", wDay], ["bg_window_evening", wEve], ["bg_window_night", wNight]]) {
      const im = a > 0.01 && Assets.get(key);
      if (im) { anyImg = true; c.globalAlpha = a; c.drawImage(im, x, y, w, h); c.globalAlpha = 1; }
    }

    if (!anyImg) {
      // звёзды
      if (night > 0.35 && !bad) {
        c.fillStyle = "#fff";
        for (let i = 0; i < 16; i++) { c.globalAlpha = (night - 0.3) * (0.5 + 0.5 * Math.sin(this.t / 500 + i * 3.1)); c.fillRect(x + (i * 37) % w, y + (i * 23) % (h * 0.6), 1, 1); }
        c.globalAlpha = 1;
      }
      // солнце идёт по дуге с 7 до 19, луна — с 18 до 24
      if (!bad) {
        const sp = (hr - 7) / 12;
        if (sp > -0.05 && sp < 1.05) {
          const sx = x + w * sp, sy = y + h - 20 - Math.sin(Math.PI * Math.max(0, Math.min(1, sp))) * (h - 50), low = 1 - Math.sin(Math.PI * Math.max(0, Math.min(1, sp)));
          c.fillStyle = rgbStr(mixRgb([255, 215, 94], [255, 130, 60], low * 0.9)); c.beginPath(); c.arc(sx, sy, 9 + low * 3, 0, 7); c.fill();
        }
        const mp = (hr - 18) / 6;
        if (mp > 0 && mp < 1.02) { const mx = x + w * (0.2 + mp * 0.6), my = y + 26 + Math.abs(mp - 0.5) * 26; c.fillStyle = "#f4f1dc"; c.beginPath(); c.arc(mx, my, 6, 0, 7); c.fill(); c.fillStyle = rgbStr(top); c.beginPath(); c.arc(mx + 3, my - 1.5, 5.2, 0, 7); c.fill(); }
      }
    }
    // облака
    const cloud = (cx, cy, s, col) => { c.fillStyle = col; c.beginPath(); c.arc(cx, cy, 8 * s, 0, 7); c.arc(cx + 9 * s, cy - 4 * s, 9 * s, 0, 7); c.arc(cx + 18 * s, cy, 7 * s, 0, 7); c.fill(); };
    const drift = (this.t / 120) % (w + 40);
    const cl = (a) => rgbStr(mixRgb([255, 255, 255], [60, 64, 90], night * 0.8), a);
    if (wt !== "sun" && wt !== "open") cloud(x - 30 + drift, y + 22, 1, wt === "rain" ? rgbStr(mixRgb([74, 84, 98], [30, 34, 52], night)) : cl(1));
    cloud(x + ((drift + 60) % (w + 40)) - 30, y + 40, 0.7, wt === "rain" ? rgbStr(mixRgb([85, 96, 110], [35, 40, 60], night)) : cl(0.85));
    // город: силуэты темнеют к вечеру, в домах зажигаются окна
    if (!anyImg) {
      const base = wt === "rain" ? [63, 72, 85] : wt === "snow" ? [135, 150, 166] : [125, 147, 173];
      c.fillStyle = rgbStr(mixRgb(base, [18, 20, 40], night * 0.85));
      const blds = [[0, 30], [14, 44], [30, 26], [44, 52], [60, 34], [76, 46], [92, 30]];
      blds.forEach(([dx, hh]) => c.fillRect(x + dx, y + h - hh, 14, hh));
      if (night > 0.25) {
        c.fillStyle = `rgba(255,214,120,${Math.min(1, (night - 0.2) * 1.4)})`;
        blds.forEach(([dx, hh], bi) => { for (let j = 0; j < Math.floor(hh / 9); j++) if ((bi * 5 + j * 3) % 4 !== 0) c.fillRect(x + dx + 3 + ((j + bi) % 2) * 5, y + h - hh + 4 + j * 8, 3, 3); });
      }
    }
    // дождь
    c.strokeStyle = "rgba(200,220,255,0.6)"; c.lineWidth = 1;
    for (const d of this.drops) {
      if (d.snow) { c.fillStyle = "rgba(255,255,255,0.9)"; c.beginPath(); c.arc(d.x, d.y, 1.3, 0, 7); c.fill(); }
      else { c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x - 2, d.y + 6); c.stroke(); }
    }
    if (wt === "snow") { c.fillStyle = "#f2f6fa"; c.fillRect(x, y + h - 6, w, 6); }
    c.restore();
    // рама
    c.strokeStyle = "#2a1b12"; c.lineWidth = 4; c.strokeRect(x, y, w, h);
    c.lineWidth = 2; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); c.stroke();
    c.fillStyle = "#2a1b12"; c.fillRect(x - 4, y + h, w + 8, 5);
  }

  drawDecor() {
    const c = this.ctx, d = this.cfg.decor;
    if (d.painting) {
      c.fillStyle = "#c8946a"; c.fillRect(283, 40, 24, 30);
      const g = c.createLinearGradient(285, 42, 305, 68);
      g.addColorStop(0, "#f0c766"); g.addColorStop(0.5, "#d96a5b"); g.addColorStop(1, "#5b8bd9");
      c.fillStyle = g; c.fillRect(286, 43, 18, 24);
      c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.arc(298, 50, 3, 0, 7); c.fill();
    }
    if (d.neon) {
      const flick = Math.sin(this.t / 90) > -0.97 ? 1 : 0.4;
      c.save();
      c.shadowColor = "#ff5fa2"; c.shadowBlur = 8 * flick;
      c.fillStyle = `rgba(255,140,190,${0.95 * flick})`; c.font = "bold 13px Unbounded, sans-serif";
      c.fillText("AURA02", 186, 26);
      c.restore();
    }
    if (d.shelf) {
      c.fillStyle = "#5a3a26"; c.fillRect(138, 62, 24, 52);
      const cols = ["#d96a5b", "#5b8bd9", "#6bb38a", "#f0c766", "#9a6bd9", "#e0e0e0"];
      for (let row = 0; row < 3; row++) {
        c.fillStyle = "#3a2619"; c.fillRect(138, 78 + row * 17, 24, 2);
        for (let i = 0; i < 5; i++) { c.fillStyle = cols[(i + row * 2) % cols.length]; c.fillRect(140 + i * 4.2, 66 + row * 17, 3.4, 12 - (i % 2) * 2); }
      }
    }
    if (d.vinyl) {
      c.fillStyle = "#3a2619"; c.fillRect(282, 124, 26, 26);
      c.fillStyle = "#2a1b12"; c.fillRect(282, 120, 26, 5);
      c.save(); c.translate(295, 118); c.rotate(this.t / 400);
      c.fillStyle = "#111"; c.beginPath(); c.ellipse(0, 0, 9, 2.6, 0, 0, 7); c.fill();
      c.fillStyle = "#d96a5b"; c.beginPath(); c.ellipse(0, 0, 2.5, 0.8, 0, 0, 7); c.fill();
      c.restore();
      if (Math.floor(this.t / 900) % 2) { c.fillStyle = "rgba(246,236,226,0.6)"; c.font = "8px serif"; c.fillText("♪", 300 + Math.sin(this.t / 300) * 3, 108 - (this.t / 40) % 14); }
    }
  }

  // ---------- Флагман (этап 11): три ступени перестройки главной точки ----------
  drawFlag() {
    const c = this.ctx, d = this.cfg.decor, t = this.t;
    if (!d.fl1) return;
    // 1: латунная кромка стойки и две подвесные лампы
    c.fillStyle = "#e0b45a"; c.fillRect(6, 112, 144, 3);
    c.fillStyle = "rgba(255,240,200,0.35)"; c.fillRect(6, 112, 144, 1);
    for (const x of [48, 108]) {
      c.strokeStyle = "rgba(40,28,18,0.8)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 70); c.stroke();
      const g = c.createRadialGradient(x, 80, 2, x, 80, 34);
      g.addColorStop(0, "rgba(255,214,130,0.40)"); g.addColorStop(1, "rgba(255,214,130,0)");
      c.fillStyle = g; c.fillRect(x - 34, 46, 68, 68);
      c.fillStyle = "#e0b45a"; c.beginPath(); c.moveTo(x - 9, 78); c.lineTo(x - 4, 66); c.lineTo(x + 4, 66); c.lineTo(x + 9, 78); c.closePath(); c.fill();
      c.fillStyle = "#fff0c0"; c.beginPath(); c.arc(x, 79, 3.2, 0, 7); c.fill();
    }
    if (d.fl2) { // 2: мраморная стойка и баннер
      const m = c.createLinearGradient(8, 118, 148, 158);
      m.addColorStop(0, "#e9e4dc"); m.addColorStop(0.5, "#cfc8bd"); m.addColorStop(1, "#ddd6ca");
      c.fillStyle = m; c.fillRect(8, 118, 140, 40);
      c.strokeStyle = "rgba(110,100,92,0.45)"; c.lineWidth = 0.8;
      for (const [x0, y0, x1, y1] of [[20, 118, 38, 138], [38, 138, 30, 158], [70, 118, 92, 142], [112, 122, 124, 158], [130, 118, 140, 134]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
      c.fillStyle = "#e0b45a"; c.fillRect(8, 156, 140, 2);
      c.fillStyle = "#7a2a2a"; c.fillRect(138, 0, 22, 48); c.fillStyle = "#e0b45a"; c.fillRect(138, 0, 22, 3);
      c.beginPath(); c.moveTo(138, 48); c.lineTo(149, 56); c.lineTo(160, 48); c.closePath(); c.fillStyle = "#7a2a2a"; c.fill();
      c.fillStyle = "#f0c766"; c.font = "bold 10px serif"; c.textAlign = "center"; c.fillText("★", 149, 20); c.font = "bold 5px Manrope, sans-serif"; c.fillText("FLAGSHIP", 149, 31); c.textAlign = "left";
    }
    if (d.fl3) { // 3: золотая вывеска с короной и искры
      const glow = 0.6 + Math.sin(t / 420) * 0.25;
      c.save(); c.shadowColor = "#f0c766"; c.shadowBlur = 8 * glow;
      c.strokeStyle = "#f0c766"; c.lineWidth = 2.2; this.round(14, 16, 122, 50, 5); c.stroke();
      c.fillStyle = "#f0c766"; c.beginPath();
      c.moveTo(66, 15); c.lineTo(68, 5); c.lineTo(73, 11); c.lineTo(78, 3); c.lineTo(83, 11); c.lineTo(88, 5); c.lineTo(90, 15); c.closePath(); c.fill();
      c.restore();
      for (let i = 0; i < 4; i++) {
        const k = (t / 700 + i * 0.37) % 1, x = 24 + i * 34 + Math.sin(i * 3 + t / 900) * 4;
        c.fillStyle = `rgba(255,240,190,${Math.sin(k * Math.PI) * 0.9})`; c.fillRect(x, 20 + k * 40, 1.6, 1.6);
      }
    }
  }

  // ---------- Проекты главной точки (этап 11.5) ----------
  drawProjects() {
    const c = this.ctx, d = this.cfg.decor;
    if (d.pj_awning) { // полосатый навес над окном
      for (let i = 0; i < 10; i++) {
        c.fillStyle = i % 2 ? "#f6ece2" : "#c4523f";
        c.fillRect(160 + i * 12.2, 24, 12.2, 11); c.beginPath(); c.arc(166.1 + i * 12.2, 35, 6.1, 0, Math.PI); c.fill();
      }
    }
    if (d.pj_flowers) { // кашпо с цветами под окном
      c.fillStyle = "#8a5a3a"; c.fillRect(168, 128, 106, 8);
      for (let i = 0; i < 13; i++) {
        const x = 173 + i * 8;
        c.fillStyle = "#3d8a4a"; c.beginPath(); c.arc(x, 127, 4, 0, 7); c.fill();
        c.fillStyle = ["#ff8fb0", "#f0c766", "#f6ece2"][i % 3]; c.beginPath(); c.arc(x, 123 + (i % 2) * 2, 2.4, 0, 7); c.fill();
      }
    }
    if (d.pj_sofa) { // диванчик под окном
      c.fillStyle = "#2f5d62"; this.round(178, 137, 84, 14, 5); c.fill();
      c.fillStyle = "#3f7a80"; this.round(174, 146, 92, 10, 4); c.fill();
      c.fillStyle = "#f0c766"; this.round(186, 139, 14, 10, 3); c.fill();
    }
    if (d.pj_cups) { // стопки фирменных стаканов на стойке
      for (const [x, k] of [[10, 3], [19, 2]]) for (let i = 0; i < k; i++) {
        c.fillStyle = "#f6ece2"; c.fillRect(x, 107 - i * 6, 7, 6);
        c.fillStyle = "#c4523f"; c.fillRect(x, 109 - i * 6, 7, 2);
      }
    }
    if (d.pj_sign) { // штендер у двери
      c.strokeStyle = "#8a5a3a"; c.lineWidth = 3; c.beginPath(); c.moveTo(288, 178); c.lineTo(294, 152); c.moveTo(312, 178); c.lineTo(306, 152); c.stroke();
      c.fillStyle = "#1d1d1d"; c.fillRect(290, 150, 20, 22); c.strokeRect(290, 150, 20, 22);
      c.fillStyle = "#f6ece2"; c.font = "bold 6px Manrope, sans-serif"; c.fillText("КОФЕ", 291.5, 159); c.fillText("☕", 297, 168);
    }
  }

  // ---------- Декор за зёрна и за недельный трек (этап 5) ----------
  drawCosm() {
    const c = this.ctx, d = this.cfg.decor, t = this.t;
    if (d.wk_lanterns) { // бумажные фонарики под потолком
      c.strokeStyle = "rgba(255,255,255,0.3)"; c.lineWidth = 1; c.beginPath(); c.moveTo(176, 2); c.quadraticCurveTo(240, 12, 304, 2); c.stroke();
      for (let i = 0; i < 5; i++) {
        const x = 186 + i * 25, y = 5 + Math.sin(i / 4 * Math.PI) * 4 + 4, glow = 0.75 + Math.sin(t / 500 + i) * 0.2;
        c.fillStyle = i % 2 ? `rgba(240,110,90,${glow})` : `rgba(240,199,102,${glow})`;
        c.beginPath(); c.ellipse(x, y + 7, 5, 7, 0, 0, 7); c.fill();
        c.fillStyle = "rgba(60,30,10,0.6)"; c.fillRect(x - 3, y, 6, 1.5); c.fillRect(x - 3, y + 12.5, 6, 1.5);
      }
    }
    if (d.lamp) { // витражная лампа над входом
      c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 1; c.beginPath(); c.moveTo(150, 0); c.lineTo(150, 22); c.stroke();
      const g = c.createRadialGradient(150, 30, 2, 150, 30, 26); g.addColorStop(0, "rgba(255,200,120,0.35)"); g.addColorStop(1, "rgba(255,200,120,0)");
      c.fillStyle = g; c.fillRect(120, 6, 60, 50);
      const cols = ["#d96a5b", "#f0c766", "#5b8bd9", "#6bb38a"];
      for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.beginPath(); c.moveTo(150, 22); c.lineTo(141 + i * 6, 38); c.lineTo(147 + i * 6, 38); c.closePath(); c.fill(); }
      c.fillStyle = "rgba(255,240,200,0.9)"; c.beginPath(); c.arc(150, 37, 2.2, 0, 7); c.fill();
    }
    if (d.wk_clock) { // часы с кукушкой
      c.fillStyle = "#6b4630"; this.round(141, 41, 18, 22, 3); c.fill();
      c.fillStyle = "#f6ece2"; c.beginPath(); c.arc(150, 55, 6, 0, 7); c.fill();
      const a = t / 6000; c.strokeStyle = "#2a1b12"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(150, 55); c.lineTo(150 + Math.cos(a) * 4.5, 55 + Math.sin(a) * 4.5); c.moveTo(150, 55); c.lineTo(150 + Math.cos(a / 12) * 3, 55 + Math.sin(a / 12) * 3); c.stroke();
      c.fillStyle = "#3a2619"; c.beginPath(); c.moveTo(141, 41); c.lineTo(150, 34); c.lineTo(159, 41); c.closePath(); c.fill();
    }
    if (d.dombra) { // домбра над дверью
      c.save(); c.translate(332, 38); c.rotate(-0.28);
      c.fillStyle = "#7a4a22"; c.fillRect(-1.6, -26, 3.2, 28);
      c.fillStyle = "#b9783c"; c.beginPath(); c.ellipse(0, 10, 9, 13, 0, 0, 7); c.fill();
      c.fillStyle = "#3a2619"; c.beginPath(); c.arc(0, 10, 3, 0, 7); c.fill();
      c.strokeStyle = "rgba(246,236,226,0.8)"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-0.5, -24); c.lineTo(-1.5, 20); c.moveTo(0.7, -24); c.lineTo(1.5, 20); c.stroke();
      c.restore();
    }
    if (d.wk_trophy) { // кубок на стойке
      c.fillStyle = "#f0c766"; c.beginPath(); c.moveTo(142, 98); c.lineTo(154, 98); c.lineTo(152, 107); c.lineTo(144, 107); c.closePath(); c.fill();
      c.fillRect(147, 106, 2, 4); c.fillStyle = "#b98d3a"; c.fillRect(143, 110, 10, 4);
      c.strokeStyle = "#f0c766"; c.lineWidth = 1; c.beginPath(); c.arc(141, 101, 2.5, -1.5, 1.5, true); c.arc(155, 101, 2.5, 1.6, 4.6, true); c.stroke();
      c.fillStyle = `rgba(255,255,255,${0.4 + Math.sin(t / 400) * 0.3})`; c.fillRect(145, 100, 1.5, 4);
    }
    // ---- декор сезонов (этап 13): у стены между окном и дверью и на полу, чтобы стойка и растения не закрывали ----
    if (d.s_snowglobe || d.s_yurt) { c.fillStyle = "#8a5a3a"; c.fillRect(274, 100, 37, 3); } // полочка
    if (d.s_snowglobe) { // снежный шар на полочке
      c.save(); c.translate(176, -14);
      c.fillStyle = "#8a5a3a"; c.fillRect(121, 109, 12, 5);
      c.fillStyle = "rgba(180,220,255,0.55)"; c.beginPath(); c.arc(127, 103, 7, 0, 7); c.fill();
      c.fillStyle = "#fff"; for (let i = 0; i < 5; i++) c.fillRect(123 + (i * 3) % 9, 98 + ((t / 240 + i * 3) % 10), 1.2, 1.2);
      c.restore();
    }
    if (d.s_skates) { // коньки на стене
      for (const x of [286, 297]) { c.fillStyle = "#f6ece2"; c.fillRect(x, 58, 5, 11); c.fillRect(x, 65, 8, 4); c.fillStyle = "#9fc4e0"; c.fillRect(x - 1, 71, 11, 1.5); }
    }
    if (d.s_yurt) { // маленькая юрта на полочке
      c.save(); c.translate(159, -14);
      c.fillStyle = "#f5f1e4"; c.fillRect(118, 105, 18, 9); c.beginPath(); c.moveTo(116, 105); c.quadraticCurveTo(127, 91, 138, 105); c.fill();
      c.fillStyle = "#c4523f"; c.fillRect(118, 105, 18, 2); c.fillRect(125, 108, 5, 6);
      c.restore();
    }
    if (d.s_kite) { // воздушный змей под потолком
      const y = 24 + Math.sin(t / 900) * 2;
      c.fillStyle = "#e5484d"; c.beginPath(); c.moveTo(154, y - 11); c.lineTo(162, y); c.lineTo(154, y + 13); c.lineTo(146, y); c.closePath(); c.fill();
      c.strokeStyle = "#f0c766"; c.lineWidth = 1; c.beginPath(); c.moveTo(154, y + 13); c.quadraticCurveTo(148, y + 22, 155, y + 29); c.stroke();
    }
    if (d.s_melon) { // арбузы у стойки
      for (const [x, y] of [[176, 156], [190, 157], [183, 147]]) { c.fillStyle = "#2f7a3e"; c.beginPath(); c.ellipse(x, y, 7.5, 6, 0, 0, 7); c.fill(); c.strokeStyle = "#1d5128"; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, 3, 6, 0, 0, 7); c.stroke(); }
    }
    if (d.s_fan) { // ретро-вентилятор на стене
      c.save(); c.translate(-6, 93);
      c.strokeStyle = "#d4a373"; c.lineWidth = 1.5; c.beginPath(); c.arc(300, 30, 11, 0, 7); c.stroke();
      c.fillStyle = "#9fc4e0"; for (let i = 0; i < 3; i++) { const a = t / 90 + i * 2.1; c.beginPath(); c.ellipse(300 + Math.cos(a) * 5, 30 + Math.sin(a) * 5, 5, 2.6, a, 0, 7); c.fill(); }
      c.restore();
    }
    if (d.monstera) { // большая монстера в левом нижнем углу
      const x = 22, y = 216;
      c.fillStyle = "#6b4630"; c.fillRect(x - 9, y - 16, 18, 16); c.fillStyle = "#4a3122"; c.fillRect(x - 10, y - 18, 20, 4);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.42 + Math.sin(t / 1300 + i) * 0.03, len = 30 + (i % 3) * 6;
        const ex = x + Math.cos(a) * len, ey = y - 18 + Math.sin(a) * len;
        c.strokeStyle = "#2f6b3a"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 18); c.lineTo(ex, ey); c.stroke();
        c.fillStyle = i % 2 ? "#3d8a4a" : "#2f7a3e"; c.beginPath(); c.ellipse(ex, ey, 9, 6, a + Math.PI / 2, 0, 7); c.fill();
      }
    }
  }

  // ---------- Сезонное оформление (events) ----------
  // front = false: фон и пол (за гостями), front = true: частицы поверх сцены
  drawSeason(front) {
    const ev = this.cfg.event;
    if (!ev) return;
    const c = this.ctx, t = this.t, W = this.W, H = this.H;
    const swag = (cols, sag, y0, bulb) => { // провисающая нить с лампочками/флажками
      const segs = 6, sw = W / segs;
      c.strokeStyle = "rgba(255,255,255,0.28)"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, y0);
      for (let k = 0; k < segs; k++) c.quadraticCurveTo(k * sw + sw / 2, y0 + 2 * sag, (k + 1) * sw, y0);
      c.stroke();
      for (let k = 0; k < segs; k++) for (let j = 1; j < 7; j++) {
        const s = j / 7, x = k * sw + sw * s, y = y0 + 4 * sag * s * (1 - s), col = cols[(k * 7 + j) % cols.length];
        bulb(x, y, col, k * 7 + j);
      }
    };
    const pumpkin = (x, y, s) => {
      c.fillStyle = "#e8742a"; c.beginPath(); c.ellipse(x, y, 9 * s, 7.5 * s, 0, 0, 7); c.fill();
      c.fillStyle = "#c95a18"; c.beginPath(); c.ellipse(x - 4 * s, y, 4 * s, 7.2 * s, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + 4 * s, y, 4 * s, 7.2 * s, 0, 0, 7); c.fill();
      c.fillStyle = "#3a6a2a"; c.fillRect(x - 1 * s, y - 10 * s, 2.4 * s, 4 * s);
      c.fillStyle = `rgba(255,220,100,${0.85 + Math.sin(t / 250 + x) * 0.1})`;
      c.beginPath(); c.moveTo(x - 5 * s, y - 2 * s); c.lineTo(x - 2 * s, y - 2 * s); c.lineTo(x - 3.5 * s, y - 5 * s); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x + 5 * s, y - 2 * s); c.lineTo(x + 2 * s, y - 2 * s); c.lineTo(x + 3.5 * s, y - 5 * s); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x - 5 * s, y + 2 * s); c.lineTo(x + 5 * s, y + 2 * s); c.lineTo(x + 3 * s, y + 5 * s); c.lineTo(x - 3 * s, y + 5 * s); c.closePath(); c.fill();
    };
    const vase = (x, y, col) => {
      c.fillStyle = "rgba(180,220,255,0.55)"; c.fillRect(x - 2.5, y - 4, 5, 6);
      c.strokeStyle = "#4f8f4a"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x - 3, y - 10); c.moveTo(x, y - 4); c.lineTo(x + 3, y - 10); c.moveTo(x, y - 4); c.lineTo(x, y - 12); c.stroke();
      c.fillStyle = col; for (const [dx, dy] of [[-3, -10], [3, -10], [0, -12]]) { c.beginPath(); c.arc(x + dx, y + dy, 2.4, 0, 7); c.fill(); }
    };
    if (!front) {
      if (ev === "newyear") {
        swag(["#e5484d", "#f0c766", "#4ec0ff", "#6bd16b"], 7, 4, (x, y, col, i) => {
          c.globalAlpha = 0.65 + Math.sin(t / 260 + i) * 0.3; c.fillStyle = col;
          c.beginPath(); c.arc(x, y + 3, 2.3, 0, 7); c.fill(); c.globalAlpha = 1;
        });
        // ёлка у двери
        const x = 334, y = 214;
        c.fillStyle = "#5a3a26"; c.fillRect(x - 2.5, y - 8, 5, 8);
        for (let i = 0; i < 3; i++) { c.fillStyle = i % 2 ? "#2f7a3e" : "#27693a"; c.beginPath(); c.moveTo(x, y - 52 + i * 12); c.lineTo(x - 12 - i * 5, y - 12 - (2 - i) * 4 + 2); c.lineTo(x + 12 + i * 5, y - 12 - (2 - i) * 4 + 2); c.closePath(); c.fill(); }
        for (let i = 0; i < 7; i++) { c.fillStyle = ["#e5484d", "#f0c766", "#4ec0ff"][i % 3]; c.globalAlpha = 0.6 + Math.sin(t / 300 + i) * 0.35; c.beginPath(); c.arc(x + ((i * 17) % 21) - 10, y - 18 - ((i * 11) % 28), 1.7, 0, 7); c.fill(); }
        c.globalAlpha = 1; c.fillStyle = "#f0c766"; c.beginPath(); c.arc(x, y - 54, 2.8, 0, 7); c.fill();
      } else if (ev === "naurys") {
        swag(["#3aa7e0", "#f5f1e4", "#3da55d", "#f0c766"], 6, 3, (x, y, col) => {
          c.fillStyle = col; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.lineTo(x, y + 9); c.closePath(); c.fill();
        });
        for (const [x, y] of [[232, 154], [126, 168], [330, 176]]) { // тюльпаны в горшках
          c.fillStyle = "#6b4630"; c.fillRect(x - 3, y, 6, 5);
          c.strokeStyle = "#3d8a4a"; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 2, y); c.lineTo(x - 3, y - 7); c.moveTo(x, y); c.lineTo(x, y - 9); c.moveTo(x + 2, y); c.lineTo(x + 3, y - 7); c.stroke();
          c.fillStyle = "#e5484d"; c.beginPath(); c.arc(x - 3, y - 8, 2, 0, 7); c.fill(); c.fillStyle = "#f0c766"; c.beginPath(); c.arc(x, y - 10, 2, 0, 7); c.fill(); c.fillStyle = "#e5484d"; c.beginPath(); c.arc(x + 3, y - 8, 2, 0, 7); c.fill();
        }
      } else if (ev === "mar8") {
        swag(["#f08ab4", "#f6c7d8", "#f0c766", "#e15a8a"], 6, 3, (x, y, col, i) => {
          c.fillStyle = col; c.font = "7px serif"; c.fillText("♥", x - 3, y + 6 + Math.sin(t / 400 + i) * 0.6);
        });
        for (const tb of this.tables) vase(tb.x + 7, tb.y - 6, "#f08ab4");
        vase(126, 114, "#e15a8a");
      } else if (ev === "halloween") {
        swag(["#e8742a", "#8a4fc9", "#e8742a", "#4a3a5a"], 6, 3, (x, y, col, i) => {
          c.globalAlpha = 0.7 + Math.sin(t / 300 + i) * 0.25; c.fillStyle = col; c.beginPath(); c.arc(x, y + 3, 2.4, 0, 7); c.fill(); c.globalAlpha = 1;
        });
        c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 0.8; // паутина в углах
        for (const sx of [0, W]) { const k = sx ? -1 : 1; for (let r = 10; r <= 34; r += 8) { c.beginPath(); c.arc(sx, 0, r, k > 0 ? 0 : Math.PI / 2, k > 0 ? Math.PI / 2 : Math.PI); c.stroke(); } for (let a = 0; a <= 3; a++) { const an = a * Math.PI / 6; c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx + k * Math.cos(an) * 36, Math.sin(an) * 36); c.stroke(); } }
        pumpkin(118, 111, 0.9); pumpkin(335, 214, 1.15);
      }
    } else {
      if (ev === "newyear") { // снег по всей сцене
        for (let i = 0; i < 48; i++) {
          const sp = 14 + (i * 7) % 20, x = (((i * 47.3 + Math.sin(t / 1100 + i) * 9) % W) + W) % W, y = ((t / 1000 * sp + i * 29) % (H + 10)) - 5;
          c.fillStyle = `rgba(255,255,255,${0.55 + (i % 4) * 0.1})`; c.beginPath(); c.arc(x, y, 0.9 + (i % 3) * 0.45, 0, 7); c.fill();
        }
      } else if (ev === "mar8") { // всплывающие сердечки
        c.font = "9px serif";
        for (let i = 0; i < 7; i++) { const k = ((t / 5200 + i / 7) % 1), x = 20 + (i * 53) % 320 + Math.sin(t / 700 + i) * 6; c.globalAlpha = Math.sin(k * Math.PI) * 0.85; c.fillStyle = i % 2 ? "#f08ab4" : "#e15a8a"; c.fillText("♥", x, 200 - k * 150); }
        c.globalAlpha = 1;
      } else if (ev === "halloween") { // летучие мыши
        for (let i = 0; i < 3; i++) {
          const k = ((t / (9000 + i * 2500) + i * 0.37) % 1), x = -20 + k * (W + 40), y = 30 + i * 22 + Math.sin(k * 12 + i) * 10, fl = Math.sin(t / 90 + i) * 3;
          c.fillStyle = "#1a1220"; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 7, y - 5 - fl, x - 11, y + 1); c.quadraticCurveTo(x - 6, y + 1, x, y + 3); c.quadraticCurveTo(x + 6, y + 1, x + 11, y + 1); c.quadraticCurveTo(x + 7, y - 5 - fl, x, y); c.fill();
        }
      } else if (ev === "naurys") { // весенние лепестки
        for (let i = 0; i < 14; i++) {
          const k = ((t / 9000 + i / 14) % 1), x = (i * 61) % W + Math.sin(t / 800 + i) * 8, y = k * H;
          c.fillStyle = i % 3 ? "rgba(246,200,215,0.8)" : "rgba(255,240,170,0.8)"; c.beginPath(); c.ellipse(x, y, 2.2, 1.2, t / 500 + i, 0, 7); c.fill();
        }
      }
    }
  }

  drawCat() {
    const c = this.ctx, k = this.cat, x = k.x, y = k.y;
    const tail = Math.sin(this.t / 350) * 4;
    c.fillStyle = "rgba(0,0,0,0.25)"; c.beginPath(); c.ellipse(x, y + 1, 9, 2.5, 0, 0, 7); c.fill();
    c.strokeStyle = "#e08a3c"; c.lineWidth = 2.4; c.lineCap = "round";
    c.beginPath(); c.moveTo(x + 6, y - 2); c.quadraticCurveTo(x + 13, y - 4, x + 11 + tail, y - 12); c.stroke();
    c.fillStyle = "#e08a3c"; c.beginPath(); c.ellipse(x, y - 5, 7, 6, 0, 0, 7); c.fill();          // тело
    c.beginPath(); c.arc(x - 4, y - 13, 5, 0, 7); c.fill();                                       // голова
    c.beginPath(); c.moveTo(x - 8, y - 15); c.lineTo(x - 7, y - 21); c.lineTo(x - 4, y - 17); c.fill(); // уши
    c.beginPath(); c.moveTo(x - 3, y - 17); c.lineTo(x - 0.5, y - 21); c.lineTo(x + 0.5, y - 15); c.fill();
    c.fillStyle = "#c46a2a"; c.fillRect(x - 2, y - 9, 6, 1.5); c.fillRect(x - 1, y - 6, 6, 1.5);   // полоски
    const blink = (this.t % 4000) < 150;
    c.fillStyle = "#26170c";
    if (blink) { c.fillRect(x - 7, y - 13, 2, 0.8); c.fillRect(x - 3.5, y - 13, 2, 0.8); }
    else { c.fillRect(x - 7, y - 14, 1.4, 1.8); c.fillRect(x - 3.5, y - 14, 1.4, 1.8); }
    if (k.say && this.t < k.sayUntil) {
      c.font = "bold 8px Manrope, sans-serif";
      const w = c.measureText(k.say).width + 8;
      c.fillStyle = "rgba(246,236,226,0.95)"; this.round(x - w / 2, y - 36, w, 13, 4); c.fill();
      c.fillStyle = "#26170c"; c.fillText(k.say, x - w / 2 + 4, y - 26.5);
    }
  }

  round(x, y, w, h, r) {
    const c = this.ctx;
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  plant(x, y, s) {
    const c = this.ctx;
    c.fillStyle = "#b5653d"; c.fillRect(x, y - 12 * s, 14 * s, 12 * s);
    c.fillStyle = "#4f9a5a";
    for (let i = 0; i < 5; i++) {
      c.beginPath(); c.ellipse(x + 7 * s + Math.cos(i * 1.3) * 6 * s, y - 18 * s - Math.sin(i * 1.7) * 6 * s, 4 * s, 8 * s, i - 2, 0, 7); c.fill();
    }
  }
  hangingPlant(x, y) {
    const c = this.ctx;
    c.strokeStyle = "#8a6a4a"; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 18); c.stroke();
    c.fillStyle = "#b5653d"; c.fillRect(x - 6, y + 18, 12, 8);
    c.fillStyle = "#5fae69";
    for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(x - 8 + i * 5, y + 30 + (i % 2) * 6, 3, 7, 0.3, 0, 7); c.fill(); }
  }

  table(x, y, flowers = false) {
    const c = this.ctx;
    c.fillStyle = "rgba(0,0,0,0.2)"; c.beginPath(); c.ellipse(x, y + 2, 16, 4, 0, 0, 7); c.fill();
    if (!this.spr("prop_table", x, y + 5, 30)) {
      c.fillStyle = "#3a281d"; c.fillRect(x - 1.5, y - 18, 3, 18);
      c.fillStyle = "#c8946a"; c.beginPath(); c.ellipse(x, y - 19, 15, 4.5, 0, 0, 7); c.fill();
    }
    if (flowers) { // ур. 10+: на столиках появляются цветочки
      c.fillStyle = "rgba(190,225,255,0.7)"; c.fillRect(x + 6, y - 24, 2.4, 3.4);
      c.fillStyle = "#e5484d"; c.beginPath(); c.arc(x + 7.2, y - 26.5, 1.7, 0, 7); c.fill();
      c.fillStyle = "#f0c766"; c.beginPath(); c.arc(x + 9.4, y - 25.2, 1.2, 0, 7); c.fill();
    }
  }

  machine(x, y) {
    const c = this.ctx;
    if (this.spr("prop_machine", x + 17, y + 24, 29)) {
      c.fillStyle = this.cfg.broken ? "#ef8a7a" : "#8fd18a"; c.beginPath(); c.arc(x + 29, y + 5.5, 1.4, 0, 7); c.fill();
    } else {
      c.fillStyle = "#b9bcc2"; this.round(x, y, 34, 22, 3); c.fill();
      c.fillStyle = "#8d9097"; c.fillRect(x + 3, y + 3, 28, 5);
      c.fillStyle = "#2b2b2b"; c.fillRect(x + 8, y + 14, 5, 6); c.fillRect(x + 21, y + 14, 5, 6);
      c.fillStyle = this.cfg.broken ? "#ef8a7a" : "#8fd18a"; c.beginPath(); c.arc(x + 29, y + 5.5, 1.6, 0, 7); c.fill();
    }
  }

  showcase(x, y) {
    const c = this.ctx;
    if (this.spr("prop_showcase", x + 21, y + 22, 22)) return;
    c.fillStyle = "rgba(190,225,255,0.25)"; this.round(x, y, 40, 20, 3); c.fill();
    c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1; this.round(x, y, 40, 20, 3); c.stroke();
    const cols = ["#e0a95a", "#c46a4a", "#f3d9a8", "#8a5a3a"];
    for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.beginPath(); c.ellipse(x + 7 + i * 9, y + 14, 4, 3, 0, 0, 7); c.fill(); }
  }

  barista(x, y, i, sprites = []) {
    const c = this.ctx, bob = Math.sin(this.t / 250 + i) * 1.2;
    if (sprites.length) { // картинка бариста: дышит и чуть покачивается, пока работает
      const n = sprites[i % sprites.length];
      const sway = Math.sin(this.t / 700 + i * 1.3) * 0.025;
      this.spr("barista_" + n, x, y + 14 + bob * 0.5, 41, false, { rot: sway });
      return;
    }
    c.fillStyle = "#f6ece2"; this.round(x - 9, y - 6 + bob, 18, 14, 4); c.fill();            // футболка
    c.fillStyle = "#3a2619"; c.fillRect(x - 7, y - 2 + bob, 14, 12);                         // фартук
    c.fillStyle = "#f0c766"; c.font = "bold 4px Manrope"; c.fillText("A02", x - 4, y + 4 + bob);
    // руки: правая то тянется к машине, то возвращается
    const arm = Math.sin(this.t / 420 + i * 1.1);
    c.strokeStyle = "#f6ece2"; c.lineWidth = 3; c.lineCap = "round";
    c.beginPath(); c.moveTo(x + 7, y - 3 + bob); c.lineTo(x + 11 + arm * 2, y + 4 + bob - Math.max(0, arm) * 3); c.stroke();
    c.beginPath(); c.moveTo(x - 7, y - 3 + bob); c.lineTo(x - 10, y + 5 + bob); c.stroke();
    c.fillStyle = ["#f1c7a5", "#d9a37c", "#a8714a"][i % 3];
    c.beginPath(); c.arc(x, y - 13 + bob, 7, 0, 7); c.fill();                               // голова
    c.fillStyle = "#3a2619"; c.beginPath(); c.arc(x, y - 15 + bob, 7, Math.PI, 0); c.fill();  // кепка
    c.fillRect(x - 1, y - 16 + bob, 10, 2.5);
    const blink = ((this.t + i * 900) % 3600) < 120;
    c.fillStyle = "#2a1a10"; c.fillRect(x - 3, y - 13 + bob, 1.5, blink ? 0.6 : 1.5); c.fillRect(x + 2, y - 13 + bob, 1.5, blink ? 0.6 : 1.5);
  }

  person(g, sprites = []) {
    const c = this.ctx, x = g.x, y = g.y;
    const sitting = g.state === "sit" || g.state === "regSit";
    const walk = g.moving ? Math.sin(g.phase * 2) * 3 : 0;
    // шаг: покачивание вверх-вниз при ходьбе, лёгкое «дыхание» в очереди
    const bob = sitting ? 0 : g.moving ? -Math.abs(Math.sin(g.phase * 2)) * 1.5 : Math.sin(g.phase * 0.6) * 0.45;
    const lean = g.moving ? (g.flip ? -1 : 1) * 0.04 + Math.sin(g.phase * 2) * 0.025 : Math.sin(g.phase * 0.5) * 0.012;
    // уходящего гостя можно уговорить — красное кольцо под ногами
    if (g.lost && this.cfg.interactive) {
      const p = (this.t % 700) / 700;
      c.strokeStyle = `rgba(239,138,122,${0.9 - p * 0.7})`; c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(x, y + 1, 7 + p * 6, 2.5 + p * 2, 0, 0, 7); c.stroke();
    }
    // тень
    c.fillStyle = "rgba(0,0,0,0.25)"; c.beginPath(); c.ellipse(x, y + 1, 7, 2.5, 0, 0, 7); c.fill();
    let by;
    // картинка гостя: выбираем из загруженных один раз и запоминаем
    if (g.spr == null && sprites.length) g.spr = sprites[(Math.random() * sprites.length) | 0];
    if (g.spr && Assets.has("guest_" + g.spr)) {
      this.spr("guest_" + g.spr, x, y + 1 + bob + (sitting ? 3 : 0), 42, g.flip, { rot: lean, sy: sitting ? 0.9 : 1 });
      by = (sitting ? y - 22 : y - 24) + bob;
    } else {
      // ноги
      c.strokeStyle = "#2b2f3a"; c.lineWidth = 3; c.lineCap = "round";
      if (sitting) { c.beginPath(); c.moveTo(x - 2, y - 10); c.lineTo(x - 2, y - 2); c.moveTo(x + 2, y - 10); c.lineTo(x + 2, y - 2); c.stroke(); }
      else { c.beginPath(); c.moveTo(x - 2, y - 10 + bob); c.lineTo(x - 2 + walk, y); c.moveTo(x + 2, y - 10 + bob); c.lineTo(x + 2 - walk, y); c.stroke(); }
      // руки машут при ходьбе
      by = (sitting ? y - 22 : y - 24) + bob;
      if (!sitting) {
        c.strokeStyle = g.shirt; c.lineWidth = 2.6;
        c.beginPath(); c.moveTo(x - 6, by + 4); c.lineTo(x - 7 - walk * 0.4, by + 12); c.moveTo(x + 6, by + 4); c.lineTo(x + 7 + walk * 0.4, by + 12); c.stroke();
      }
      // тело
      c.fillStyle = g.shirt; this.round(x - 6, by, 12, 15, 4); c.fill();
      // голова
      c.fillStyle = g.skin; c.beginPath(); c.arc(x, by - 6, 5.5, 0, 7); c.fill();
      c.fillStyle = g.hair; c.beginPath(); c.arc(x, by - 7.5, 5.8, Math.PI, 0); c.fill();
      if (g.long) c.fillRect(x - 5.8, by - 8, 2.5, 9), c.fillRect(x + 3.3, by - 8, 2.5, 9);
    }
    // кофе в руке
    if (g.cup) {
      const cx = g.flip ? x - 9 : x + 6;
      c.fillStyle = "#f6ece2"; c.fillRect(cx, by + 4, 4, 6);
      c.fillStyle = "#3a2619"; c.fillRect(cx, by + 3, 4, 1.5);
      if (g.state === "sit" || g.state === "regSit") { // пар над чашкой сидящего гостя
        const ph = (this.t / 1100 + g.phase) % 1;
        c.fillStyle = `rgba(255,255,255,${0.4 * (1 - ph)})`; c.beginPath(); c.arc(cx + 2 + Math.sin(this.t / 300) * 1, by + 1 - ph * 8, 1.4 + ph, 0, 7); c.fill();
      }
    }
    // можно допродать — пульсирующий пузырь над головой
    if (g.upsell && !(g.say && this.t < g.sayUntil)) {
      const p = 1 + Math.sin(this.t / 160) * 0.08;
      c.save(); c.translate(x, by - 19); c.scale(p, p);
      c.fillStyle = "rgba(240,199,102,0.95)"; this.round(-8, -8, 16, 14, 5); c.fill();
      c.beginPath(); c.moveTo(-2, 6); c.lineTo(0, 9); c.lineTo(2, 6); c.fill();
      c.font = "9px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(this.cfg.upsellIcon || "🥐", 0, -1);
      c.restore();
    }
    // постоянный гость: золотая ⭐ над головой
    if (g.reg && !g.regDone && !(g.say && this.t < g.sayUntil)) {
      const p = 1 + Math.sin(this.t / 180) * 0.1;
      c.save(); c.translate(x, by - 20 + Math.sin(this.t / 300) * 1.5); c.scale(p, p);
      c.fillStyle = "rgba(240,199,102,0.96)"; this.round(-9, -9, 18, 16, 6); c.fill();
      c.beginPath(); c.moveTo(-2.5, 7); c.lineTo(0, 10.5); c.lineTo(2.5, 7); c.fill();
      c.font = "11px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("⭐", 0, -1);
      c.restore();
    }
    // реплика
    if (g.say && this.t < g.sayUntil) {
      c.font = "bold 8px Manrope, sans-serif";
      const w = c.measureText(g.say).width + 8;
      c.fillStyle = "rgba(246,236,226,0.95)"; this.round(x - w / 2, by - 26, w, 13, 4); c.fill();
      c.fillStyle = "#26170c"; c.fillText(g.say, x - w / 2 + 4, by - 16.5);
    }
  }

  loop(ts) {
    const dt = Math.min(64, ts - this.last);
    this.last = ts;
    if (this.canvas.isConnected) {
      this.t += dt;
      this.update(dt);
      this.draw();
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}

window.CafeScene = CafeScene;
