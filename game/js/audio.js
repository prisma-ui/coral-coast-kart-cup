// Procedural audio: engine hum that follows speed, item jingles and a
// sunny little marimba loop. All WebAudio, no files.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedPct, boosting) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 52 + speedPct * 168 + (boosting ? 34 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(360 + speedPct * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(speedPct > 0.01 ? 0.045 + speedPct * 0.05 : 0, t, 0.09);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  itemBox() { this.tone(880, 0.12, 'triangle', 0.18); this.tone(1318, 0.16, 'triangle', 0.18, 0.08); }
  boost() { this.tone(320, 0.42, 'sawtooth', 0.10, 0, 980); }
  pad() { this.tone(520, 0.3, 'square', 0.07, 0, 1180); }
  drift() { this.tone(240, 0.36, 'sawtooth', 0.08, 0, 720); }
  shield() { this.tone(660, 0.22, 'sine', 0.16); this.tone(990, 0.26, 'sine', 0.12, 0.07); }
  pop() { this.tone(980, 0.14, 'sine', 0.2, 0, 300); }
  spin() { this.tone(720, 0.55, 'triangle', 0.18, 0, 140); }
  comet() { this.tone(1180, 0.34, 'sine', 0.12, 0, 1900); }
  count(final) { this.tone(final ? 1046 : 587, final ? 0.5 : 0.22, 'square', 0.14); }
  lap() { this.tone(784, 0.14, 'triangle', 0.16); this.tone(1046, 0.2, 'triangle', 0.16, 0.1); }
  finish() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.18, i * 0.14));
  }

  // A bouncy C-major loop: bass on the beat, marimba-ish plucks above.
  music(dt, racing) {
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = racing ? 0.21 : 0.27;
    const bass = [131, 131, 175, 196, 147, 147, 175, 220];
    const lead = [523, 0, 659, 784, 0, 659, 587, 523, 440, 0, 523, 587, 659, 0, 784, 880];
    const s = this.step++;
    if (s % 2 === 0) this.tone(bass[(s / 2) % bass.length], 0.2, 'triangle', 0.10);
    const note = lead[s % lead.length];
    if (note) this.tone(note, 0.18, 'sine', 0.075);
  }
}
