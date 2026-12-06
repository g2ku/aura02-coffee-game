// ============================================================
//  Aura02 Coffee — простые звуки на WebAudio (без файлов)
// ============================================================

const Sound = {
  ctx: null,
  on: true,
  last: {},

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  },

  // throttle — не чаще раза в ms для одного звука
  tone(name, notes, { type = "sine", gap = 0.07, len = 0.12, vol = 0.08, throttle = 0 } = {}) {
    if (!this.on || !this.ctx || this.ctx.state !== "running") return;
    const now = performance.now();
    if (throttle && this.last[name] && now - this.last[name] < throttle) return;
    this.last[name] = now;
    const t0 = this.ctx.currentTime;
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = f;
      const s = t0 + i * gap;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(vol, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + len);
      o.connect(g).connect(this.ctx.destination);
      o.start(s); o.stop(s + len + 0.02);
    });
  },

  coin()   { this.tone("coin", [988, 1319], { type: "square", vol: 0.03, len: 0.09, throttle: 180 }); },
  bell()   { this.tone("bell", [1568, 2093], { type: "sine", vol: 0.04, len: 0.35, gap: 0.05, throttle: 400 }); },
  click()  { this.tone("click", [660], { type: "triangle", vol: 0.04, len: 0.05 }); },
  good()   { this.tone("good", [523, 659, 784, 1047], { type: "triangle", vol: 0.06, len: 0.18 }); },
  bad()    { this.tone("bad", [392, 311], { type: "sawtooth", vol: 0.035, len: 0.25, gap: 0.12 }); },
  xp()     { this.tone("xp", [1319], { type: "sine", vol: 0.03, len: 0.08, throttle: 200 }); },
  levelUp() { this.tone("levelUp", [523, 659, 784, 1047, 1319, 1568], { type: "triangle", vol: 0.07, len: 0.3, gap: 0.1 }); },
  combo(n) { this.tone("combo", n >= 5 ? [784, 988, 1175, 1568, 1976] : [659, 784, 988], { type: "triangle", vol: 0.06, len: 0.16, gap: 0.07 }); },
  alert()  { this.tone("alert", [880, 880, 1175], { type: "square", vol: 0.03, len: 0.1, gap: 0.12 }); },

  // ---------- этап 20: шум кофейни, касса, кофемашина — всё синтезируется здесь, звуковых файлов в игре нет ----------
  noiseBuf: null,
  noise() {
    if (!this.noiseBuf) {
      const n = this.ctx.sampleRate * 3, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; return s;
  },
  ready(name, throttle) {
    if (!this.on || !this.ctx || this.ctx.state !== "running") return false;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < throttle) return false;
    this.last[name] = now; return true;
  },
  // шипение через фильтр с огибающей
  hiss(at, len, freq, q, vol, type = "bandpass") {
    const t = this.ctx.currentTime + at, src = this.noise(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, len / 4));
    g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t, Math.random() * 2); src.stop(t + len + 0.05);
  },
  // касса: щелчок ящика и «дзынь»
  cash() {
    if (!this.ready("cash", 1500)) return;
    this.hiss(0, 0.09, 2600, 1.2, 0.09);
    this.tone("cashA", [2093, 2637], { type: "sine", vol: 0.045, len: 0.45, gap: 0.06 });
  },
  // кофемашина: гул помпы, потом пар
  machine() {
    if (!this.ready("machine", 5000)) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = 92; f.type = "lowpass"; f.frequency.value = 320;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.12); g.gain.setValueAtTime(0.035, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(f).connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 1.15);
    this.hiss(0.05, 1, 700, 0.8, 0.025);
    this.hiss(0.95, 0.8, 5200, 0.7, 0.03);
  },
  // тихий фон: гул зала и редкий звон посуды
  amb: null,
  ambient(want) {
    if (this.amb && (!want || !this.on)) {
      const a = this.amb; this.amb = null; clearTimeout(a.timer);
      try { a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); a.src.stop(this.ctx.currentTime + 1); } catch (_) {}
      return;
    }
    if (this.amb || !want || !this.on || !this.ctx || this.ctx.state !== "running") return;
    const src = this.noise(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = "lowpass"; f.frequency.value = 420; f.Q.value = 0.4;
    g.gain.value = 0; g.gain.setTargetAtTime(0.018, this.ctx.currentTime, 0.8);
    src.connect(f).connect(g).connect(this.ctx.destination); src.start();
    const amb = this.amb = { src, g, timer: 0 };
    const clink = () => {
      if (this.amb !== amb) return;
      const base = 1800 + Math.random() * 1400;
      this.tone("clink", [base, base * 1.34], { type: "sine", vol: 0.008 + Math.random() * 0.008, len: 0.18, gap: 0.03 });
      amb.timer = setTimeout(clink, 2200 + Math.random() * 5200);
    };
    amb.timer = setTimeout(clink, 1500);
  },
};

window.Sound = Sound;
