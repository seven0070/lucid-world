import { describe, expect, test } from 'bun:test';
import {
  classifyAnomalyEffect,
  computeCameraRollTarget,
  computeInstabilityEffects,
  generateCharacterDreamReply,
  getPlaqueVariants,
  stepLookAwayHysteresis,
} from './perceptual-anomalies';
import { createInitialProgression, createSeededRng, generateNightDream } from './lucid-arc-engine';

describe('Task 4: Live 3D Perceptual Anomalies & Character Dialogue', () => {
  test('classifyAnomalyEffect maps anomaly descriptions deterministically', () => {
    expect(classifyAnomalyEffect('book text rewrites when reread')).toBe('text_mutate');
    expect(classifyAnomalyEffect('gravity tilts 30 degrees sideways')).toBe('horizon_tilt');
    expect(classifyAnomalyEffect('clocks run counter-clockwise without hands')).toBe('reverse_time');
    expect(classifyAnomalyEffect('mirrors reflect a different sky')).toBe('reverse_time');
    expect(classifyAnomalyEffect('door opens back into the room just left')).toBe('peripheral_shift');
  });

  test('stepLookAwayHysteresis prevents jitter flicker and mutates plaque once per look-away cycle', () => {
    let state = { wasLooking: false, mutationIndex: 0 };

    // Initial look directly at plaque -> latches wasLooking without mutating yet
    const r1 = stepLookAwayHysteresis(state, 0.85);
    expect(r1.mutated).toBe(false);
    expect(r1.next.wasLooking).toBe(true);
    state = r1.next;

    // Jitter in deadband (0.45..0.72) must NOT mutate
    for (const d of [0.68, 0.52, 0.61, 0.71, 0.48]) {
      const r = stepLookAwayHysteresis(state, d);
      expect(r.mutated).toBe(false);
      state = r.next;
    }

    // Look clearly away (< 0.45)
    const rAway = stepLookAwayHysteresis(state, 0.2);
    expect(rAway.mutated).toBe(false);
    expect(rAway.next.wasLooking).toBe(false);
    state = rAway.next;

    // Look back (> 0.72) -> mutates plaque exactly once!
    const rBack = stepLookAwayHysteresis(state, 0.82);
    expect(rBack.mutated).toBe(true);
    expect(rBack.next.mutationIndex).toBe(1);

    const variants = getPlaqueVariants('Clockless Library', 'book text rewrites when reread');
    expect(variants.length).toBeGreaterThanOrEqual(3);
    expect(variants[0]).not.toBe(variants[1]);
  });

  test('computeCameraRollTarget and computeInstabilityEffects honor reducedMotion strictly', () => {
    expect(computeCameraRollTarget('horizon_tilt', false)).toBeCloseTo(0.14, 4);
    expect(computeCameraRollTarget('horizon_tilt', true)).toBe(0);
    expect(computeCameraRollTarget('text_mutate', false)).toBe(0);

    const active = computeInstabilityEffects(0.8, false);
    expect(active.fogMultiplier).toBeGreaterThan(1.5);
    expect(active.vignetteOpacity).toBeGreaterThan(0.3);
    expect(active.swayAmplitude).toBeGreaterThan(0);
    expect(active.audioLowpassHz).toBeLessThan(1200);

    const reduced = computeInstabilityEffects(0.8, true);
    expect(reduced.swayAmplitude).toBe(0);
    expect(reduced.vignetteOpacity).toBeGreaterThan(0.3);
  });

  test('generateCharacterDreamReply returns grounded local contextual responses using dream signs', () => {
    const base = createInitialProgression(0.5);
    const { dream } = generateNightDream(base.vocab, 1, createSeededRng(7));
    const reply = generateCharacterDreamReply({
      characterName: 'Silent Cartographer',
      characterKind: 'sage',
      promptId: 'dream_sign',
      activeDream: dream,
      topDreamSigns: ['Childhood Rooftop', 'backwards clock'],
      intention: 'Next time I see a backwards clock, I realize I am dreaming.',
    });
    expect(reply.length).toBeGreaterThan(20);
    expect(reply).toContain('Childhood Rooftop');

    const replyLucid = generateCharacterDreamReply({
      characterName: 'Dream Wanderer',
      characterKind: 'wanderer',
      promptId: 'are_we_dreaming',
      activeDream: dream,
      topDreamSigns: [],
      intention: null,
    });
    expect(replyLucid.toLowerCase()).toContain('dream');
  });
});
