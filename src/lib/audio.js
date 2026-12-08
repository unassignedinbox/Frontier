// ---------------------------------------------------------------------------
// lib/audio.js — procedural battlefield sound
//
// No sample files: every sound is synthesised with WebAudio (noise buffers,
// oscillators, filters). This keeps the repo binary-free and lets us modulate
// everything — distance, obstruction, suppression — continuously.
// ---------------------------------------------------------------------------
export class BattleAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.noiseBuffer = null;
    this.activeLoops = new Set();
    this.volumes = { master: 0.7, weapons: 0.8, ambient: 0.6 };
    // A busy beach fires hundreds of rounds a second. Without a voice budget the
    // WebAudio graph is the first thing to die, so each weapon class gets a
    // minimum interval between audible reports, and at most N voices at once.
    this._lastVoice = new Map();
    this._voices = 0;
    this._maxVoices = 22;
    this.cadence = { rifle: 0.045, mg: 0.075, cannon: 0.3, explosion: 0.12, artillery: 0.16 };
  }

  /** True when this weapon class may make a sound right now. */
  _may(kind) {
    if (!this.ctx || this.muted) return false;
    if (this._voices >= this._maxVoices) return false;
    const now = this.ctx.currentTime;
    const last = this._lastVoice.get(kind) ?? -1;
    if (now - last < (this.cadence[kind] ?? 0.05)) return false;
    this._lastVoice.set(kind, now);
    this._voices++;
    // voices are short; release the slot on the next tick
    window.setTimeout(() => { this._voices = Math.max(0, this._voices - 1); }, 260);
    return true;
  }

  async init() {
    if (this.ctx) return this;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return this;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(this.ctx.destination);
    this.noiseBuffer = this._makeNoise(3.2);
    this.enabled = true;
    // ambient surf bed
    this.surf = this._startSurf();
    this.fadeIn(2.5);
    return this;
  }

  fadeIn(sec = 2) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.linearRampToValueAtTime(this.volumes.master, now + sec);
  }

  setMute(muted) {
    if (!this.ctx) return;
    this.muted = muted;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.linearRampToValueAtTime(muted ? 0.0001 : this.volumes.master, now + 0.25);
  }

  setVolume(kind, v) {
    this.volumes[kind] = v;
    if (kind === 'master' && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
    }
    if (this.loops) {
      for (const l of this.loops) l.setVolume?.(v);
    }
  }

  _makeNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.97 * last + 0.03 * white;
      d[i] = white * 0.7 + last * 0.9;
    }
    return buf;
  }

  _startSurf() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.12;
    // slow surge — LFO on gain
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.055;
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start();
    src.connect(lp).connect(g).connect(this.master);
    src.start();
    const loop = {
      stop: () => { try { src.stop(); } catch (e) { /* already stopped */ } },
      setVolume: (v) => { g.gain.value = 0.12 * v; },
    };
    this.loops = this.loops || new Set();
    this.loops.add(loop);
    return loop;
  }

  /** Small noise burst through a filter — used for small arms. */
  _burst({ dur = 0.08, freq = 900, q = 1.2, gain = 0.4, type = 'lowpass', delay = 0, attack = 0.001, pan = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.18;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; src.connect(f).connect(g).connect(p).connect(this.master); }
    else src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ---------------------------------------------------------------- weapons
  rifle(pan = 0, dist = 1) {
    if (!this._may('rifle')) return;
    const k = 1 / (1 + dist * 0.0018);
    this._burst({ dur: 0.1, freq: 1700 * k + 300, q: 0.9, gain: 0.28 * k, pan });
    this._burst({ dur: 0.22, freq: 240, gain: 0.14 * k, delay: 0.004, pan });
  }

  machineGun(pan = 0, dist = 1) {
    if (!this._may('mg')) return;
    const k = 1 / (1 + dist * 0.0018);
    for (let i = 0; i < 6; i++) {
      this._burst({ dur: 0.06, freq: 1300 * k + 400, gain: 0.2 * k, delay: i * 0.058, pan: pan + (Math.random() - 0.5) * 0.1 });
    }
  }

  crabMG42(pan = 0, dist = 1) {
    if (!this._may('mg')) return;
    const k = 1 / (1 + dist * 0.0012);
    for (let i = 0; i < 14; i++) {
      this._burst({ dur: 0.035, freq: 2100 * k + 500, q: 2.4, gain: 0.16 * k, delay: i * 0.029, pan, type: 'bandpass' });
    }
  }

  cannon(pan = 0, dist = 1) {
    if (!this._may('cannon')) return;
    const k = 1 / (1 + dist * 0.0014);
    this._burst({ dur: 0.7, freq: 180, gain: 0.55 * k, pan });
    this._burst({ dur: 0.3, freq: 900, gain: 0.28 * k, delay: 0.01, pan });
  }

  artillery(pan = 0, dist = 1) {
    if (!this._may('artillery')) return;
    const k = 1 / (1 + dist * 0.0007);
    this._burst({ dur: 1.4, freq: 90, q: 0.7, gain: 0.75 * k, pan });
    this._burst({ dur: 0.9, freq: 400, gain: 0.3 * k, delay: 0.02, pan });
    this._burst({ dur: 2.4, freq: 60, gain: 0.22 * k, delay: 0.25, pan });
  }

  explosion(pan = 0, dist = 1, size = 1) {
    if (!this._may('explosion')) return;
    const k = size / (1 + dist * 0.0011);
    this._burst({ dur: 1.1 * size, freq: 120, q: 0.6, gain: 0.6 * k, pan });
    this._burst({ dur: 0.5 * size, freq: 700, gain: 0.25 * k, delay: 0.01, pan });
    this._burst({ dur: 2.0 * size, freq: 45, gain: 0.2 * k, delay: 0.18, pan });
  }

  splash(pan = 0, dist = 1) {
    const k = 1 / (1 + dist * 0.0018);
    this._burst({ dur: 0.5, freq: 500, q: 3, gain: 0.2 * k, pan, type: 'highpass' });
  }

  /** Occasional distant explosion bed so the horizon always feels at war. */
  distantBarrage() {
    const pan = (Math.random() - 0.5) * 1.4;
    const size = 0.35 + Math.random() * 0.7;
    this.explosion(pan * 0.8, 400 + Math.random() * 900, size);
  }

  /** Whistle of incoming artillery — a falling sine. */
  incomingWhistle(delay = 0, pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1500, t0);
    o.frequency.exponentialRampToValueAtTime(280, t0 + 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.16, t0 + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.45);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + 1.5);
  }

  /** Boat engine drone, adjustable pitch — attach to a moving LCVP. */
  boatEngine() {
    if (!this.ctx) return { stop() {}, setThrottle() {}, setVolume() {} };
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 130;
    bp.Q.value = 3;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const g = ctx.createGain();
    g.gain.value = 0.0;
    const og = ctx.createGain();
    og.gain.value = 0.05;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      src.connect(bp).connect(g).connect(pan).connect(this.master);
      osc.connect(og).connect(pan);
    } else {
      src.connect(bp).connect(g).connect(this.master);
      osc.connect(og).connect(this.master);
    }
    src.start();
    osc.start();
    const loop = {
      stop: () => {
        try { src.stop(); osc.stop(); } catch (e) { /* stopped */ }
      },
      setThrottle: (v) => {
        bp.frequency.value = 100 + v * 140;
        osc.frequency.value = 45 + v * 30;
        g.gain.value = 0.05 + v * 0.1;
      },
      setPan: (v) => { if (pan) pan.pan.value = v; },
      setVolume: (v) => { og.gain.value = 0.05 * v; },
    };
    this.activeLoops.add(loop);
    return loop;
  }

  /** Aircraft engine: a double oscillator with doppler-ish drift. */
  aircraftEngine() {
    if (!this.ctx) return { stop() {}, setPitch() {}, setPan() {} };
    const ctx = this.ctx;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square';
    o1.frequency.value = 72; o2.frequency.value = 110;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { o1.connect(lp); o2.connect(lp); lp.connect(g).connect(pan).connect(this.master); }
    else { o1.connect(lp); o2.connect(lp); lp.connect(g).connect(this.master); }
    o1.start(); o2.start();
    const loop = {
      stop: () => { try { o1.stop(); o2.stop(); } catch (e) { /* stopped */ } },
      setPitch: (v) => { o1.frequency.value = 60 + v * 50; o2.frequency.value = 95 + v * 70; },
      setGain: (v) => { g.gain.value = v * 0.09; },
      setPan: (v) => { if (pan) pan.pan.value = v; },
    };
    this.activeLoops.add(loop);
    return loop;
  }

  /** UI tick used by the tactical table. */
  click() {
    this._burst({ dur: 0.04, freq: 2400, gain: 0.12, type: 'bandpass', q: 3 });
  }

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    for (const f of [110, 165]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.1, t0 + 0.15);
      g.gain.setTargetAtTime(0.0001, t0 + 1.1, 0.2);
      o.connect(g).connect(this.master);
      o.start(t0);
      o.stop(t0 + 2.2);
    }
  }

  dispose() {
    this.loops?.forEach((l) => l.stop?.());
    this.activeLoops.forEach((l) => l.stop?.());
    this.ctx?.close?.();
    this.ctx = null;
  }
}

export const audio = new BattleAudio();
