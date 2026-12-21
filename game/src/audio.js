// Procedural WebAudio: twin radial engines, slipstream wind, ring chimes,
// the crate release clunk, camera shutter and a soft touchdown thump.
// No audio files; everything is synthesised and starts on a user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = [];
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);
    // Two detuned sawtooth radials through a lowpass, plus a sub thump.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 520;
    engineFilter.Q.value = 2.2;
    this.engineGain.connect(engineFilter).connect(this.master);
    for (const detune of [-9, 7]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 62;
      osc.detune.value = detune;
      osc.connect(this.engineGain);
      osc.start();
      this.engineOsc.push(osc);
    }
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = 41;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    sub.connect(subGain).connect(this.engineGain);
    sub.start();
    this.engineOsc.push(sub);
    this.engineFilter = engineFilter;
    // Slipstream: looped filtered noise that grows with airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();
  }

  update(throttle, speedKt, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.32 + throttle * 0.68 : 0.22;
    for (const osc of this.engineOsc) {
      osc.frequency.setTargetAtTime(38 + rpm * 74, t, 0.09);
    }
    this.engineFilter.frequency.setTargetAtTime(320 + rpm * 760, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.16, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.2, speedKt / 900), t, 0.2);
    this.windFilter.frequency.setTargetAtTime(480 + speedKt * 5.2, t, 0.2);
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.16, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  ringChime(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.5, "sine", 0.18);
    setTimeout(() => this.tone(base * 1.5, 0.65, "sine", 0.14), 90);
  }
  dropClunk() { this.tone(150, 0.22, "triangle", 0.3, 62); }
  shutter() {
    this.tone(2100, 0.05, "square", 0.07, 900);
    setTimeout(() => this.tone(1500, 0.07, "square", 0.06, 700), 70);
  }
  touchdown(soft) { this.tone(soft ? 96 : 70, 0.4, "sine", soft ? 0.22 : 0.4, 40); }
  stallHorn(on) {
    if (!this.ctx) return;
    if (on && !this.hornOsc) {
      this.hornOsc = this.ctx.createOscillator();
      this.hornOsc.type = "square";
      this.hornOsc.frequency.value = 1180;
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0.035;
      this.hornOsc.connect(this.hornGain).connect(this.master);
      this.hornOsc.start();
    } else if (!on && this.hornOsc) {
      this.hornOsc.stop();
      this.hornOsc = null;
    }
  }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.7, "triangle", 0.16), i * 150));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }
}
