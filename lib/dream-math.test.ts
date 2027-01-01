import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cosineSimilarity,
  createEntityRecord,
  findSpawnPosition,
  groundHeightAt,
  parseDreamIntention,
  rankBySimilarity,
  sanitizePhysics,
  stepCharacterWander,
  stepEntityPhysics,
} from './dream-math';

test('blank terrain is strictly flat at y = 0 everywhere', () => {
  assert.equal(groundHeightAt(0, 0, 'blank'), 0);
  assert.equal(groundHeightAt(25, -18, 'blank'), 0);
  assert.equal(groundHeightAt(-100, 77, 'blank'), 0);
});

test('non-blank terrains generate deterministic heights', () => {
  const alpinePeak = groundHeightAt(35, 35, 'alpine');
  assert.ok(alpinePeak >= 0, 'alpine elevation should be non-negative');
  const oceanDeep = groundHeightAt(30, 30, 'ocean');
  assert.ok(oceanDeep < 0, 'ocean seabed outside origin shoal should be submerged');
});

test('cosineSimilarity computes exact similarity for unit and scaled vectors', () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [1, 0, 0]) - 1) < 1e-9);
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [0, 1, 0]) - 0) < 1e-9);
  assert.ok(Math.abs(cosineSimilarity([2, 2], [-2, -2]) - -1) < 1e-9);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([1, 2], [1]), 0);
});

test('rankBySimilarity sorts dream memories by highest semantic match', () => {
  const ranked = rankBySimilarity(
    [1, 0, 0],
    [
      { item: { id: 'forest' }, embedding: [0, 1, 0] },
      { item: { id: 'temple' }, embedding: [0.95, 0.05, 0] },
      { item: { id: 'ocean' }, embedding: [0.5, 0.5, 0] },
    ]
  );
  assert.equal(ranked[0].item.id, 'temple');
  assert.equal(ranked[1].item.id, 'ocean');
  assert.equal(ranked[2].item.id, 'forest');
});

test('stepEntityPhysics lifts entities under zero/inverted gravity and grounds them under Earth gravity', () => {
  const lifted = stepEntityPhysics(
    { position: { x: 0, y: 0, z: 0 }, velocityY: 0, kind: 'temple' },
    { gravity: -1.0, timeScale: 1.0, spatialWarp: 0 },
    'blank',
    0.1
  );
  assert.ok(lifted.y > 0, 'inverted gravity should lift entity upward');

  const grounded = stepEntityPhysics(
    { position: { x: 0, y: 0.05, z: 0 }, velocityY: -2, kind: 'temple' },
    { gravity: 1.0, timeScale: 1.0, spatialWarp: 0 },
    'blank',
    0.1
  );
  assert.equal(grounded.y, 0);
  assert.equal(grounded.velocityY, 0);

  const frozen = stepEntityPhysics(
    { position: { x: 0, y: 5, z: 0 }, velocityY: 2, kind: 'temple' },
    { gravity: 1.0, timeScale: 0.0, spatialWarp: 0 },
    'blank',
    0.1
  );
  assert.equal(frozen.y, 5);
  assert.equal(frozen.velocityY, 2);
});

test('stepCharacterWander advances position and respects time freeze', () => {
  const moved = stepCharacterWander({ x: 0, y: 0, z: 0 }, 0, 1.0, 'blank', 0.1, 1);
  assert.ok(moved.position.z > 0, 'character facing heading=0 should move along +Z');

  const still = stepCharacterWander({ x: 2, y: 0, z: 3 }, 0.5, 0, 'blank', 0.1, 1);
  assert.deepEqual(still.position, { x: 2, y: 0, z: 3 });
});

test('findSpawnPosition avoids overlap with existing entities', () => {
  const first = findSpawnPosition([], { x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: -1 }, 'blank', 'temple');
  const second = findSpawnPosition([{ position: first }], { x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: -1 }, 'blank', 'cottage');
  const distance = Math.hypot(first.x - second.x, first.z - second.z);
  assert.ok(distance >= 3.0, 'second spawned object should not overlap the first');
});

test('sanitizePhysics clamps out-of-range values and createEntityRecord sets character category', () => {
  const safe = sanitizePhysics({ gravity: 99, timeScale: -20, spatialWarp: 5 });
  assert.deepEqual(safe, { gravity: 2.5, timeScale: -1.0, spatialWarp: 1 });

  const sage = createEntityRecord({
    id: 'sage-1',
    kind: 'sage',
    name: 'Symbolic Guide',
    position: { x: 0, y: 0, z: 0 },
  });
  assert.equal(sage.isCharacter, true);
  assert.equal(sage.category, 'character');
});

test('parseDreamIntention maps cosmos, zero-g, ocean, warp, and fallback prompts deterministically', () => {
  const cosmos = parseDreamIntention(
    'A cosmos observatory with a gold geometry orrery, ringed planet, symbolic guide, and zero-g float'
  );
  assert.equal(cosmos.atmosphere, 'cosmos');
  assert.equal(cosmos.gravity, 0);
  assert.ok(cosmos.entities.some((e) => e.kind === 'orrery'));
  assert.ok(cosmos.entities.some((e) => e.kind === 'planet'));
  assert.ok(cosmos.entities.some((e) => e.kind === 'sage'));

  const ocean = parseDreamIntention(
    'A calm ocean sanctuary with an ancient tree, dream wanderer, mist, and frozen time'
  );
  assert.equal(ocean.atmosphere, 'ocean');
  assert.equal(ocean.terrain, 'ocean');
  assert.equal(ocean.timeScale, 0);
  assert.ok(ocean.entities.some((e) => e.kind === 'tree'));
  assert.ok(ocean.entities.some((e) => e.kind === 'wanderer'));

  const warped = parseDreamIntention(
    'A twilight mountain temple with inverted gravity and surreal spatial warp'
  );
  assert.equal(warped.atmosphere, 'twilight');
  assert.equal(warped.terrain, 'alpine');
  assert.ok(warped.gravity < 0);
  assert.ok(warped.spatialWarp > 0);
  assert.ok(warped.entities.some((e) => e.kind === 'temple'));

  const fallback = parseDreamIntention('Quiet contemplation');
  assert.ok(fallback.entities.length >= 2, 'generic prompt should produce a balanced starter trio');
});

