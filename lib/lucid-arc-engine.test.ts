import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPersonalSeed,
  attemptMasteryAct,
  coinName,
  computeActSuccessProbability,
  computeDreamResistance,
  createInitialProgression,
  createSeededRng,
  formatJournalAsJsonl,
  generateNightDream,
  getBridgeReport,
  ingestMorningJournal,
  inspectDreamSlots,
  inventVocab,
  MASTERY_ACTS,
  projectDreamRingTo3D,
  renderSensoryScene,
  resolveRehearsalAnomalyCheck,
  rewardVocab,
  setSleepIntention,
  simulateMultipleNights,
  stepDreamRingWalk,
} from './lucid-arc-engine';

test('non-pruning vocabulary grows by invention, preserves originals, and caps reward weight at 6.0', () => {
  const rng = createSeededRng(42);
  const prog = createInitialProgression(0.85);
  const initialPlaceCount = prog.vocab.pools.place.length;

  const invented = inventVocab(prog.vocab, 'place', 1, rng);
  assert.equal(invented.isOriginal, false);
  assert.equal(invented.weight, 1.5);
  assert.equal(invented.bornDream, 1);
  assert.ok(invented.parents.length >= 1);
  assert.equal(prog.vocab.pools.place.length, initialPlaceCount + 1);
  assert.ok(coinName(rng).length >= 4);

  rewardVocab(prog.vocab, 'place', invented.name, 99);
  const updated = prog.vocab.pools.place.find((p) => p.name === invented.name);
  assert.equal(updated?.weight, 6.0, 'reward weight must cap at 6.0');
});

test('generateNightDream creates 7-11 unique ring places, anomalies, exit, and imagined self', () => {
  const rng = createSeededRng(7);
  const prog = createInitialProgression(0.85);
  const { vocab, dream } = generateNightDream(prog.vocab, 1, rng);

  assert.ok(dream.places.length >= 7 && dream.places.length <= 11);
  assert.ok(dream.newlyInventedThisNight.length >= 1 && dream.newlyInventedThisNight.length <= 3);
  assert.ok(dream.places.filter((p) => p.isExit).length === 1);
  assert.ok(dream.places.filter((p) => p.isAnomaly).length >= 2);
  assert.ok(dream.imaginedSelf.form.length > 0);
  assert.ok(computeDreamResistance(dream, vocab) >= 0.15);

  const projected = projectDreamRingTo3D(dream);
  assert.ok(projected.entities.length >= dream.places.length + 1);
});

test('anchor=0 never reaches lucidity while strong anchor=0.85 triggers realisation on anomaly leaks', () => {
  const rngZero = createSeededRng(101);
  const pZero = createInitialProgression(0);
  const { dream: dZero } = generateNightDream(pZero.vocab, 1, rngZero);
  let curZero = dZero;
  while (curZero.phase === 'dream_walk') {
    curZero = stepDreamRingWalk(curZero, 0, rngZero);
  }
  assert.equal(curZero.phase, 'woke_unlucid');
  assert.equal(curZero.lucidAtStep, null);

  const rngStrong = createSeededRng(101);
  const pStrong = createInitialProgression(0.85);
  const { dream: dStrong } = generateNightDream(pStrong.vocab, 1, rngStrong);
  let curStrong = dStrong;
  while (curStrong.phase === 'dream_walk') {
    curStrong = stepDreamRingWalk(curStrong, 0.85, rngStrong);
  }
  assert.equal(curStrong.phase, 'lucid');
  assert.ok(curStrong.lucidAtStep !== null && curStrong.lucidAtStep <= 80);
});

test('act success probability follows exact formula and mastery acts can summon places & wake with memory', () => {
  const p = computeActSuccessProbability(0.3, 0.4, 0.85, 0.0);
  // 0.30 - 0.18 + 0.085 - 0 = 0.205
  assert.equal(p, 0.205);
  assert.equal(computeActSuccessProbability(0.0, 1.0, 0.0, 1.0), 0.05);
  assert.equal(computeActSuccessProbability(1.0, 0.0, 1.0, 0.0), 0.97);

  // Force deterministic success with high skill and rng() = 0.01
  const rngGen = createSeededRng(9);
  const base = createInitialProgression(0.85);
  const { vocab, dream } = generateNightDream(base.vocab, 1, rngGen);
  let state: import('./lucid-arc-engine').ArcProgressionState = {
    ...base,
    nightNumber: 1,
    skill: 0.95,
    vocab,
    activeDream: { ...dream, phase: 'lucid' as const, lucidAtStep: 3 },
  };
  const beforePlaces = dream.places.length;
  const alwaysPass = () => 0.01;

  for (const act of MASTERY_ACTS) {
    const res = attemptMasteryAct(state, act.id, alwaysPass);
    assert.equal(res.succeeded, true);
    state = res.nextState;
  }

  assert.equal(state.activeDream?.phase, 'woke_chosen');
  assert.equal(state.activeDream?.fullMastery, true);
  assert.equal(state.activeDream?.places.length, beforePlaces + 1);
  assert.equal(state.memories.length, 1);
  assert.equal(state.memories[0].outcome, 'woke_chosen');
  assert.equal(state.milestones.firstFullMasteryNight, 1);
});

