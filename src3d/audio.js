// audio.js — all sound is synthesised at runtime with the WebAudio API (no files).
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.noiseBuf = null;
  }

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);

      // shared noise buffer
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      this.startSurf();
    } catch (e) {
      this.ctx = null;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.55 : 0;
  }

  noise(dur, gain, filterType, freq, q = 1) {
    if (!this.ctx || !this.enabled) return null;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
    return { src, f, g };
  }

  tone(freq, dur, gain, type = 'sine', slideTo = null) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  startSurf() {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    // slow swell
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lg = this.ctx.createGain();
    lg.gain.value = 0.03;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
  }

  shot(kind) {
    if (!this.ctx || !this.enabled) return;
    if (kind === 'mg') this.noise(0.09, 0.1, 'bandpass', 1800, 1.6);
    else if (kind === 'tank') { this.noise(0.35, 0.32, 'lowpass', 900); this.tone(90, 0.3, 0.22, 'square', 45); }
    else if (kind === 'at') { this.noise(0.28, 0.26, 'bandpass', 700, 0.9); this.tone(120, 0.25, 0.18, 'sawtooth', 60); }
    else if (kind === 'flak') { this.noise(0.3, 0.24, 'bandpass', 500, 0.8); }
    else if (kind === 'flame') this.noise(0.4, 0.12, 'lowpass', 1200);
    else this.noise(0.18, 0.16, 'bandpass', 1100, 1.2);
  }

  boom(size = 1) {
    if (!this.ctx || !this.enabled) return;
    this.noise(0.9 * size, 0.5, 'lowpass', 380);
    this.tone(60 / size, 0.7 * size, 0.35, 'sine', 26);
  }

  splash() {
    this.noise(0.5, 0.18, 'highpass', 700);
  }

  plane() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.2;
    f.frequency.setValueAtTime(240, t);
    f.frequency.linearRampToValueAtTime(680, t + 1.2);
    f.frequency.linearRampToValueAtTime(200, t + 2.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.8);
    g.gain.linearRampToValueAtTime(0, t + 2.8);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 3);
  }

  engine() {
    if (!this.ctx || !this.enabled) return;
    this.tone(48, 1.4, 0.06, 'sawtooth', 42);
  }
}
