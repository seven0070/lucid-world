import type {
  DreamEntity,
  DreamEnvironment,
  DreamPhysics,
  EntityKind,
  MaterialFinish,
  TerrainMode,
  Vec3,
} from './dream-types';

/**
 * Compute deterministic terrain elevation at (x, z) for a given terrain mode.
 * Blank canvas is strictly flat at y = 0.
 */
export function groundHeightAt(x: number, z: number, terrain: TerrainMode): number {
  if (terrain === 'blank') {
    return 0;
  }
  if (terrain === 'ocean') {
    // Gentle submerged seabed below y = 0, rising gently near origin island shoal
    const dist = Math.hypot(x, z);
    if (dist < 14) {
      return Math.max(0, (1 - dist / 14) * 1.1 - 0.15);
    }
    return -2.2 + Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.6;
  }
  if (terrain === 'meadow') {
    const dist = Math.hypot(x, z);
    const flatClear = Math.min(1, Math.max(0, (dist - 8) / 18));
    return (
      flatClear *
      (Math.sin(x * 0.07) * Math.cos(z * 0.06) * 1.6 +
        Math.sin((x + z) * 0.03) * 0.9)
    );
  }
  if (terrain === 'dunes') {
    const dist = Math.hypot(x, z);
    const flatClear = Math.min(1, Math.max(0, (dist - 6) / 16));
    return (
      flatClear *
      (Math.sin(x * 0.09 + Math.sin(z * 0.04) * 1.8) * 1.85 +
        Math.cos(z * 0.05) * 0.7)
    );
  }
  // alpine
  const dist = Math.hypot(x, z);
  const valleyMask = Math.min(1, Math.max(0, (dist - 10) / 22));
  const ridge =
    Math.abs(Math.sin(x * 0.055) * Math.cos(z * 0.055)) * 6.5 +
    Math.sin(x * 0.12 - z * 0.08) * 1.1;
  return valleyMask * ridge;
}

/**
 * Compute cosine similarity between two embedding vectors.
 * Returns 0 if either vector is empty, mismatched in length, or zero magnitude.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

/**
 * Rank items by descending cosine similarity against a query embedding.
 */
