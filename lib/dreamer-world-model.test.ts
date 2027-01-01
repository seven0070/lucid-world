import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeLatentState,
  evaluateDreamerBranches,
  formatReplayAsJsonl,
  generateLocalImaginationBranches,
  latentDistance,
  simulateImaginedBranch,
} from './dreamer-world-model';
import { INITIAL_ENVIRONMENT, INITIAL_PHYSICS } from './dream-math';

test('encodeLatentState normalizes all 8 latent dimensions into [0, 1]', () => {
  const blank = encodeLatentState({
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    lucidityScore: 88,
  });

  for (const val of Object.values(blank)) {
    assert.ok(val >= 0 && val <= 1, `latent dimension out of bounds: ${val}`);
  }
  assert.equal(blank.density, 0);
  assert.equal(blank.gravityShift, 0);
  assert.equal(blank.spatialWarp, 0);
  assert.equal(latentDistance(blank, blank), 0);
});

test('simulateImaginedBranch predicts upward lift under inverted gravity without mutating initial state', () => {
  const initialState = {
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    lucidityScore: 88,
  };

  const result = simulateImaginedBranch(
    initialState,
    {
      id: 'b-invert',
      label: 'Inverted Test',
      hypothesis: 'Objects should rise when gravity is negative.',
      actions: [
        { type: 'set_physics', gravity: -0.6, timeScale: 1.0, spatialWarp: 0.3 },
        {
          type: 'spawn_entity',
          kind: 'temple',
          name: 'Rising Temple',
          x: 0,
          z: -14,
          scale: 1,
          finish: 'gold',
          rotationY: 0,
          note: 'test',
        },
      ],
    },
    10
  );

  assert.equal(initialState.entities.length, 0, 'initial state must stay untouched during imagination');
  assert.equal(result.predictedEntityCount, 1);
  assert.ok(result.predictedAvgAltitude > 0.5, 'negative gravity rollout should predict altitude lift');
  assert.ok(result.critic.totalValue >= 40 && result.critic.totalValue <= 100);
});

test('evaluateDreamerBranches ranks 3 generated futures and marks exactly one Critic winner', () => {
  const blankState = {
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    lucidityScore: 88,
  };

  const candidates = generateLocalImaginationBranches(blankState, 'cosmos observatory with zero-g', 1);
  assert.equal(candidates.length, 3);

  const evaluation = evaluateDreamerBranches(blankState, candidates, 8);
  assert.equal(evaluation.branches.length, 3);
  assert.ok(evaluation.winningBranchId);
  const winners = evaluation.branches.filter((b) => b.isWinner);
  assert.equal(winners.length, 1);

  const maxScore = Math.max(...evaluation.branches.map((b) => b.critic.totalValue));
  assert.equal(winners[0].critic.totalValue, maxScore);
});

test('formatReplayAsJsonl emits one valid JSON object per transition line', () => {
  const blank = encodeLatentState({
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    lucidityScore: 88,
  });

  const jsonl = formatReplayAsJsonl([
    {
      id: 't1',
      step: 1,
      timestamp: 1000,
      source: 'dreamer_local',
      branchLabel: 'Branch A',
      thought: 'Imagined a sanctuary.',
      obsLatent: blank,
      actions: [],
      actionsSummary: ['Manifested Sanctuary'],
      reward: 82,
      surprise: 0.04,
      nextObsLatent: { ...blank, density: 0.25 },
    },
  ]);

  const parsed = JSON.parse(jsonl);
  assert.equal(parsed.step, 1);
  assert.equal(parsed.reward, 82);
  assert.equal(parsed.nextObsLatent.density, 0.25);
});
