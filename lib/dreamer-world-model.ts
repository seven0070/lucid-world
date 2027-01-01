import {
  applyAgentActions,
  validateAgentActionBatch,
  type AgentAction,
  type AgentWorldStateSnapshot,
} from './agent-protocol';
import {
  groundHeightAt,
  stepCharacterWander,
  stepEntityPhysics,
} from './dream-math';
import type { AtmospherePreset, EntityKind, MaterialFinish, TerrainMode } from './dream-types';

/**
 * 8-dimensional compact latent state vector (inspired by Dreamer's RSSM latent representation).
 * All values normalized to [0, 1] so both the UI and external RL agents can inspect or train on them.
 */
export interface LatentStateVector {
  density: number;
  verticality: number;
  symmetry: number;
  life: number;
  gravityShift: number;
  timeShift: number;
  spatialWarp: number;
  moodDepth: number;
}

export interface DreamerCandidateInput {
  id: string;
  label: string;
  hypothesis: string;
  actions: AgentAction[];
}

export interface CriticScoreBreakdown {
  novelty: number;
  harmony: number;
  physicsCuriosity: number;
  coherence: number;
  totalValue: number;
}

export interface EvaluatedDreamerBranch {
  id: string;
  label: string;
  hypothesis: string;
  actions: AgentAction[];
  appliedSummary: string[];
  horizonSteps: number;
  predictedLatent: LatentStateVector;
  predictedEntityCount: number;
  predictedAtmosphere: AtmospherePreset;
  predictedTerrain: TerrainMode;
  predictedAvgAltitude: number;
  critic: CriticScoreBreakdown;
  isWinner: boolean;
}

export interface EpisodeTransition {
  id: string;
  step: number;
  timestamp: number;
  source: 'dreamer_gemini' | 'dreamer_local' | 'autonomous_gemini' | 'external_bridge';
  branchLabel: string;
  thought: string;
  obsLatent: LatentStateVector;
  actions: AgentAction[];
  actionsSummary: string[];
  reward: number;
  surprise: number;
  nextObsLatent: LatentStateVector;
}

