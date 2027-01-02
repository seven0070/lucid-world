import { describe, expect, test } from 'bun:test';
import {
  buildNightlyIntention,
  computeCarryPrediction,
  computeLucidityHillClimb,
  createDefaultLifeOsState,
  exportLifeOsPulseState,
  parseTelosMarkdown,
} from './lifeos-intent';
import { appendLedgerEntry, extractDreamSignProfile, type NeuroLedgerEntry } from './neuro-ledger';
import { createInitialProgression } from './lucid-arc-engine';

describe('Task 2: Browser-Native LifeOS TELOS & 4D<->5D Carry Engine', () => {
  test('parseTelosMarkdown parses MISSION, GOALS, CHALLENGES, and handles empty string cleanly', () => {
    const empty = parseTelosMarkdown('');
    expect(empty.goals).toEqual([]);
    expect(empty.mission).toBe('');

    const sampleMd = `
# TELOS — Sanath

## MISSION
Build lucid cognitive systems that deepen real human awareness.

## GOALS
- Achieve 4 stable lucid dreams every 14 days
- Design a spatial memory architecture while lucid

## CHALLENGES
- Losing dream recall before writing morning notes

## IDEAL STATE
Consistent nightly lucidity with grounded waking verification.
`;
    const parsed = parseTelosMarkdown(sampleMd);
    expect(parsed.principalName).toBe('Sanath');
    expect(parsed.mission).toContain('deepen real human awareness');
    expect((parsed.goals ?? []).length).toBeGreaterThanOrEqual(2);
    expect(parsed.goals?.[0].title).toContain('Achieve 4 stable lucid dreams');
  });

  test('buildNightlyIntention combines primary active LifeOS goal and top NeuroVault dream sign', () => {
    const lifeOs = createDefaultLifeOsState();
    lifeOs.goals = [
      {
        id: 'g1',
        title: 'Explore spatial design while lucid',
        domain: 'creative',
        currentState: '1 lucid dream/month',
        idealState: '4 lucid dreams/14d',
        dreamQuestion: 'walk through my ideal studio architecture',
        active: true,
      },
    ];
    const { chain } = appendLedgerEntry([], {
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Stairwell',
      content: 'Text rewrote on the stairwell.',
      tags: ['dream:real_journal'],
      metadata: {
        lucid: true,
        lucidity_level: 'full',
        anomalies: ['text rewrites when reread'],
      },
    });
    const profile = extractDreamSignProfile(chain);
    const phrase = buildNightlyIntention(lifeOs, profile);
    expect(phrase.toLowerCase()).toContain('text rewrites when reread');
    expect(phrase.toLowerCase()).toContain('walk through my ideal studio architecture');
  });

  test('computeLucidityHillClimb handles empty ledger cleanly and computes weighted progress + 4D<->5D carry delta', () => {
    const lifeOs = createDefaultLifeOsState();
    const arc = createInitialProgression(0.25);
    const nowMs = Date.parse('2027-01-10T12:00:00.000Z');

    // Empty ledger -> zeroed, no NaN, carryDelta null
    const emptyReport = computeLucidityHillClimb([], lifeOs, arc, nowMs);
    expect(emptyReport.fullLucid14d).toBe(0);
    expect(emptyReport.semiLucid14d).toBe(0);
    expect(emptyReport.progressPct).toBe(0);
    expect(Number.isNaN(emptyReport.progressPct)).toBe(false);
    expect(emptyReport.carryPrediction.carryDelta).toBeNull();

    // Populated 14-day ledger with full, semi, and skipped mornings
    let chain: NeuroLedgerEntry[] = [];
    chain = appendLedgerEntry(chain, {
      timestamp_utc: '2027-01-08T07:00:00.000Z',
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Skipped morning',
      content: '(Skipped morning journal)',
      tags: ['dream:real_journal'],
      metadata: { lucid: false, lucidity_level: 'none', journaled: false, recall_score: 0.15 },
    }).chain;
    chain = appendLedgerEntry(chain, {
      timestamp_utc: '2027-01-09T07:00:00.000Z',
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Semi-lucid mirror',
      content: 'Almost realized when the mirror showed stars.',
      tags: ['dream:real_journal', 'dream:semi_lucid'],
      metadata: {
        lucid: false,
        lucidity_level: 'semi',
        journaled: true,
        recall_score: 0.72,
        anomalies: ['mirror showed stars'],
      },
    }).chain;
    chain = appendLedgerEntry(chain, {
      timestamp_utc: '2027-01-10T07:00:00.000Z',
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Full lucid flight',
      content: 'Caught rewriting sign, stabilized hands, flew above the ocean.',
      tags: ['dream:real_journal'],
      metadata: {
        lucid: true,
        lucidity_level: 'full',
        journaled: true,
        recall_score: 0.92,
        anomalies: ['text rewrites when reread'],
      },
    }).chain;

    const carry = computeCarryPrediction(chain);
    expect(carry.journaledMornings).toBe(2);
    expect(carry.skippedMornings).toBe(1);
    expect(carry.carryDelta).toBeCloseTo(0.67, 2);

    const report = computeLucidityHillClimb(chain, lifeOs, arc, nowMs);
    expect(report.fullLucid14d).toBe(1);
    expect(report.semiLucid14d).toBe(1);
    // Target is 4 -> (1 + 0.5) / 4 = 37.5% -> 38%
    expect(report.progressPct).toBe(38);
    expect(report.recallStreakDays).toBe(2);

    const pulse = exportLifeOsPulseState(lifeOs, arc, chain, nowMs);
    expect(pulse.version).toBe('1.0');
    expect(pulse.source).toBe('lucid-world');
    expect(pulse.lucidityHillClimb.fullLucid14d).toBe(1);
    expect(pulse.carryPrediction.carryDelta).toBeCloseTo(0.67, 2);
  });
});
