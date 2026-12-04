// ============================================================
//  Aura02 Coffee — живая 2D-сцена кофейни (canvas)
//  Гости заходят, стоят в очереди, забирают кофе, садятся или уходят.
// ============================================================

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
      theme: { wall: ["#3a2619", "#4a3122"], floor: "#6b4630", brick: 0.03 }, decor: {}, event: "" };
    this.cat = { x: 178, y: 150, blink: 0, say: "", sayUntil: 0 };
    this.tables = [{ x: 212, y: 196 }, { x: 262, y: 196 }, { x: 300, y: 158 }];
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

  configure(cfg) { Object.assign(this.cfg, cfg); }

  clear() { this.guests = []; this.pending = []; this.floats = []; }

  // Гости за отрезок времени: served — купят, lost — развернутся у двери
  spawn(served, lost, spreadMs, revenue = 0) {
    const shownServed = Math.min(served, 6);
    const shownLost = Math.min(lost, 4);
    const now = this.t;
    // бариста на картинке успевают ровно столько, сколько продано в этот час
    const base = 1400 / Math.max(1, this.cfg.baristas);
    this.serviceMs = shownServed ? Math.max(120, Math.min(base, spreadMs / shownServed * 0.8)) : base;
    const servedGroup = Math.max(1, Math.round(served / Math.max(1, shownServed)));
    for (let i = 0; i < shownServed; i++) this.pending.push({ at: now + Math.random() * spreadMs, lost: false, group: servedGroup, value: revenue ? revenue / shownServed : this.cfg.price });
    // один ушедший человечек на сцене = группа реальных гостей, чтобы вместе они давали ровно lost
    for (let i = 0; i < shownLost; i++) {
      const group = Math.floor(lost / shownLost) + (i < lost % shownLost ? 1 : 0);
      this.pending.push({ at: now + Math.random() * spreadMs, lost: true, group });
    }
    this.pending.sort((a, b) => a.at - b.at);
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
    });
    this.onEnter?.();
    return this.guests[this.guests.length - 1];
  }

  update(dt) {
    while (this.pending.length && this.pending[0].at <= this.t) {
      const p = this.pending.shift();
      this.addGuest(p.lost, p.value, p.group);
    }
    if (this.idleRate && this.t >= this.nextIdle) {
      if (this.guests.length < 6) this.addGuest(false, this.cfg.price);
      this.nextIdle = this.t + 60000 / this.idleRate * (0.5 + Math.random());
    }

    const queue = this.guests.filter((g) => g.state === "queue" || g.state === "enter");
    const service = (this.serviceMs || 1400 / Math.max(1, this.cfg.baristas)) * (this.cfg.broken ? 2 : 1);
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
        if (move(g.table.x, g.table.y)) { g.state = "sit"; g.timer = 3000 + Math.random() * 5000; }
      } else if (g.state === "sit") {
        g.timer -= dt; g.flip = g.table.x > 240;
        if (g.timer <= 0) { g.state = "leave"; g.table = null; }
      } else if (g.state === "leave") {
        if (move(372, 176)) g.dead = true;
      } else if (g.state === "regIn") {
        if (!g.table) g.table = tables.find((t) => !this.guests.some((o) => o !== g && o.table === t)) || tables[1];
        if (move(g.table.x, g.table.y)) g.state = "regSit";
      } else if (g.state === "regSit") {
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
  draw() {
    const c = this.ctx, W = this.W, H = this.H, cfg = this.cfg;
    c.clearRect(0, 0, W, H);

    // стена
    const wall = c.createLinearGradient(0, 0, 0, 150);
    wall.addColorStop(0, cfg.theme.wall[0]); wall.addColorStop(1, cfg.theme.wall[1]);
    c.fillStyle = wall; c.fillRect(0, 0, W, 150);
    // кирпичики
    c.fillStyle = `rgba(${cfg.theme.brick > 0.04 ? "0,0,0" : "255,255,255"},${cfg.theme.brick})`;
    for (let y = 8; y < 140; y += 14) for (let x = (y / 14) % 2 ? 0 : 12; x < W; x += 24) c.fillRect(x, y, 20, 10);

    // пол
    c.fillStyle = cfg.theme.floor; c.fillRect(0, 150, W, H - 150);
    c.fillStyle = "rgba(0,0,0,0.12)";
    for (let x = 0; x < W; x += 30) c.fillRect(x, 150, 1, H - 150);
    c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(0, 150, W, 3);

    // окно
    this.drawWindow(166, 34, 110, 90);
    this.drawDecor();
    this.drawCosm();
    this.drawSeason(false);

    // гирлянда
    if (cfg.lights) {
      c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, 14); c.quadraticCurveTo(W / 2, 34, W, 14); c.stroke();
      for (let i = 0; i < 14; i++) {
        const x = 12 + i * 25.5, y = 14 + Math.sin(i / 13 * Math.PI) * 10;
        c.fillStyle = `hsla(${40 + (i % 3) * 10},90%,${60 + Math.sin(this.t / 300 + i) * 15}%,0.95)`;
        c.beginPath(); c.arc(x, y + 3, 2.4, 0, 7); c.fill();
      }
    }

    // дверь
    c.fillStyle = "#2a1b12"; c.fillRect(312, 70, 40, 82);
    c.fillStyle = "rgba(170,210,255,0.25)"; c.fillRect(318, 78, 28, 40);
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

    // растения
    if (cfg.plants >= 1) { this.plant(150, 150, 1); this.plant(292, 150, 0.8); }
    if (cfg.plants >= 2) { this.plant(4, 150, 0.9); this.hangingPlant(250, 0); }

    // столики (задние)
    this.table(300, 158);

    // бариста за стойкой
    for (let i = 0; i < cfg.baristas; i++) this.barista(30 + i * 30, 100, i);

    // стойка
    c.fillStyle = "#2c1d14"; c.fillRect(8, 118, 140, 40);
    c.fillStyle = "#d4a373"; c.fillRect(6, 114, 144, 6);
    c.fillStyle = "rgba(255,255,255,0.05)"; for (let x = 14; x < 146; x += 14) c.fillRect(x, 124, 8, 30);

    // кофемашины
    for (let i = 0; i < cfg.machines; i++) this.machine(20 + i * 44, 92);
    // витрина
    if (cfg.pastry) this.showcase(104, 94);

    if (cfg.decor.cat) this.drawCat();
    // гости (сортировка по глубине)
    const sorted = [...this.guests].sort((a, b) => a.y - b.y);
    for (const g of sorted) this.person(g);

    // столики (передние)
    this.table(212, 196); this.table(262, 196);
    this.drawSeason(true);

    // поломка
    if (cfg.broken) {
      c.font = "14px serif"; c.fillText("🔧", 26, 80 + Math.sin(this.t / 200) * 2);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = `rgba(200,200,200,${0.3 - i * 0.08})`;
        c.beginPath(); c.arc(40 + i * 6, 84 - ((this.t / 20 + i * 12) % 30), 4 + i, 0, 7); c.fill();
      }
    }

    // всплывающие тексты
    for (const f of this.floats) {
      const k = (this.t - f.born) / f.life;
      c.globalAlpha = 1 - k;
      c.fillStyle = f.color; c.font = "bold 10px Manrope, sans-serif";
      c.fillText(f.text, f.x, f.y - k * 26);
      c.globalAlpha = 1;
    }

    // ночь/вечер затемнение для главного экрана
    if (cfg.dim) { c.fillStyle = "rgba(10,6,4,0.25)"; c.fillRect(0, 0, W, H); }
  }

  drawWindow(x, y, w, h) {
    const c = this.ctx, wt = this.cfg.weather;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    const sky = c.createLinearGradient(0, y, 0, y + h);
    if (wt === "rain") { sky.addColorStop(0, "#5a6778"); sky.addColorStop(1, "#7b8796"); }
    else if (wt === "snow") { sky.addColorStop(0, "#9aa7b6"); sky.addColorStop(1, "#d9e2ea"); }
    else if (wt === "sun" || wt === "open") { sky.addColorStop(0, "#6fb7ff"); sky.addColorStop(1, "#bfe3ff"); }
    else { sky.addColorStop(0, "#8fb3d9"); sky.addColorStop(1, "#cddff0"); }
    c.fillStyle = sky; c.fillRect(x, y, w, h);
    // солнце / облака
    if (wt === "sun" || wt === "open") {
      c.fillStyle = "#ffd75e"; c.beginPath(); c.arc(x + w - 22, y + 20, 10, 0, 7); c.fill();
    }
    const cloud = (cx, cy, s, col) => { c.fillStyle = col; c.beginPath(); c.arc(cx, cy, 8 * s, 0, 7); c.arc(cx + 9 * s, cy - 4 * s, 9 * s, 0, 7); c.arc(cx + 18 * s, cy, 7 * s, 0, 7); c.fill(); };
    const drift = (this.t / 120) % (w + 40);
    if (wt !== "sun" && wt !== "open") cloud(x - 30 + drift, y + 22, 1, wt === "rain" ? "#4a5462" : "#ffffff");
    cloud(x + ((drift + 60) % (w + 40)) - 30, y + 40, 0.7, wt === "rain" ? "#55606e" : "rgba(255,255,255,0.85)");
    // город
    c.fillStyle = wt === "rain" ? "#3f4855" : wt === "snow" ? "#8796a6" : "#7d93ad";
    [[0, 30], [14, 44], [30, 26], [44, 52], [60, 34], [76, 46], [92, 30]].forEach(([dx, hh]) => c.fillRect(x + dx, y + h - hh, 14, hh));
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
      c.shadowColor = "#ff5fa2"; c.shadowBlur = 10 * flick;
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

  table(x, y) {
    const c = this.ctx;
    c.fillStyle = "rgba(0,0,0,0.2)"; c.beginPath(); c.ellipse(x, y + 2, 16, 4, 0, 0, 7); c.fill();
    c.fillStyle = "#3a281d"; c.fillRect(x - 1.5, y - 18, 3, 18);
    c.fillStyle = "#c8946a"; c.beginPath(); c.ellipse(x, y - 19, 15, 4.5, 0, 0, 7); c.fill();
  }

  machine(x, y) {
    const c = this.ctx;
    c.fillStyle = "#b9bcc2"; this.round(x, y, 34, 22, 3); c.fill();
    c.fillStyle = "#8d9097"; c.fillRect(x + 3, y + 3, 28, 5);
    c.fillStyle = "#2b2b2b"; c.fillRect(x + 8, y + 14, 5, 6); c.fillRect(x + 21, y + 14, 5, 6);
    c.fillStyle = this.cfg.broken ? "#ef8a7a" : "#8fd18a"; c.beginPath(); c.arc(x + 29, y + 5.5, 1.6, 0, 7); c.fill();
    if (!this.cfg.broken && this.guests.some((g) => g.state === "queue")) {
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.beginPath(); c.arc(x + 17, y - 4 - ((this.t / 30) % 10), 3, 0, 7); c.fill();
    }
  }

  showcase(x, y) {
    const c = this.ctx;
    c.fillStyle = "rgba(190,225,255,0.25)"; this.round(x, y, 40, 20, 3); c.fill();
    c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1; this.round(x, y, 40, 20, 3); c.stroke();
    const cols = ["#e0a95a", "#c46a4a", "#f3d9a8", "#8a5a3a"];
    for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.beginPath(); c.ellipse(x + 7 + i * 9, y + 14, 4, 3, 0, 0, 7); c.fill(); }
  }

  barista(x, y, i) {
    const c = this.ctx, bob = Math.sin(this.t / 250 + i) * 1.2;
    c.fillStyle = "#f6ece2"; this.round(x - 9, y - 6 + bob, 18, 14, 4); c.fill();            // футболка
    c.fillStyle = "#3a2619"; c.fillRect(x - 7, y - 2 + bob, 14, 12);                         // фартук
    c.fillStyle = "#f0c766"; c.font = "bold 4px Manrope"; c.fillText("A02", x - 4, y + 4 + bob);
    c.fillStyle = ["#f1c7a5", "#d9a37c", "#a8714a"][i % 3];
    c.beginPath(); c.arc(x, y - 13 + bob, 7, 0, 7); c.fill();                               // голова
    c.fillStyle = "#3a2619"; c.beginPath(); c.arc(x, y - 15 + bob, 7, Math.PI, 0); c.fill();  // кепка
    c.fillRect(x - 1, y - 16 + bob, 10, 2.5);
    c.fillStyle = "#2a1a10"; c.fillRect(x - 3, y - 13 + bob, 1.5, 1.5); c.fillRect(x + 2, y - 13 + bob, 1.5, 1.5);
  }

  person(g) {
    const c = this.ctx, x = g.x, y = g.y;
    const walk = g.moving ? Math.sin(g.phase * 2) * 3 : 0;
    const sitting = g.state === "sit" || g.state === "regSit";
    // уходящего гостя можно уговорить — красное кольцо под ногами
    if (g.lost && this.cfg.interactive) {
      const p = (this.t % 700) / 700;
      c.strokeStyle = `rgba(239,138,122,${0.9 - p * 0.7})`; c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(x, y + 1, 7 + p * 6, 2.5 + p * 2, 0, 0, 7); c.stroke();
    }
    // тень
    c.fillStyle = "rgba(0,0,0,0.25)"; c.beginPath(); c.ellipse(x, y + 1, 7, 2.5, 0, 0, 7); c.fill();
    // ноги
    c.strokeStyle = "#2b2f3a"; c.lineWidth = 3; c.lineCap = "round";
    if (sitting) { c.beginPath(); c.moveTo(x - 2, y - 10); c.lineTo(x - 2, y - 2); c.moveTo(x + 2, y - 10); c.lineTo(x + 2, y - 2); c.stroke(); }
    else { c.beginPath(); c.moveTo(x - 2, y - 10); c.lineTo(x - 2 + walk, y); c.moveTo(x + 2, y - 10); c.lineTo(x + 2 - walk, y); c.stroke(); }
    // тело
    const by = sitting ? y - 22 : y - 24;
    c.fillStyle = g.shirt; this.round(x - 6, by, 12, 15, 4); c.fill();
    // голова
    c.fillStyle = g.skin; c.beginPath(); c.arc(x, by - 6, 5.5, 0, 7); c.fill();
    c.fillStyle = g.hair; c.beginPath(); c.arc(x, by - 7.5, 5.8, Math.PI, 0); c.fill();
    if (g.long) c.fillRect(x - 5.8, by - 8, 2.5, 9), c.fillRect(x + 3.3, by - 8, 2.5, 9);
    // кофе в руке
    if (g.cup) {
      const cx = g.flip ? x - 9 : x + 6;
      c.fillStyle = "#f6ece2"; c.fillRect(cx, by + 4, 4, 6);
      c.fillStyle = "#3a2619"; c.fillRect(cx, by + 3, 4, 1.5);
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