const ATMOSPHERE_MOOD_VALUE: Record<AtmospherePreset, number> = {
  blank: 0.05,
  dawn: 0.35,
  mist: 0.5,
  ocean: 0.65,
  twilight: 0.82,
  cosmos: 0.98,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Step 1 (World Model Encoder): Compress a 3D Lucid World state snapshot into
 * a compact 8D continuous latent vector.
 */
export function encodeLatentState(state: AgentWorldStateSnapshot): LatentStateVector {
  const count = state.entities.length;
  const density = clamp01(count / 16);

  let avgY = 0;
  let characterCount = 0;
  let sumX = 0;
  for (const e of state.entities) {
    avgY += Math.max(0, e.position.y);
    sumX += e.position.x;
    if (e.isCharacter) characterCount += 1;
  }
  const verticality = count > 0 ? clamp01(avgY / count / 12) : 0;
  const life = count > 0 ? clamp01(characterCount / Math.max(3, count)) : 0;
  // Symmetry: 1.0 when horizontal center of mass is balanced near x = 0
  const meanAbsX = count > 0 ? Math.abs(sumX / count) : 0;
  const symmetry = count === 0 ? 1 : clamp01(1 - meanAbsX / 24);

  const gravityShift = clamp01(Math.abs(state.physics.gravity - 1.0) / 2.5);
  const timeShift = clamp01(Math.abs(state.physics.timeScale - 1.0) / 2.0);
  const spatialWarp = clamp01(state.physics.spatialWarp);
  const moodDepth = ATMOSPHERE_MOOD_VALUE[state.environment.atmosphere] ?? 0.5;

  return {
    density: round3(density),
    verticality: round3(verticality),
    symmetry: round3(symmetry),
    life: round3(life),
    gravityShift: round3(gravityShift),
    timeShift: round3(timeShift),
    spatialWarp: round3(spatialWarp),
    moodDepth: round3(moodDepth),
  };
}

/**
 * Euclidean L2 distance between two latent state vectors, normalized to [0, 1].
 * Used both for Novelty reward and World-Model Prediction Surprise.
 */
export function latentDistance(a: LatentStateVector, b: LatentStateVector): number {
  const diffs = [
    a.density - b.density,
    a.verticality - b.verticality,
    a.symmetry - b.symmetry,
    a.life - b.life,
    a.gravityShift - b.gravityShift,
    a.timeShift - b.timeShift,
    a.spatialWarp - b.spatialWarp,
    a.moodDepth - b.moodDepth,
  ];
  const sumSq = diffs.reduce((acc, d) => acc + d * d, 0);
  return round3(clamp01(Math.sqrt(sumSq / diffs.length) * 1.8));
}

/**
 * Step 2 (Imagination Rollout & Critic): Simulate a candidate action sequence forward
 * by `horizonSteps` inside an isolated physics/wander model without mutating the live 3D scene,
 * then compute a multi-objective Critic return V(s_{1:H}).
 */
export function simulateImaginedBranch(
  initialState: AgentWorldStateSnapshot,
  candidate: DreamerCandidateInput,
  horizonSteps = 8
): Omit<EvaluatedDreamerBranch, 'isWinner'> {
  const steps = Math.max(1, Math.min(24, Math.floor(horizonSteps)));
  const startLatent = encodeLatentState(initialState);
  const applied = applyAgentActions(initialState, candidate.actions);

  // Forward-simulate entity physics & character wandering over the imagination horizon
  let simEntities = applied.entities.map((e) => ({
    ...e,
    position: { ...e.position },
  }));
  const dt = 0.25;

  for (let h = 0; h < steps; h++) {
    simEntities = simEntities.map((ent, idx) => {
      const phys = stepEntityPhysics(
        { position: ent.position, velocityY: ent.velocityY, kind: ent.kind },
        applied.physics,
        applied.environment.terrain,
        dt
      );
      let nextPos = { x: ent.position.x, y: phys.y, z: ent.position.z };
      let nextHeading = ent.heading;
      if (ent.isCharacter) {
        const walked = stepCharacterWander(
          nextPos,
          ent.heading,
          applied.physics.timeScale,
          applied.environment.terrain,
          dt,
          idx + 1
        );
        nextPos = walked.position;
        nextHeading = walked.heading;
      }
      return {
        ...ent,
        position: nextPos,
        velocityY: phys.velocityY,
        heading: nextHeading,
      };
    });
  }

  const finalState: AgentWorldStateSnapshot = {
    entities: simEntities,
    environment: applied.environment,
    physics: applied.physics,
    lucidityScore: applied.lucidityScore,
  };

  const predictedLatent = encodeLatentState(finalState);

  // Critic Factor 1: Novelty (meaningful latent shift + archetype variety)
  const deltaLatent = latentDistance(startLatent, predictedLatent);
  const uniqueKinds = new Set(simEntities.map((e) => e.kind)).size;
  const varietyScore = clamp01(uniqueKinds / Math.max(3, Math.min(6, simEntities.length || 3)));
  const novelty = round3(clamp01(deltaLatent * 0.65 + varietyScore * 0.35));

  // Critic Factor 2: Spatial Harmony (good spacing + framed in front of camera)
  let pairCount = 0;
  let crowdPenalties = 0;
  let framedCount = 0;
  for (let i = 0; i < simEntities.length; i++) {
    const a = simEntities[i];
    if (a.position.z <= 4 && a.position.z >= -36 && Math.abs(a.position.x) <= 28) {
      framedCount += 1;
    }
    for (let j = i + 1; j < simEntities.length; j++) {
      pairCount += 1;
      const b = simEntities[j];
      const dist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
      if (dist < 4.5) crowdPenalties += 1;
    }
  }
  const spacingScore = pairCount === 0 ? 0.85 : clamp01(1 - crowdPenalties / pairCount);
  const framingScore = simEntities.length === 0 ? 0.4 : clamp01(framedCount / simEntities.length);
  const harmony = round3(clamp01(spacingScore * 0.55 + framingScore * 0.3 + predictedLatent.symmetry * 0.15));

  // Critic Factor 3: Physics Curiosity (rewards non-ordinary lucid physics without runaway instability)
  const physicsNovelty = clamp01(
    predictedLatent.gravityShift * 0.5 +
      predictedLatent.timeShift * 0.25 +
      predictedLatent.spatialWarp * 0.55
  );
  const avgAlt =
    simEntities.length > 0
      ? simEntities.reduce(
          (acc, e) => acc + Math.max(0, e.position.y - groundHeightAt(e.position.x, e.position.z, applied.environment.terrain)),
          0
        ) / simEntities.length
      : 0;
  const controlledFloat = avgAlt <= 24 ? 1 : clamp01(1 - (avgAlt - 24) / 30);
  const physicsCuriosity = round3(clamp01((0.35 + physicsNovelty * 0.65) * controlledFloat));

  // Critic Factor 4: Coherence (non-empty evolution, balanced density, distinct action count)
  const actionRichness = clamp01(candidate.actions.length / 4);
  const densitySweetSpot =
    simEntities.length === 0
      ? 0.25
      : simEntities.length <= 18
        ? clamp01(0.55 + simEntities.length / 24)
        : clamp01(1 - (simEntities.length - 18) / 30);
  const coherence = round3(clamp01(actionRichness * 0.45 + densitySweetSpot * 0.55));

  const totalValue = Math.round(
    (novelty * 0.32 + harmony * 0.28 + physicsCuriosity * 0.2 + coherence * 0.2) * 100
  );

  return {
    id: candidate.id,
    label: candidate.label,
    hypothesis: candidate.hypothesis,
    actions: candidate.actions,
    appliedSummary: applied.appliedSummary,
    horizonSteps: steps,
    predictedLatent,
    predictedEntityCount: simEntities.length,
    predictedAtmosphere: applied.environment.atmosphere,
    predictedTerrain: applied.environment.terrain,
    predictedAvgAltitude: Math.round(avgAlt * 10) / 10,
    critic: {
      novelty,
      harmony,
      physicsCuriosity,
      coherence,
      totalValue,
    },
  };
}

/**
 * Evaluate multiple imagined branches and select the highest-value Critic trajectory.
 */
export function evaluateDreamerBranches(
  initialState: AgentWorldStateSnapshot,
  candidates: DreamerCandidateInput[],
  horizonSteps = 8
): {
  currentLatent: LatentStateVector;
  branches: EvaluatedDreamerBranch[];
  winningBranchId: string | null;
} {
  const currentLatent = encodeLatentState(initialState);
  const evaluated = candidates.map((c) => simulateImaginedBranch(initialState, c, horizonSteps));

  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < evaluated.length; i++) {
    if (evaluated[i].critic.totalValue > bestScore) {
      bestScore = evaluated[i].critic.totalValue;
      bestIdx = i;
    }
  }

  const branches: EvaluatedDreamerBranch[] = evaluated.map((b, i) => ({
    ...b,
    isWinner: i === bestIdx,
  }));

  return {
    currentLatent,
    branches,
    winningBranchId: bestIdx >= 0 ? branches[bestIdx].id : null,
  };
}

