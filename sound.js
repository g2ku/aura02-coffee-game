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
};

window.Sound = Sound;
