import { describe, expect, test } from 'bun:test';
import {
  computeEffectiveFirstCueMin,
  DEFAULT_NIGHT_SIGNAL_CONFIG,
  evaluateCueSchedule,
  SSILD_PHASES,
  tuneTlrFromOutcome,
} from './lucid-wave-engine';

describe('Task 5: Overnight Bedside TLR, Sleep-Onset & WBTB/SSILD', () => {
  test('computeEffectiveFirstCueMin adds sleep-onset offset for real sleep delays and skips it for <1m demo tests', () => {
    expect(
      computeEffectiveFirstCueMin({ firstCueDelayMin: 240, sleepOnsetDelayMin: 20 })
    ).toBe(260);
    // 15s demo test (0.25 min) must NOT be delayed by 20 minutes!
    expect(
      computeEffectiveFirstCueMin({ firstCueDelayMin: 0.25, sleepOnsetDelayMin: 25 })
    ).toBe(0.25);
  });

  test('tuneTlrFromOutcome adjusts volume within [0.02, 0.35] and shifts REM delay on missed cues', () => {
    // Woke me up -> lowers volume by 0.03, floored at 0.02
    const woke = tuneTlrFromOutcome(
      { ...DEFAULT_NIGHT_SIGNAL_CONFIG, volume: 0.04 },
      'woke_me_up'
    );
    expect(woke.nextConfig.volume).toBe(0.02);

    // Missed -> raises volume by 0.02, strictly capped at 0.35, shifts firstCueDelayMin
    const missed = tuneTlrFromOutcome(
      { ...DEFAULT_NIGHT_SIGNAL_CONFIG, volume: 0.34, firstCueDelayMin: 240 },
      'missed'
    );
    expect(missed.nextConfig.volume).toBe(0.35);
    expect(missed.nextConfig.firstCueDelayMin).not.toBe(240);

    // Heard in dream -> preserves optimal parameters
    const ideal = tuneTlrFromOutcome(
      { ...DEFAULT_NIGHT_SIGNAL_CONFIG, volume: 0.14, firstCueDelayMin: 240 },
      'heard_in_dream'
    );
    expect(ideal.nextConfig.volume).toBe(0.14);
    expect(ideal.nextConfig.firstCueDelayMin).toBe(240);
  });

  test('evaluateCueSchedule settles cleanly after overnight wall-clock jump and SSILD_PHASES has 3 senses', () => {
    const status = evaluateCueSchedule(36000, 260, 15, 4);
    expect(status.completed).toBe(true);
    expect(status.cuesFired).toBe(4);
    expect(status.nextCueInSec).toBeNull();

    expect(SSILD_PHASES.length).toBe(3);
    expect(SSILD_PHASES.every((p) => p.durationSec >= 20 && p.instruction.length > 10)).toBe(true);
  });

  test('ScreenWakeLockController releases pending sentinel if release() is called before acquire() resolves', async () => {
    const { ScreenWakeLockController } = await import('./wake-lock');
    let releasedCount = 0;
    const holder: {
      resolve: ((s: { released: boolean; release: () => Promise<void> }) => void) | null;
    } = { resolve: null };
    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        wakeLock: {
          request: () =>
            new Promise((resolve) => {
              holder.resolve = resolve;
            }),
        },
      },
    });
    try {
      const ctrl = new ScreenWakeLockController();
      const acqPromise = ctrl.acquire();
      await ctrl.release();
      holder.resolve?.({
        released: false,
        release: async () => {
          releasedCount += 1;
        },
      });
      await acqPromise;
      expect(releasedCount).toBe(1);
      expect(ctrl.getStatus()).toBe('idle');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: origNav,
      });
    }
  });
});
