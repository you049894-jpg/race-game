/**
 * TOUGE RUSH - Procedural Web Audio Synthesizer.
 * Zero external audio files: synthesizes engine note (tuned per car archetype),
 * tire screech during drift, guardrail impacts, countdown beeps, and finish chime.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.oscSub = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Build reusable white noise buffer for tire screech & impacts.
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Multi-oscillator engine synth.
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 2.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 60;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 120;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'square';
      this.oscSub.frequency.value = 30;

      const osc1Gain = this.ctx.createGain();
      osc1Gain.gain.value = 0.34;
      const osc2Gain = this.ctx.createGain();
      osc2Gain.gain.value = 0.25;
      const oscSubGain = this.ctx.createGain();
      oscSubGain.gain.value = 0.14;

      this.osc1.connect(osc1Gain).connect(this.engineFilter);
      this.osc2.connect(osc2Gain).connect(this.engineFilter);
      this.oscSub.connect(oscSubGain).connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain).connect(this.master);

      this.osc1.start();
      this.osc2.start();
      this.oscSub.start();

      // Looped tire screech noise through resonant bandpass filter.
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuffer;
      screechSrc.loop = true;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1320;
      this.screechFilter.Q.value = 6.5;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;

      screechSrc.connect(this.screechFilter).connect(this.screechGain).connect(this.master);
      screechSrc.start();

      this.initialized = true;
    } catch {
      this.initialized = false;
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  isMuted() {
    return this.muted;
  }

  update(physics, spec, throttle, active) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1.08, physics.rpm / spec.redlineRpm));
    const baseHz = (spec.engineBaseHz || 60) * (0.72 + rpmNorm * 2.55);
    const harm = spec.engineHarmonic || 2.0;

    this.osc1.frequency.setTargetAtTime(baseHz, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseHz * harm, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03);

    const loadFactor = 0.42 + (throttle || 0) * 0.58;
    const filterFreq = 260 + rpmNorm * 1450 * loadFactor;
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.04);

    const targetEngGain = 0.14 + rpmNorm * 0.18 + (throttle || 0) * 0.09;
    this.engineGain.gain.setTargetAtTime(targetEngGain, now, 0.05);

    // Tire screech scaled by drift intensity & gutter hook.
    const driftVol = physics.driftIntensity > 0.08
      ? Math.min(0.24, (physics.driftIntensity - 0.05) * 0.28)
      : 0;
    this.screechGain.gain.setTargetAtTime(driftVol, now, 0.04);
    const screechHz = 1120 + physics.driftIntensity * 420 + (physics.gutterHook ? 180 : 0);
    this.screechFilter.frequency.setTargetAtTime(screechHz, now, 0.05);
  }

  playImpact(strength = 0.5) {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.65, Math.max(0.12, strength * 0.55));

    // Metallic thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(140 + strength * 60, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    thudGain.gain.setValueAtTime(vol, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(thudGain).connect(this.master);
    thud.start(now);
    thud.stop(now + 0.22);

    // Scrape noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(nGain).connect(this.master);
    src.start(now);
    src.stop(now + 0.26);
  }

  playCountdownBeep(go = false) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = go ? 'sawtooth' : 'sine';
    const freq = go ? 880 : 440;
    const dur = go ? 0.42 : 0.18;
    osc.frequency.setValueAtTime(freq, now);
    if (go) {
      osc.frequency.setValueAtTime(1174.66, now + 0.08);
    }
    gain.gain.setValueAtTime(go ? 0.28 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playSectorChime() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playFinishChime() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  playNearMiss() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playHorn() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Brief dual-tone Japanese car horn (400Hz + 500Hz)
    [400, 500].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(filter).connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.28);
    });
  }

  playShiftClick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.05);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playGearGrind() {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.14);
    oscGain.gain.setValueAtTime(0.16, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(oscGain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.15);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 3.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter).connect(nGain).connect(this.master);
    src.start(now);
    src.stop(now + 0.15);
  }
}
