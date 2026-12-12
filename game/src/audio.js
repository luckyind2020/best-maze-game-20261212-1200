// Synthesised WebAudio sound: no audio files, everything is oscillators and noise
// shaped into footsteps, shard chimes, gate bells, wisp stings and a win arpeggio.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Browsers require a user gesture; call this from the first click or key press. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbience();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.12, freq = 800, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  /** Slow filtered-noise surf under everything, swelling like the tide. */
  startAmbience() {
    const len = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; data[i] = last * 3; }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(); lfo.start();
  }

  step(wet) { this.noise(0.07, { gain: wet ? 0.1 : 0.045, freq: wet ? 1400 : 600 }); }
  shard() { this.tone(1180, 0.35, { type: 'triangle', gain: 0.22 }); this.tone(1770, 0.45, { gain: 0.14, delay: 0.07 }); }
  gateOpen() { [392, 587, 784].forEach((f, i) => this.tone(f, 0.7, { type: 'triangle', gain: 0.18, delay: i * 0.13 })); }
  gateLocked() { this.tone(180, 0.18, { type: 'square', gain: 0.06, slide: -60 }); }
  wispHit() { this.tone(880, 0.4, { type: 'sawtooth', gain: 0.08, slide: -620 }); this.noise(0.25, { gain: 0.08, freq: 2200 }); }
  hint() { this.tone(990, 0.25, { type: 'triangle', gain: 0.12 }); }
  click() { this.tone(660, 0.08, { type: 'triangle', gain: 0.1 }); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.6, { type: 'triangle', gain: 0.2, delay: i * 0.12 })); }
}