/**
 * Pure deterministic local Dreamer branch generator so latent imagination rollouts
 * also work instantaneously without external API calls.
 */
export function generateLocalImaginationBranches(
  state: AgentWorldStateSnapshot,
  intention: string,
  cycleSeed = 1
): DreamerCandidateInput[] {
  const text = intention.toLowerCase();
  const offset = ((cycleSeed - 1) % 3) * 3.5;

  const prefersOcean = /ocean|sea|water|island/.test(text);
  const prefersCosmos = /cosmos|space|star|planet|orbit/.test(text);
  const prefersCity = /city|spire|tower|modern/.test(text);

  const archFinish: MaterialFinish = prefersCosmos ? 'obsidian' : prefersOcean ? 'quartz' : 'gold';
  const primaryArchKind: EntityKind = prefersCity ? 'spire' : 'temple';

  const branchA = validateAgentActionBatch([
    {
      type: 'set_environment',
      atmosphere: prefersOcean ? 'ocean' : prefersCosmos ? 'cosmos' : 'twilight',
      terrain: prefersOcean ? 'ocean' : prefersCosmos ? 'dunes' : 'alpine',
      weather: 'fireflies',
    },
    {
      type: 'set_physics',
      gravity: 0.35,
      timeScale: 0.85,
      spatialWarp: 0.15,
    },
    {
      type: 'spawn_entity',
      kind: primaryArchKind,
      name: prefersCity ? 'Lucid Spire' : 'Horizon Sanctuary',
      x: -2 + offset,
      z: -15,
      finish: archFinish,
      scale: 1.25,
    },
    {
      type: 'spawn_entity',
      kind: 'arch',
      name: 'Threshold Gate',
      x: 8 - offset * 0.5,
      z: -11,
      finish: 'gold',
      scale: 1.05,
    },
  ]).actions;

  const branchB = validateAgentActionBatch([
    {
      type: 'set_environment',
      atmosphere: 'cosmos',
      terrain: 'dunes',
      weather: 'fireflies',
    },
    {
      type: 'set_physics',
      gravity: -0.25,
      timeScale: 0.65,
      spatialWarp: 0.4,
    },
    {
      type: 'spawn_entity',
      kind: 'orrery',
      name: 'Latent Orrery',
      x: -6 + offset * 0.5,
      z: -13,
      finish: 'gold',
      scale: 1.2,
    },
    {
      type: 'spawn_entity',
      kind: 'planet',
      name: 'Imagined Ringworld',
      x: 7,
      z: -24,
      finish: 'quartz',
      scale: 1.35,
    },
    {
      type: 'spawn_entity',
      kind: 'sage',
      name: 'Lucid Observer',
      x: 5 - offset * 0.4,
      z: -10,
      finish: 'quartz',
      scale: 1.0,
    },
  ]).actions;

  const branchC = validateAgentActionBatch([
    {
      type: 'set_environment',
      atmosphere: state.environment.atmosphere === 'mist' ? 'dawn' : 'mist',
      terrain: 'meadow',
      weather: 'mist',
      spontaneousDrift: true,
    },
    {
      type: 'set_physics',
      gravity: 0.7,
      timeScale: 0.9,
      spatialWarp: 0.1,
    },
    {
      type: 'spawn_entity',
      kind: 'tree',
      name: 'Memory Cedar',
      x: -8 + offset * 0.4,
      z: -14,
      finish: 'terracotta',
      scale: 1.2,
    },
    {
      type: 'spawn_entity',
      kind: 'stag',
      name: 'Spirit Stag',
      x: 4,
      z: -11,
      finish: 'alabaster',
      scale: 1.05,
    },
    {
      type: 'spawn_entity',
      kind: 'wanderer',
      name: 'Dream Companion',
      x: -2,
      z: -9,
      finish: 'gold',
      scale: 1.0,
    },
  ]).actions;

  return [
    {
      id: `branch-arch-${cycleSeed}`,
      label: 'Branch A · Architectural Monument',
      hypothesis: 'Anchor the lucid horizon with bold sculptural architecture and gentle lunar gravity.',
      actions: branchA,
    },
    {
      id: `branch-phys-${cycleSeed}`,
      label: 'Branch B · Inverted-G Cosmic Experiment',
      hypothesis: 'Push physics curiosity with upward -0.25g buoyancy, spatial warp, orbital geometry, and a floating witness.',
      actions: branchB,
    },
    {
      id: `branch-life-${cycleSeed}`,
      label: 'Branch C · Living Dream Ecosystem',
      hypothesis: 'Cultivate autonomous wandering characters, misty meadow topography, and spontaneous drift.',
      actions: branchC,
    },
  ];
}

/**
 * Format an array of EpisodeTransitions into JSON Lines (JSONL) for external RL / Dreamer pipelines.
 */
export function formatReplayAsJsonl(transitions: EpisodeTransition[]): string {
  return transitions.map((t) => JSON.stringify(t)).join('\n');
}
