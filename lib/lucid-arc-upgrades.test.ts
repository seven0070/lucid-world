import { describe, expect, test } from 'bun:test';
import {
  addPersonalSeed,
  createInitialProgression,
  createSeededRng,
  generateNightDream,
  groundDreamStability,
  ingestMorningJournal,
} from './lucid-arc-engine';

describe('Task 3: 6D Night Arc Upgrades', () => {
  test('groundDreamStability deterministically reduces instability by 0.22 without mutating imaginedSelf or failing', () => {
    const rng = createSeededRng(77);
    const base = createInitialProgression(0.75);
    const { vocab, dream } = generateNightDream(base.vocab, 1, rng);
    const lucidDream = {
      ...dream,
      phase: 'lucid' as const,
      instability: 0.78,
      failedActs: 2,
    };
    const state = { ...base, nightNumber: 1, vocab, activeDream: lucidDream };

    const { nextState, message } = groundDreamStability(state);
    expect(nextState.activeDream?.instability).toBeCloseTo(0.56, 3);
    expect(nextState.activeDream?.imaginedSelf.name).toBe(lucidDream.imaginedSelf.name);
    expect(nextState.activeDream?.failedActs).toBe(2);
    expect(nextState.activeDream?.phase).toBe('lucid');
    expect(message.toLowerCase()).toContain('ground');

    // Clamps cleanly at 0
    const calmState = {
      ...nextState,
      activeDream: { ...nextState.activeDream!, instability: 0.1 },
    };
    const clamped = groundDreamStability(calmState);
    expect(clamped.nextState.activeDream?.instability).toBe(0);
  });

  test('ingestMorningJournal handles semi-lucid (+0.03 anchor, +0.005 skill), skipped mornings, and preserves boolean compatibility', () => {
    const start = createInitialProgression(0.25);

    // Semi-lucid path
    const semiRes = ingestMorningJournal(start, {
      text: 'Almost realized when the stairwell bent.',
      lucid: false,
      lucidityLevel: 'semi',
      anomalies: ['stairwell bent'],
    });
    expect(semiRes.entry.lucid).toBe(false);
    expect(semiRes.entry.lucidityLevel).toBe('semi');
    expect(semiRes.nextState.anchor).toBeCloseTo(0.28, 3);
    expect(semiRes.nextState.skill).toBeCloseTo(0.305, 4);
    expect(semiRes.nextState.bridge.caughtAnomalies).toBe(1);

    // Skipped morning path (honest broken return channel; does not penalize anchor or inflate report count)
    const skipRes = ingestMorningJournal(semiRes.nextState, {
      text: '',
      lucid: false,
      skipped: true,
    });
    expect(skipRes.entry.skipped).toBe(true);
    expect(skipRes.nextState.anchor).toBeCloseTo(0.28, 3);
    expect(skipRes.nextState.bridge.reports).toBe(semiRes.nextState.bridge.reports);

    // Classic boolean lucid=true path stays untouched (+0.08 anchor, +0.01*acts skill)
    const fullRes = ingestMorningJournal(createInitialProgression(0.25), {
      text: 'Fully lucid flight.',
      lucid: true,
      acts: ['stabilise_self', 'fly_to_exit'],
    });
    expect(fullRes.nextState.anchor).toBeCloseTo(0.33, 3);
    expect(fullRes.nextState.skill).toBeCloseTo(0.32, 3);

    // Classic boolean lucid=false with missed anomaly drops anchor by -0.02
    const missRes = ingestMorningJournal(createInitialProgression(0.25), {
      text: 'Missed the backwards clock.',
      lucid: false,
      anomalies: ['backwards clock'],
    });
    expect(missRes.nextState.anchor).toBeCloseTo(0.23, 3);
  });

  test('generateNightDream weaves personal place and anomaly seeds into the 5D ring when present', () => {
    let prog = createInitialProgression(0.4);
    prog = addPersonalSeed(prog, 'place', 'Childhood Rooftop', 'nostalgia');
    prog = addPersonalSeed(prog, 'anomaly', 'elevator opens onto clouds', 'wonder');

    for (const seed of [11, 22, 33, 44, 55]) {
      const { dream } = generateNightDream(prog.vocab, 1, createSeededRng(seed));
      const hasPersonalPlace = dream.places.some((p) => p.name === 'Childhood Rooftop');
      const hasPersonalAnomaly = dream.places.some(
        (p) => p.isAnomaly && p.anomalyDescription === 'elevator opens onto clouds'
      );
      expect(hasPersonalPlace).toBe(true);
      expect(hasPersonalAnomaly).toBe(true);
    }
  });
});