test('multi-night simulation grows vocabulary without pruning and advances skill & milestones', () => {
  const rng = createSeededRng(2027);
  const start = createInitialProgression(0.85);
  const after = simulateMultipleNights(start, 45, rng);

  assert.equal(after.nightNumber, 45);
  assert.ok(after.vocab.totalInventions >= 45, 'vocabulary must only grow across nights');
  assert.ok(after.skill > start.skill, 'lucid nights should grow control skill');
  assert.ok(after.milestones.firstLucidNight !== null);
  assert.ok(after.memories.length > 0);
  if (after.activeDream) {
    const slotInfo = inspectDreamSlots(after.activeDream, after.vocab);
    assert.ok(slotInfo.totalSlots >= 10);
  }
});

test('Bridge addPersonalSeed injects real memories at weight 3.0, rewards repeats, and never prunes', () => {
  let state = createInitialProgression(0.25);
  state = addPersonalSeed(state, 'place', 'my childhood street', 'nostalgia');
  const seeded = state.vocab.pools.place.find((p) => p.name === 'my childhood street');
  assert.ok(seeded);
  assert.equal(seeded.weight, 3.0);
  assert.equal(seeded.emotion, 'nostalgia');
  assert.equal(seeded.isPersonalSeed, true);
  assert.deepEqual(seeded.parents, ['personal-memory']);

  // Seeding again boosts weight by +1.0 instead of duplicating
  state = addPersonalSeed(state, 'place', 'my childhood street', 'warmth');
  const updated = state.vocab.pools.place.find((p) => p.name === 'my childhood street');
  assert.equal(updated?.weight, 4.0);
  assert.equal(updated?.emotion, 'warmth');
});

test('Bridge renderSensoryScene produces deterministic full-sensory cues and honors custom emotion', () => {
  const a = renderSensoryScene('my childhood street', 'lunar buoyancy (0.25g)', 'clock melted', 'nostalgia');
  const b = renderSensoryScene('my childhood street', 'lunar buoyancy (0.25g)', 'clock melted', 'nostalgia');
  assert.deepEqual(a, b);
  assert.equal(a.feeling, 'nostalgia');
  assert.equal(a.anomaly, 'clock melted');
  assert.ok(a.sight.length > 0 && a.sound.length > 0 && a.touch.length > 0 && a.balance.length > 0);
});

test('Bridge dreamer-steered rehearsal reality check catches or misses anomalies accurately', () => {
  const rng = createSeededRng(11);
  const base = createInitialProgression(0.25);
  const { vocab, dream } = generateNightDream(base.vocab, 1, rng);
  const anomalyIdx = dream.places.findIndex((p) => p.isAnomaly);
  const atAnomaly = {
    ...base,
    nightNumber: 1,
    vocab,
    activeDream: { ...dream, currentPlaceIndex: anomalyIdx },
  };

  const missed = resolveRehearsalAnomalyCheck(atAnomaly, false);
  assert.equal(missed.bridge.missedAnomalies, 1);
  assert.equal(missed.activeDream?.phase, 'dream_walk');

  const caught = resolveRehearsalAnomalyCheck(atAnomaly, true);
  assert.equal(caught.bridge.caughtAnomalies, 1);
  assert.equal(caught.activeDream?.phase, 'lucid');
});

test('Bridge morning journal feeds real signs into generator, moves anchor (+0.08 / -0.02), and exports JSONL', () => {
  let state = createInitialProgression(0.25);
  state = setSleepIntention(state, 'when I see a door, I check my hands');

  // Lucid morning report: anchor 0.25 -> 0.33, skill +0.02 for 2 acts
  const r1 = ingestMorningJournal(state, {
    text: 'I saw the clock melt in my old school and realised I was dreaming.',
    lucid: true,
    anomalies: ['clock melted'],
    places: ['old school'],
    figures: ['childhood friend'],
    emotion: 'wonder',
    acts: ['fly', 'stabilise'],
  });
  state = r1.nextState;
  assert.equal(state.anchor, 0.33);
  assert.equal(state.skill, 0.32);
  assert.equal(state.bridge.lucidReports, 1);
  assert.equal(state.bridge.caughtAnomalies, 1);
  assert.ok(state.vocab.pools.anomaly.some((a) => a.name === 'clock melted' && a.weight === 3.0));
  assert.ok(state.vocab.pools.place.some((p) => p.name === 'old school' && p.weight === 3.0));

  // Non-lucid report with missed anomaly: anchor 0.33 -> 0.31
  const r2 = ingestMorningJournal(state, {
    text: 'Walked through a hallway where doors looped back and did not notice.',
    lucid: false,
    anomalies: ['hallway looped back'],
  });
  state = r2.nextState;
  assert.equal(state.anchor, 0.31);
  assert.equal(state.bridge.missedAnomalies, 1);

  const report = getBridgeReport(state);
  assert.equal(report.intention, 'when I see a door, I check my hands');
  assert.equal(report.reports, 2);
  assert.equal(report.lucidReports, 1);
  assert.equal(report.anchor, 0.31);

  const jsonl = formatJournalAsJsonl(state.bridge.journal);
  const lines = jsonl.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]).lucid, true);
  assert.equal(JSON.parse(lines[1]).lucid, false);
});

