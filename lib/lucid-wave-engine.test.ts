import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVolume,
  computeBinauralPair,
  computeUltradianRemWindows,
  evaluateCueSchedule,
  formatCountdown,
  sampleBinauralEnvelope,
  WAVE_PRESETS,
} from './lucid-wave-engine';

test('computeBinauralPair computes exact stereo L/R frequencies and clamps safely', () => {
  const gamma = computeBinauralPair(200, 40);
  assert.deepEqual(gamma, { leftHz: 200, rightHz: 240, beatHz: 40 });

  const theta = computeBinauralPair(180, 6);
  assert.deepEqual(theta, { leftHz: 180, rightHz: 186, beatHz: 6 });

  const clamped = computeBinauralPair(10, 999);
  assert.equal(clamped.leftHz, 80);
  assert.equal(clamped.beatHz, 60);
  assert.equal(clamped.rightHz, 140);
});

test('clampVolume enforces sleep-safe maximum gain of 0.35', () => {
  assert.equal(clampVolume(0.95), 0.35);
  assert.equal(clampVolume(-1), 0.02);
  assert.equal(clampVolume(0.14), 0.14);
});

test('computeUltradianRemWindows generates 5 cycles for 7.5h sleep and marks cycles 3-5 for TLR cues', () => {
  const windows = computeUltradianRemWindows(7.5);
  assert.equal(windows.length, 5);
  assert.equal(windows[0].recommendedForCue, false);
  assert.equal(windows[1].recommendedForCue, false);
  assert.equal(windows[2].recommendedForCue, true);
  assert.equal(windows[4].recommendedForCue, true);
  assert.ok(windows[4].durationMin > windows[0].durationMin);
});

test('evaluateCueSchedule accurately tracks pre-delay, active cues, and completion', () => {
  const before = evaluateCueSchedule(10, 1, 0.5, 3); // first cue at 60s, interval 30s
  assert.equal(before.cuesFired, 0);
  assert.equal(before.nextCueInSec, 50);
  assert.equal(before.completed, false);

  const firstFired = evaluateCueSchedule(62, 1, 0.5, 3);
  assert.equal(firstFired.cuesFired, 1);
  assert.equal(firstFired.nextCueInSec, 28);

  const done = evaluateCueSchedule(200, 1, 0.5, 3);
  assert.equal(done.cuesFired, 3);
  assert.equal(done.nextCueInSec, null);
  assert.equal(done.completed, true);

  assert.equal(formatCountdown(3665), '1h 01m 05s');
  assert.equal(formatCountdown(null), 'Complete');
});

test('sampleBinauralEnvelope outputs normalized bounded samples for all presets', () => {
  for (const preset of WAVE_PRESETS) {
    const sample = sampleBinauralEnvelope(1.25, preset.baseHz, preset.beatHz);
    assert.ok(sample.left >= -1 && sample.left <= 1);
    assert.ok(sample.right >= -1 && sample.right <= 1);
    assert.ok(sample.combined >= -1 && sample.combined <= 1);
    assert.ok(sample.envelope >= 0 && sample.envelope <= 1);
  }
});
