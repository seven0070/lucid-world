'use client';

import { clampVolume, computeBinauralPair } from './lucid-wave-engine';

/**
 * Browser-only Web Audio API binaural wave & Targeted Lucidity Reactivation (TLR) chime synthesizer.
 * Uses smooth gain ramps and strict volume caps (max 0.35) so night cues never startle the sleeper.
 */
export class LucidWaveSynth {
  private ctx: AudioContext | null = null;
  private leftOsc: OscillatorNode | null = null;
  private rightOsc: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startWave(baseHz: number, beatHz: number, volume: number): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    this.stopWave();

    const pair = computeBinauralPair(baseHz, beatHz);
    const safeVol = clampVolume(volume);
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(safeVol, now + 1.2);
    master.connect(filter);

    const leftOsc = ctx.createOscillator();
    const rightOsc = ctx.createOscillator();
    leftOsc.type = 'sine';
    rightOsc.type = 'sine';
    leftOsc.frequency.setValueAtTime(pair.leftHz, now);
    rightOsc.frequency.setValueAtTime(pair.rightHz, now);

    if (typeof ctx.createStereoPanner === 'function') {
      const leftPan = ctx.createStereoPanner();
      const rightPan = ctx.createStereoPanner();
      leftPan.pan.setValueAtTime(-1, now);
      rightPan.pan.setValueAtTime(1, now);
      leftOsc.connect(leftPan).connect(master);
      rightOsc.connect(rightPan).connect(master);
    } else {
      leftOsc.connect(master);
      rightOsc.connect(master);
    }

    leftOsc.start(now);
    rightOsc.start(now);

    this.leftOsc = leftOsc;
    this.rightOsc = rightOsc;
    this.masterGain = master;
    this.filterNode = filter;
    this.isPlaying = true;
    return true;
  }

  public setInstabilityFilter(instability: number): void {
    if (!this.ctx || !this.filterNode) return;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(instability) ? instability : 0));
    const targetHz = Math.max(420, 2400 - clamped * 1950);
    this.filterNode.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.2);
  }

  /**
   * Keeps the browser AudioContext warm across multi-hour REM sleep delays using an
   * inaudible 0.00001 gain sine wave so overnight TLR cues fire reliably without startling.
   */
  public startNightKeepAlive(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (this.keepAliveOsc) return true;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(40, ctx.currentTime);
      gain.gain.setValueAtTime(0.00001, ctx.currentTime);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime);
      this.keepAliveOsc = osc;
      this.keepAliveGain = gain;
      return true;
    } catch {
      return false;
    }
  }

  public stopNightKeepAlive(): void {
    try {
      this.keepAliveOsc?.stop();
      this.keepAliveOsc?.disconnect();
      this.keepAliveGain?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.keepAliveOsc = null;
    this.keepAliveGain = null;
  }

  public updateWave(baseHz: number, beatHz: number, volume: number): void {
    if (!this.isPlaying || !this.ctx || !this.leftOsc || !this.rightOsc || !this.masterGain) {
      return;
    }
    const pair = computeBinauralPair(baseHz, beatHz);
    const safeVol = clampVolume(volume);
    const now = this.ctx.currentTime;
    this.leftOsc.frequency.setTargetAtTime(pair.leftHz, now, 0.15);
    this.rightOsc.frequency.setTargetAtTime(pair.rightHz, now, 0.15);
    this.masterGain.gain.setTargetAtTime(safeVol, now, 0.15);
  }

  public stopWave(): void {
    if (!this.ctx) {
      this.isPlaying = false;
      return;
    }
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      } catch {
        // ignore audio ramp race
      }
    }
    const l = this.leftOsc;
    const r = this.rightOsc;
    const f = this.filterNode;
    this.leftOsc = null;
    this.rightOsc = null;
    this.masterGain = null;
    this.filterNode = null;
    this.isPlaying = false;

    window.setTimeout(() => {
      try {
        l?.stop();
        r?.stop();
        l?.disconnect();
        r?.disconnect();
        f?.disconnect();
      } catch {
        // ignore already stopped
      }
    }, 350);
  }

  /**
   * Plays a gentle 3-note ascending harmonic Targeted Lucidity Reactivation (TLR) chime
   * paired with a soft 40 Hz modulated shimmer so evening rehearsal & night REM signalling
   * share the exact same acoustic signature.
   */
  public playTlrCue(
    volume: number,
    options?: { intentionText?: string | null; whisperIntention?: boolean }
  ): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const safeVol = clampVolume(volume) * 0.85;
    const now = ctx.currentTime;

    // Gentle pentatonic ascending triad (C5 -> E5 -> G5) with soft attack/decay
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.42;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(safeVol * 0.75, start + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);

      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.55);
    });

    // Subtle 40 Hz binaural shimmer underneath the chime for 2.6 seconds
    const pair = computeBinauralPair(200, 40);
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.linearRampToValueAtTime(safeVol * 0.45, now + 0.4);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    shimmerGain.connect(ctx.destination);

    const lOsc = ctx.createOscillator();
    const rOsc = ctx.createOscillator();
    lOsc.type = 'sine';
    rOsc.type = 'sine';
    lOsc.frequency.setValueAtTime(pair.leftHz, now);
    rOsc.frequency.setValueAtTime(pair.rightHz, now);

    if (typeof ctx.createStereoPanner === 'function') {
      const lp = ctx.createStereoPanner();
      const rp = ctx.createStereoPanner();
      lp.pan.setValueAtTime(-1, now);
      rp.pan.setValueAtTime(1, now);
      lOsc.connect(lp).connect(shimmerGain);
      rOsc.connect(rp).connect(shimmerGain);
    } else {
      lOsc.connect(shimmerGain);
      rOsc.connect(shimmerGain);
    }

    lOsc.start(now);
    rOsc.start(now);
    lOsc.stop(now + 2.7);
    rOsc.stop(now + 2.7);

    // Optional soft spoken intention cue via Web Speech API
    if (
      options?.whisperIntention &&
      options?.intentionText &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      window.setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(
            `Remember: ${options.intentionText}`
          );
          utter.rate = 0.82;
          utter.pitch = 0.9;
          utter.volume = Math.min(0.45, safeVol * 1.4);
          window.speechSynthesis.speak(utter);
        } catch {
          // speech synthesis optional
        }
      }, 1450);
    }

    return true;
  }

  public dispose(): void {
    this.stopWave();
    this.stopNightKeepAlive();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
