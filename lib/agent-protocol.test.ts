import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAgentActions,
  buildWorldPerceptionPrompt,
  generateAgentSnippets,
  LUCID_AGENT_TOOLS,
  validateAgentAction,
  validateAgentActionBatch,
} from './agent-protocol';
import { INITIAL_ENVIRONMENT, INITIAL_PHYSICS } from './dream-math';

test('validateAgentAction accepts valid tool calls and clamps coordinates/physics safely', () => {
  const spawned = validateAgentAction({
    type: 'spawn_entity',
    kind: 'temple',
    name: 'Astral Sanctuary',
    x: 999,
    z: -999,
    scale: 10,
    finish: 'gold',
  });
  assert.ok(spawned && spawned.type === 'spawn_entity');
  assert.equal(spawned.x, 65);
  assert.equal(spawned.z, -65);
  assert.equal(spawned.scale, 2.2);
  assert.equal(spawned.finish, 'gold');

  const phys = validateAgentAction({
    name: 'set_physics',
    arguments: { gravity: -9, timeScale: 99, spatialWarp: 4 },
  });
  assert.ok(phys && phys.type === 'set_physics');
  assert.equal(phys.gravity, -1.5);
  assert.equal(phys.timeScale, 3.0);
  assert.equal(phys.spatialWarp, 1);

  assert.equal(validateAgentAction({ type: 'spawn_entity', kind: 'unknown_hack' }), null);
  assert.equal(validateAgentAction({ type: 'exec_shell', cmd: 'rm -rf' }), null);
});

test('applyAgentActions builds a custom world from blank canvas and supports transform/remove/clear', () => {
  const blankState = {
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    lucidityScore: 88,
  };

  const { actions, rejectedCount } = validateAgentActionBatch([
    { type: 'set_environment', atmosphere: 'cosmos', terrain: 'dunes', weather: 'fireflies' },
    { type: 'set_physics', gravity: 0, timeScale: 0.6, spatialWarp: 0.3 },
    { type: 'spawn_entity', kind: 'temple', name: 'Starlight Shrine', x: 0, z: -12, finish: 'obsidian' },
    { type: 'spawn_entity', kind: 'sage', name: 'Dream Guide', x: 0, z: -12, finish: 'gold' },
    { type: 'transform_entity', targetNameOrId: 'Starlight Shrine', finish: 'quartz', scale: 1.5 },
    { type: 'dream_thought', agentName: 'Tester', thought: 'I am lucid.', lucidityDelta: 5 },
    { type: 'bad_action' },
  ]);

  assert.equal(rejectedCount, 1);
  assert.equal(actions.length, 6);

  const next = applyAgentActions(blankState, actions);
  assert.equal(next.environment.atmosphere, 'cosmos');
  assert.equal(next.environment.terrain, 'dunes');
  assert.equal(next.physics.gravity, 0);
  assert.equal(next.entities.length, 2);
  assert.equal(next.entities[0].finish, 'quartz');
  assert.equal(next.entities[0].scale, 1.5);
  assert.equal(next.lucidityScore, 93);
  // Anti-overlap should push second entity away from first
  const dist = Math.hypot(
    next.entities[0].position.x - next.entities[1].position.x,
    next.entities[0].position.z - next.entities[1].position.z
  );
  assert.ok(dist >= 3.0, 'spawned agent entities should not overlap');

  const afterRemove = applyAgentActions(next, [
    { type: 'remove_entity', targetNameOrId: 'Dream Guide' },
  ]);
  assert.equal(afterRemove.entities.length, 1);

  const afterClear = applyAgentActions(afterRemove, [{ type: 'clear_world' }]);
  assert.equal(afterClear.entities.length, 0);
  assert.equal(afterClear.environment.atmosphere, 'blank');
});

test('perception prompt and external agent snippets include live context and tool schemas', () => {
  assert.ok(LUCID_AGENT_TOOLS.length >= 6);
  const prompt = buildWorldPerceptionPrompt(
    {
      entities: [],
      environment: { ...INITIAL_ENVIRONMENT },
      physics: { ...INITIAL_PHYSICS },
      lucidityScore: 88,
    },
    'Surreal Architect',
    'Build a floating observatory',
    1
  );
  assert.match(prompt, /blank, infinite, neutral canvas/i);
  assert.match(prompt, /Build a floating observatory/);

  const snippets = generateAgentSnippets('https://example.app', 'lucid-abc', 'lw_secret');
  assert.match(snippets.curl, /Authorization: Bearer lw_secret/);
  assert.match(snippets.python, /lucid-abc/);
  assert.match(snippets.typescript, /schema=1/);
});