export function rankBySimilarity<T extends { id: string }>(
  queryEmbedding: number[],
  items: Array<{ item: T; embedding: number[] }>
): Array<{ item: T; score: number }> {
  return items
    .map(({ item, embedding }) => ({
      item,
      score: cosineSimilarity(queryEmbedding, embedding),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Step vertical physics for an entity under custom dream gravity and time dilation.
 * Pure deterministic function for unit testing and simulation synchronization.
 */
export function stepEntityPhysics(
  entity: Pick<DreamEntity, 'position' | 'velocityY' | 'kind'>,
  physics: DreamPhysics,
  terrain: TerrainMode,
  dt: number
): { y: number; velocityY: number } {
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  const effectiveDt = clampedDt * Math.abs(physics.timeScale);
  if (effectiveDt === 0) {
    return { y: entity.position.y, velocityY: entity.velocityY };
  }

  const floorY = groundHeightAt(entity.position.x, entity.position.z, terrain);
  const isCelestial = entity.kind === 'planet';
  const minCeiling = 24;

  // Celestial planets naturally hover high unless gravity is extreme
  if (isCelestial) {
    const targetY = Math.max(floorY + 12, 14 - physics.gravity * 2);
    const nextY = entity.position.y + (targetY - entity.position.y) * Math.min(1, effectiveDt * 2.5);
    return { y: nextY, velocityY: 0 };
  }

  // Zero-G or inverted gravity lets creations lift softly above the floor
  if (physics.gravity <= 0.05) {
    const accel = -physics.gravity * 4.2 + (physics.gravity === 0 ? 0.35 : 0);
    let vy = entity.velocityY + accel * effectiveDt;
    // Soft damping in dream air
    vy *= Math.exp(-1.2 * effectiveDt);
    let y = entity.position.y + vy * effectiveDt;
    if (y > floorY + minCeiling) {
      y = floorY + minCeiling;
      vy = -Math.abs(vy) * 0.3;
    }
    if (y < floorY) {
      y = floorY;
      vy = 0;
    }
    return { y, velocityY: vy };
  }

  // Positive gravity pulls back gently to groundHeightAt
  const gAccel = -9.8 * physics.gravity;
  let vy = entity.velocityY + gAccel * effectiveDt;
  let y = entity.position.y + vy * effectiveDt;
  if (y <= floorY) {
    y = floorY;
    vy = 0;
  }
  return { y, velocityY: vy };
}

/**
 * Step autonomous wandering movement for dream characters (wanderer, stag, sage).
 */
export function stepCharacterWander(
  position: Vec3,
  heading: number,
  timeScale: number,
  terrain: TerrainMode,
  dt: number,
  seedOffset: number
): { position: Vec3; heading: number } {
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  const signedDt = clampedDt * timeScale;
  if (signedDt === 0) {
    return { position, heading };
  }

  const speed = 1.6;
  const turnRate = Math.sin(seedOffset * 1.7 + position.x * 0.15 + position.z * 0.15) * 0.45;
  let nextHeading = heading + turnRate * signedDt;

  let nextX = position.x + Math.sin(nextHeading) * speed * signedDt;
  let nextZ = position.z + Math.cos(nextHeading) * speed * signedDt;

  // Gently steer back if wandering past 42m radius from dream origin
  const dist = Math.hypot(nextX, nextZ);
  if (dist > 42) {
    const toOrigin = Math.atan2(-nextX, -nextZ);
    nextHeading = toOrigin;
    nextX = (nextX / dist) * 42;
    nextZ = (nextZ / dist) * 42;
  }

  const floorY = groundHeightAt(nextX, nextZ, terrain);
  return {
    position: {
      x: nextX,
      y: Math.max(floorY, position.y),
      z: nextZ,
    },
    heading: nextHeading,
  };
}

/**
 * Find an open, non-overlapping spawn position in front of the dreamer's camera view
 * so newly imagined objects always appear clearly in sight without colliding with existing ones.
 */
export function findSpawnPosition(
  existing: Array<Pick<DreamEntity, 'position'>>,
  cameraPos: Vec3,
  cameraForward: Vec3,
  terrain: TerrainMode,
  kind: EntityKind
): Vec3 {
  const flatLen = Math.hypot(cameraForward.x, cameraForward.z) || 1;
  const dirX = cameraForward.x / flatLen;
  const dirZ = cameraForward.z / flatLen;
  const rightX = -dirZ;
  const rightZ = dirX;

  const baseDist = kind === 'mountain' ? 24 : kind === 'planet' ? 26 : 11;

  for (let attempt = 0; attempt < 16; attempt++) {
    const ring = Math.floor(attempt / 4);
    const side = attempt === 0 ? 0 : (attempt % 2 === 1 ? 1 : -1) * (Math.ceil(attempt / 2) * 3.2);
    const dist = baseDist + ring * 5.5;
    const x = Math.round((cameraPos.x + dirX * dist + rightX * side) * 10) / 10;
    const z = Math.round((cameraPos.z + dirZ * dist + rightZ * side) * 10) / 10;

    const tooClose = existing.some(
      (e) => Math.hypot(e.position.x - x, e.position.z - z) < 4.0
    );
    if (!tooClose) {
      const y = kind === 'planet' ? 15 : groundHeightAt(x, z, terrain);
      return { x, y, z };
    }
  }

  const fallbackX = cameraPos.x + dirX * baseDist;
  const fallbackZ = cameraPos.z + dirZ * baseDist;
  return {
    x: fallbackX,
    y: kind === 'planet' ? 15 : groundHeightAt(fallbackX, fallbackZ, terrain),
    z: fallbackZ,
  };
}

/**
 * Clamp physics values to safe simulation bounds.
 */
export function sanitizePhysics(input: Partial<DreamPhysics>): DreamPhysics {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return {
    gravity: clamp(typeof input.gravity === 'number' && Number.isFinite(input.gravity) ? input.gravity : 1.0, -1.5, 2.5),
    timeScale: clamp(typeof input.timeScale === 'number' && Number.isFinite(input.timeScale) ? input.timeScale : 1.0, -1.0, 3.0),
    spatialWarp: clamp(typeof input.spatialWarp === 'number' && Number.isFinite(input.spatialWarp) ? input.spatialWarp : 0, 0, 1),
  };
}

export const INITIAL_PHYSICS: DreamPhysics = {
  gravity: 1.0,
  timeScale: 1.0,
  spatialWarp: 0.0,
};

export const INITIAL_ENVIRONMENT: DreamEnvironment = {
  atmosphere: 'blank',
  terrain: 'blank',
  weather: 'still',
  waterLevel: -0.6,
  spontaneousDrift: false,
};

export function createEntityRecord(params: {
  id: string;
  kind: EntityKind;
  name: string;
  position: Vec3;
  finish?: MaterialFinish;
  scale?: number;
  rotationY?: number;
  note?: string;
  svgData?: string;
}): DreamEntity {
  const isCharacter =
    params.kind === 'wanderer' ||
    params.kind === 'stag' ||
    params.kind === 'sage';

  const category: DreamEntity['category'] = isCharacter
    ? 'character'
    : params.kind === 'tree' || params.kind === 'mountain' || params.kind === 'planet'
      ? 'nature'
      : params.kind === 'orrery' || params.kind === 'canvas_frame'
        ? 'artifact'
        : 'structure';

  return {
    id: params.id,
    kind: params.kind,
    name: params.name,
    category,
    position: { ...params.position },
    rotationY: params.rotationY ?? 0,
    scale: params.scale ?? 1,
    finish: params.finish ?? 'alabaster',
    isCharacter,
    heading: params.rotationY ?? 0,
    velocityY: 0,
    svgData: params.svgData,
    note: params.note ?? `${params.name} imagined onto the lucid canvas.`,
    createdAt: Date.now(),
  };
}

export interface LocalDreamBlueprint {
  interpretation: string;
  atmosphere: DreamEnvironment['atmosphere'];
  terrain: TerrainMode;
  weather: DreamEnvironment['weather'];
  gravity: number;
  timeScale: number;
  spatialWarp: number;
  entities: Array<{
    kind: EntityKind;
    name: string;
    x: number;
    z: number;
    scale: number;
    finish: MaterialFinish;
    note: string;
  }>;
}

/**
 * Pure deterministic local intention parser: translates a dreamer's natural-language
 * visualization into a spaced 3D Lucid World blueprint without external API calls.
 */
export function parseDreamIntention(prompt: string): LocalDreamBlueprint {
  const text = prompt.toLowerCase();

  let atmosphere: DreamEnvironment['atmosphere'] = 'dawn';
  if (/cosmos|space|star|galaxy|planet|orbit|void|night/.test(text)) {
    atmosphere = 'cosmos';
  } else if (/twilight|dusk|indigo|evening|city|tower/.test(text)) {
    atmosphere = 'twilight';
  } else if (/ocean|sea|water|underwater|island|wave|tide/.test(text)) {
    atmosphere = 'ocean';
  } else if (/forest|mist|fog|grove|wood|tree/.test(text)) {
    atmosphere = 'mist';
  } else if (/blank|empty|neutral|minimal|white|canvas/.test(text)) {
    atmosphere = 'blank';
  }

  let terrain: TerrainMode = 'blank';
  if (/ocean|sea|water|underwater|tide|island/.test(text)) {
    terrain = 'ocean';
  } else if (/mountain|alpine|peak|cliff|ridge|snow/.test(text)) {
    terrain = 'alpine';
  } else if (/dune|desert|sand|cosmos|moon|lunar/.test(text)) {
    terrain = 'dunes';
  } else if (/meadow|forest|tree|grass|valley|village|cottage/.test(text)) {
    terrain = 'meadow';
  }

  let weather: DreamEnvironment['weather'] = 'still';
  if (/snow|winter|frost/.test(text)) {
    weather = 'snow';
  } else if (/firefl|glow|star|mote|magic|cosmos|twilight/.test(text)) {
    weather = 'fireflies';
  } else if (/mist|fog|cloud|rain|ocean|mountain/.test(text)) {
    weather = 'mist';
  }

  let gravity = 1.0;
  if (/invert|upside|ascend|reverse grav/.test(text)) {
    gravity = -0.7;
  } else if (/zero.?g|float|weightless|levitat/.test(text)) {
    gravity = 0.0;
  } else if (/lunar|moon|low grav|light/.test(text)) {
    gravity = 0.3;
  } else if (/heavy|dense/.test(text)) {
    gravity = 1.8;
  }

  let timeScale = 1.0;
  if (/freeze|frozen|stop time|stillness/.test(text)) {
    timeScale = 0.0;
  } else if (/reverse time|backward/.test(text)) {
    timeScale = -0.8;
  } else if (/slow|calm|meditat/.test(text)) {
    timeScale = 0.4;
  } else if (/fast|accelerat|rush/.test(text)) {
    timeScale = 2.2;
  }

  const spatialWarp = /warp|non.?euclid|surreal|bend|dreamlike|breath/.test(text)
    ? 0.45
    : 0;

  let finish: MaterialFinish = 'alabaster';
  if (/gold|brass|amber|sun/.test(text)) finish = 'gold';
  else if (/obsidian|dark|black|glass|modern/.test(text)) finish = 'obsidian';
  else if (/terracotta|clay|warm|village|wood/.test(text)) finish = 'terracotta';
  else if (/quartz|crystal|ice|blue|ocean|spirit/.test(text)) finish = 'quartz';

  const matchedKinds: Array<{ kind: EntityKind; name: string; scale: number; finish: MaterialFinish }> = [];

  if (/temple|sanctuary|shrine|monument/.test(text)) {
    matchedKinds.push({ kind: 'temple', name: 'Dream Sanctuary', scale: 1.15, finish });
  }
  if (/city|tower|spire|skyscraper|citadel/.test(text)) {
    matchedKinds.push({ kind: 'spire', name: 'Skyline Spire', scale: 1.2, finish: finish === 'alabaster' ? 'obsidian' : finish });
    matchedKinds.push({ kind: 'spire', name: 'Flanking Spire', scale: 0.9, finish: 'quartz' });
  }
  if (/village|cottage|house|home|cabin/.test(text)) {
    matchedKinds.push({ kind: 'cottage', name: 'Dream Cottage', scale: 1.0, finish: 'terracotta' });
  }
  if (/arch|portal|gate|door|threshold/.test(text)) {
    matchedKinds.push({ kind: 'arch', name: 'Lucid Threshold', scale: 1.05, finish: 'gold' });
  }
  if (/tree|forest|grove|wood|nature/.test(text)) {
    matchedKinds.push({ kind: 'tree', name: 'Ancient Tree', scale: 1.1, finish: 'terracotta' });
    matchedKinds.push({ kind: 'tree', name: 'Grove Sentinel', scale: 0.95, finish: 'terracotta' });
  }
  if (/mountain|peak|ridge|alpine/.test(text)) {
    matchedKinds.push({ kind: 'mountain', name: 'Horizon Massif', scale: 1.25, finish: 'alabaster' });
  }
  if (/planet|moon|cosmos|ring|celestial|world/.test(text)) {
    matchedKinds.push({ kind: 'planet', name: 'Ringed World', scale: 1.25, finish: 'quartz' });
  }
  if (/math|geometry|orrery|puzzle|science|idea|observatory|clock/.test(text)) {
    matchedKinds.push({ kind: 'orrery', name: 'Harmonic Orrery', scale: 1.15, finish: 'gold' });
  }
  if (/person|stranger|wanderer|traveler|human|friend|people/.test(text)) {
    matchedKinds.push({ kind: 'wanderer', name: 'Dream Wanderer', scale: 1.0, finish });
  }
  if (/animal|stag|deer|creature|spirit/.test(text)) {
    matchedKinds.push({ kind: 'stag', name: 'Spirit Stag', scale: 1.0, finish: 'quartz' });
  }
  if (/guide|sage|mentor|spiritual|philosoph|figure/.test(text)) {
    matchedKinds.push({ kind: 'sage', name: 'Symbolic Guide', scale: 1.05, finish: 'gold' });
  }

  // Fallback balanced duo if the dreamer wrote an abstract poetic phrase
  if (matchedKinds.length === 0) {
    matchedKinds.push(
      { kind: 'arch', name: 'Imagined Threshold', scale: 1.05, finish },
      { kind: 'orrery', name: 'Contemplation Orrery', scale: 1.0, finish: 'gold' },
      { kind: 'sage', name: 'Dream Witness', scale: 1.0, finish: 'alabaster' }
    );
  }

  const slotCoords: Array<[number, number]> = [
    [0, -12],
    [-8, -10],
    [8, -10],
    [-14, -18],
    [14, -18],
    [0, -22],
    [-5, -6],
  ];

  const entities = matchedKinds.slice(0, 7).map((item, idx) => {
    const [x, z] = slotCoords[idx % slotCoords.length];
    return {
      kind: item.kind,
      name: item.name,
      x,
      z: item.kind === 'mountain' ? z - 8 : item.kind === 'planet' ? z - 10 : z,
      scale: item.scale,
      finish: item.finish,
      note: `Manifested from intention: "${prompt.trim().slice(0, 80)}"`,
    };
  });

  return {
    interpretation: `Manifested ${entities.length} creation${entities.length === 1 ? '' : 's'} under ${atmosphere} light (${terrain} terrain, gravity ${gravity.toFixed(1)}g).`,
    atmosphere,
    terrain,
    weather,
    gravity,
    timeScale,
    spatialWarp,
    entities,
  };
}
