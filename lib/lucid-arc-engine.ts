import {
  createEntityRecord,
  groundHeightAt,
  INITIAL_ENVIRONMENT,
  INITIAL_PHYSICS,
  sanitizePhysics,
} from './dream-math';
import type {
  AtmospherePreset,
  DreamEntity,
  DreamEnvironment,
  DreamPhysics,
  EntityKind,
  MaterialFinish,
  TerrainMode,
  Vec3,
  WeatherMode,
} from './dream-types';

export type VocabKind = 'place' | 'figure' | 'anomaly' | 'theme' | 'physics' | 'self';

export interface VocabEntry {
  name: string;
  kind: VocabKind;
  weight: number;
  isOriginal: boolean;
  isPersonalSeed?: boolean;
  emotion?: string | null;
  parents: string[];
  bornDream: number;
  uses: number;
}

export interface ArcVocabState {
  pools: Record<VocabKind, VocabEntry[]>;
  totalInventions: number;
}

export interface RingPlace {
  index: number;
  name: string;
  isAnomaly: boolean;
  anomalyDescription: string | null;
  isExit: boolean;
  isInvented: boolean;
  visited: boolean;
  entityKind: EntityKind;
  finish: MaterialFinish;
  position: Vec3;
}

export interface ImaginedSelf {
  name: string;
  form: string;
  age: string;
  ability: string;
  isInvented: boolean;
}

export type NightPhase =
  | 'awake'
  | 'sleep'
  | 'dream_walk'
  | 'lucid'
  | 'woke_chosen'
  | 'woke_unlucid'
  | 'collapsed';

export type MasteryActId =
  | 'stabilise_self'
  | 'rewrite_physics'
  | 'summon_place'
  | 'transform_figure'
  | 'change_theme'
  | 'fly_to_exit'
  | 'choose_wake';

export interface MasteryActDef {
  id: MasteryActId;
  label: string;
  shortDesc: string;
}

export const MASTERY_ACTS: readonly MasteryActDef[] = [
  {
    id: 'stabilise_self',
    label: 'Stabilise & Reshape Self',
    shortDesc: 'Calm dream instability and reshape the imagined self',
  },
  {
    id: 'rewrite_physics',
    label: 'Rewrite Physics',
    shortDesc: 'Override the 5D dream gravity, time flow, and spatial warp',
  },
  {
    id: 'summon_place',
    label: 'Summon New Place',
    shortDesc: 'Direct the 6D generator to invent & add a place to the 3D ring',
  },
  {
    id: 'transform_figure',
    label: 'Transform Figure',
    shortDesc: 'Invent & reshape the dream figure into a new entity',
  },
  {
    id: 'change_theme',
    label: 'Change Theme',
    shortDesc: 'Rewrite the 1D drive and 3D atmosphere of the dream world',
  },
  {
    id: 'fly_to_exit',
    label: 'Fly to Hidden Exit',
    shortDesc: 'Suspend physics and fly straight to the authored exit node',
  },
  {
    id: 'choose_wake',
    label: 'Choose to Wake',
    shortDesc: 'Dissolve imagined self, return to anchor, commit Memory Bridge',
  },
] as const;

export interface NightTraceEntry {
  step: number;
  phase: NightPhase;
  text: string;
  placeIndex: number;
}

export interface DreamWorld5D {
  nightNumber: number;
  theme: string;
  physicsRule: string;
  figure: string;
  imaginedSelf: ImaginedSelf;
  places: RingPlace[];
  exitIndex: number;
  currentPlaceIndex: number;
  phase: NightPhase;
  stepsTaken: number;
  maxSteps: number;
  lucidAtStep: number | null;
  instability: number;
  resistanceScore: number;
  completedActs: MasteryActId[];
  failedActs: number;
  newlyInventedThisNight: VocabEntry[];
  wholeInvented: boolean;
  wholeArcInvented: boolean;
  fullMastery: boolean;
  trace: NightTraceEntry[];
}

export interface MemoryBridgeRecord {
  nightNumber: number;
  theme: string;
  physicsRule: string;
  figure: string;
  imaginedSelf: string;
  outcome: 'woke_chosen' | 'woke_unlucid' | 'collapsed';
  lucidAtStep: number | null;
  totalSteps: number;
  completedActsCount: number;
  fullMastery: boolean;
  wholeInvented: boolean;
  wholeArcInvented: boolean;
  summary: string;
}

export interface PersonalSeed {
  id: string;
  kind: VocabKind;
  text: string;
  emotion: string | null;
  addedAt: string;
}

export interface MorningJournalEntry {
  id: string;
  ts: string;
  text: string;
  lucid: boolean;
  lucidityLevel?: 'none' | 'semi' | 'full';
  skipped?: boolean;
  anomalies: string[];
  places: string[];
  figures: string[];
  themes: string[];
  emotion: string | null;
  acts: string[];
  anchorBefore: number;
  anchorAfter: number;
}

export interface SensoryCueCard {
  place: string;
  sight: string;
  sound: string;
  touch: string;
  balance: string;
  feeling: string;
  physics: string;
  anomaly: string | null;
}

export interface BridgeTrackerState {
  intention: string | null;
  reports: number;
  lucidReports: number;
  caughtAnomalies: number;
  missedAnomalies: number;
  seeds: PersonalSeed[];
  journal: MorningJournalEntry[];
}

export interface BridgeReportSummary {
  intention: string | null;
  anchor: number;
  reports: number;
  lucidReports: number;
  caughtAnomalies: number;
  missedAnomalies: number;
  personalSeeds: number;
  vocabulary: number;
  skill: number;
  nightsRehearsed: number;
}

export interface ArcProgressionState {
  nightNumber: number;
  anchor: number;
  skill: number;
  vocab: ArcVocabState;
  activeDream: DreamWorld5D | null;
  memories: MemoryBridgeRecord[];
  milestones: {
    firstLucidNight: number | null;
    firstWholeInventedNight: number | null;
    firstFullMasteryNight: number | null;
    firstWholeArcNight: number | null;
  };
  bridge: BridgeTrackerState;
}

export interface Projected3DDream {
  entities: DreamEntity[];
  environment: DreamEnvironment;
  physics: DreamPhysics;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
}

export const MAX_STEPS_PER_DREAM = 80;
export const MAX_WEIGHT = 6.0;
export const INITIAL_SKILL = 0.3;

const SYLLABLES_A = [
  'Va', 'Or', 'Ke', 'So', 'Lu', 'Ae', 'Th', 'Mi', 'Ca', 'Ne', 'Ar', 'Ze', 'El', 'No', 'Ra', 'Si',
];
const SYLLABLES_B = [
  'el', 'en', 'or', 'is', 'an', 'ul', 'ar', 'in', 'os', 'al', 'ir', 'em', 'on', 'as', 'ur', 'eth',
];
const SYLLABLES_C = [
  'ra', 'on', 'is', 'a', 'en', 'os', 'ia', 'um', 'or', 'yn', 'al', 'ex',
];

const INITIAL_POOLS: Record<VocabKind, string[]> = {
  place: [
    'Glass Stairwell',
    'Saltwater Courtyard',
    'Clockless Library',
    'Floating Cloister',
    'Mirror Harbor',
    'Cedar Observatory',
    'Sunken Colonnade',
    'Lantern Bridge',
    'Echo Atrium',
    'Obsidian Terrace',
    'Windmill Ridge',
    'Paper Bazaar',
  ],
  figure: [
    'Silent Cartographer',
    'Clockmaker Stranger',
    'Childhood Witness',
    'Lantern Ferryman',
    'Antlered Spirit',
    'Archivist of Doors',
  ],
  anomaly: [
    'gravity tilts 30 degrees sideways',
    'book text rewrites when reread',
    'door opens back into the room just left',
    'mirrors reflect a different sky',
    'clocks run counter-clockwise without hands',
    'footsteps echo before you step',
  ],
  theme: [
    'returning to a forgotten threshold',
    'mapping an impossible horizon',
    'listening to frozen time',
    'crossing an inverted sea',
    'escaping a circular corridor',
    'remembering an unwritten architecture',
  ],
  physics: [
    'lunar buoyancy (0.25g)',
    'inverted drift (-0.35g)',
    'dilated stillness (0.2x time)',
    'breathing non-Euclidean warp',
    'weightless zero-G suspension',
    'reverse echo time (-0.5x)',
  ],
  self: [
    'locksmith of exits | age you feel inside | remembers every dream',
    'quiet cartographer | ageless witness | senses hidden doors',
    'weightless traveler | youthful stride | bends horizon gravity',
    'lantern bearer | calm observer | stabilizes trembling rooms',
  ],
};

const SELF_FORMS = [
  'locksmith of exits',
  'horizon walker',
  'mirror weaver',
  'astral archivist',
  'threshold keeper',
  'gravity listener',
];
const SELF_AGES = [
  'age you feel inside',
  'timeless youth',
  'between seasons',
  'unchanging witness',
  'echo of yesterday',
];
const SELF_ABILITIES = [
  'remembers every dream',
  'hears anomaly fractures',
  'bends local gravity',
  'opens authored exits',
  'stabilizes collapsing skies',
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Deterministic seedable PRNG (Mulberry32) for reproducible tests & fast multi-night runs */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialVocab(): ArcVocabState {
  const pools = {} as Record<VocabKind, VocabEntry[]>;
  (Object.keys(INITIAL_POOLS) as VocabKind[]).forEach((kind) => {
    pools[kind] = INITIAL_POOLS[kind].map((name) => ({
      name,
      kind,
      weight: 1.0,
      isOriginal: true,
      parents: [],
      bornDream: 0,
      uses: 0,
    }));
  });
  return { pools, totalInventions: 0 };
}

export function createInitialProgression(anchor = 0.25): ArcProgressionState {
  return {
    nightNumber: 0,
    anchor: clamp(anchor, 0, 1),
    skill: INITIAL_SKILL,
    vocab: createInitialVocab(),
    activeDream: null,
    memories: [],
    milestones: {
      firstLucidNight: null,
      firstWholeInventedNight: null,
      firstFullMasteryNight: null,
      firstWholeArcNight: null,
    },
    bridge: {
      intention: null,
      reports: 0,
      lucidReports: 0,
      caughtAnomalies: 0,
      missedAnomalies: 0,
      seeds: [],
      journal: [],
    },
  };
}

function cloneVocab(vocab: ArcVocabState): ArcVocabState {
  const pools = {} as Record<VocabKind, VocabEntry[]>;
  (Object.keys(vocab.pools) as VocabKind[]).forEach((k) => {
    pools[k] = vocab.pools[k].map((e) => ({ ...e, parents: [...e.parents] }));
  });
  return { pools, totalInventions: vocab.totalInventions };
}

/** Vocab.coin_name — invents proper names from phonetic syllables */
export function coinName(rng: () => number = Math.random): string {
  const a = SYLLABLES_A[Math.floor(rng() * SYLLABLES_A.length)];
  const b = SYLLABLES_B[Math.floor(rng() * SYLLABLES_B.length)];
  const c = rng() > 0.35 ? SYLLABLES_C[Math.floor(rng() * SYLLABLES_C.length)] : '';
  return `${a}${b}${c}`;
}

/** Vocab.pick(kind) — weighted choice from a non-pruning vocabulary pool */
export function pickVocab(
  vocab: ArcVocabState,
  kind: VocabKind,
  rng: () => number = Math.random,
  excludeNames?: Set<string>
): VocabEntry {
  const pool = vocab.pools[kind];
  const candidates = excludeNames
    ? pool.filter((e) => !excludeNames.has(e.name))
    : pool;
  const active = candidates.length > 0 ? candidates : pool;
  const totalWeight = active.reduce((sum, e) => sum + Math.max(0.05, e.weight), 0);
  let r = rng() * totalWeight;
  for (const entry of active) {
    r -= Math.max(0.05, entry.weight);
    if (r <= 0) return entry;
  }
  return active[active.length - 1];
}

/** Vocab.reward(kind, name, amount) — selection weight boost capped at 6.0 */
export function rewardVocab(
  vocab: ArcVocabState,
  kind: VocabKind,
  name: string,
  amount: number
): void {
  const found = vocab.pools[kind].find((e) => e.name === name);
  if (found) {
    found.weight = Math.min(MAX_WEIGHT, Math.round((found.weight + amount) * 100) / 100);
  }
}

/** ArcVocab.invent_self(night) — invents form + age + ability with lineage */
export function inventSelf(
  vocab: ArcVocabState,
  nightNo: number,
  rng: () => number = Math.random
): VocabEntry {
  const p1 = pickVocab(vocab, 'self', rng);
  const p2 = pickVocab(vocab, 'self', rng);
  const coined = coinName(rng);
  const form =
    rng() > 0.45
      ? `${coined} ${SELF_FORMS[Math.floor(rng() * SELF_FORMS.length)]}`
      : p1.name.split('|')[0].trim();
  const age = SELF_AGES[Math.floor(rng() * SELF_AGES.length)];
  const ability = SELF_ABILITIES[Math.floor(rng() * SELF_ABILITIES.length)];
  const name = `${form} | ${age} | ${ability}`;

  const entry: VocabEntry = {
    name,
    kind: 'self',
    weight: 1.5,
    isOriginal: false,
    parents: p1.name === p2.name ? [p1.name] : [p1.name, p2.name],
    bornDream: nightNo,
    uses: 0,
  };
  vocab.pools.self.push(entry);
  vocab.totalInventions += 1;
  return entry;
}

/** Vocab.invent(kind, dreamNo) — mutation/crossover/coined-name invention with lineage & novelty weight 1.5 */
export function inventVocab(
  vocab: ArcVocabState,
  kind: VocabKind,
  dreamNo: number,
  rng: () => number = Math.random
): VocabEntry {
  if (kind === 'self') {
    return inventSelf(vocab, dreamNo, rng);
  }

  const p1 = pickVocab(vocab, kind, rng);
  const p2 = pickVocab(vocab, kind, rng);
  const coined = coinName(rng);

  const w1 = p1.name.split(/\s+/);
  const w2 = p2.name.split(/\s+/);

  let name: string;
  if (kind === 'place') {
    const mode = rng();
    if (mode < 0.4) {
      name = `${coined} ${w2[w2.length - 1]}`;
    } else if (mode < 0.75) {
      name = `${w1[0]} ${w2[w2.length - 1]} of ${coined}`;
    } else {
      name = `${coined} Spire-Hall`;
    }
  } else if (kind === 'figure') {
    name = rng() < 0.5 ? `${coined}, ${w2[w2.length - 1]}` : `${w1[0]} ${coined}`;
  } else if (kind === 'anomaly') {
    name = `${w1.slice(0, 3).join(' ')} while ${coined.toLowerCase()} ripples through ${w2[w2.length - 1]}`;
  } else if (kind === 'theme') {
    name = `${w1.slice(0, 2).join(' ')} through ${coined}'s ${w2[w2.length - 1]}`;
  } else {
    // physics
    const g = Math.round((-0.6 + rng() * 1.6) * 10) / 10;
    name = `${coined} field (${g >= 0 ? `${g}g` : `${g}g inverted`})`;
  }

  // Ensure uniqueness without pruning
  if (vocab.pools[kind].some((e) => e.name === name)) {
    name = `${name} ${dreamNo}`;
  }

  const entry: VocabEntry = {
    name,
    kind,
    weight: 1.5,
    isOriginal: false,
    parents: p1.name === p2.name ? [p1.name] : [p1.name, p2.name],
    bornDream: dreamNo,
    uses: 0,
  };
  vocab.pools[kind].push(entry);
  vocab.totalInventions += 1;
  return entry;
}

export function parseImaginedSelf(entry: VocabEntry): ImaginedSelf {
  const parts = entry.name.split('|').map((s) => s.trim());
  return {
    name: entry.name,
    form: parts[0] || entry.name,
    age: parts[1] || 'age you feel inside',
    ability: parts[2] || 'remembers every dream',
    isInvented: !entry.isOriginal,
  };
}

function inferEntityKindForPlace(name: string, index: number): EntityKind {
  const lower = name.toLowerCase();
  if (/temple|sanctuary|cloister|colonnade|atrium/.test(lower)) return 'temple';
  if (/spire|stairwell|tower|ridge/.test(lower)) return 'spire';
  if (/bridge|gate|arch|door|threshold/.test(lower)) return 'arch';
  if (/observatory|clock|library|mirror/.test(lower)) return 'orrery';
  if (/cedar|garden|grove|wood|tree/.test(lower)) return 'tree';
  if (/mountain|cliff|peak|harbor/.test(lower)) return 'mountain';
  const cycle: EntityKind[] = ['temple', 'arch', 'spire', 'orrery', 'tree', 'cottage', 'mountain'];
  return cycle[index % cycle.length];
}

function inferFinishForPlace(isAnomaly: boolean, isExit: boolean, index: number): MaterialFinish {
  if (isExit) return 'gold';
  if (isAnomaly) return 'quartz';
  const finishes: MaterialFinish[] = ['alabaster', 'obsidian', 'terracotta', 'alabaster'];
  return finishes[index % finishes.length];
}

/**
 * slots(dream) — inspect every slot in the dream for whole-invented & whole-arc checks.
 */
export function inspectDreamSlots(
  dream: Pick<DreamWorld5D, 'theme' | 'physicsRule' | 'figure' | 'places' | 'imaginedSelf'>,
  vocab: ArcVocabState
): {
  totalSlots: number;
  inventedSlots: number;
  wholeInvented: boolean;
  wholeArcInvented: boolean;
} {
  const isInv = (kind: VocabKind, name: string) => {
    const found = vocab.pools[kind].find((e) => e.name === name);
    return found ? !found.isOriginal : true;
  };

  const worldChecks: boolean[] = [
    isInv('theme', dream.theme),
    isInv('physics', dream.physicsRule),
    isInv('figure', dream.figure),
    ...dream.places.map((p) => isInv('place', p.name)),
    ...dream.places
      .filter((p) => p.isAnomaly && p.anomalyDescription)
      .map((p) => isInv('anomaly', p.anomalyDescription as string)),
  ];

  const selfInv = isInv('self', dream.imaginedSelf.name);
  const inventedWorld = worldChecks.filter(Boolean).length;
  const wholeInvented = worldChecks.length > 0 && inventedWorld === worldChecks.length;
  const wholeArcInvented = wholeInvented && selfInv;

  return {
    totalSlots: worldChecks.length + 1,
    inventedSlots: inventedWorld + (selfInv ? 1 : 0),
    wholeInvented,
    wholeArcInvented,
  };
}

/**
 * resistance(dream, vocab) — dream pushback from novelty, complexity, and lineage stacking.
 */
export function computeDreamResistance(
  dream: Pick<DreamWorld5D, 'theme' | 'physicsRule' | 'figure' | 'places' | 'imaginedSelf'>,
  vocab: ArcVocabState
): number {
  const slotStats = inspectDreamSlots(dream, vocab);
  const noveltyRatio = slotStats.totalSlots > 0 ? slotStats.inventedSlots / slotStats.totalSlots : 0;
  const anomalyRatio =
    dream.places.length > 0
      ? dream.places.filter((p) => p.isAnomaly).length / dream.places.length
      : 0;
  const complexity = clamp((dream.places.length - 6) / 6, 0, 1);

  // Stacking factor grows gently as vocabulary accumulates multi-generation lineage
  const stacking = clamp(vocab.totalInventions / 350, 0, 0.25);

  const raw = 0.18 + noveltyRatio * 0.34 + complexity * 0.16 + anomalyRatio * 0.12 + stacking;
  return Math.round(clamp(raw, 0.15, 0.92) * 100) / 100;
}

/**
 * Exact act success probability from Sanath's spec:
 * p = clamp(skill - 0.45 * resistance + 0.10 * anchor - 0.20 * instability, 0.05, 0.97)
 */
export function computeActSuccessProbability(
  skill: number,
  resistance: number,
  anchor: number,
  instability: number
): number {
  const p = skill - 0.45 * resistance + 0.1 * anchor - 0.2 * instability;
  return Math.round(clamp(p, 0.05, 0.97) * 1000) / 1000;
}

/**
 * generate(vocab, nightNo, rng) —
 * 1. Invents 1–3 new elements (no pruning!)
 * 2. Assembles 5D Dream World: theme, physics, figure, 7–11 unique places in a ring,
 *    anomalies (~45% of places), hidden exit, and imagined self.
 */
export function generateNightDream(
  inputVocab: ArcVocabState,
  nightNo: number,
  rng: () => number = Math.random
): { vocab: ArcVocabState; dream: DreamWorld5D } {
  const vocab = cloneVocab(inputVocab);
  const allKinds: VocabKind[] = ['place', 'figure', 'anomaly', 'theme', 'physics', 'self'];

  // Each night the 6D generator first invents 1-3 new elements (no pruning)
  const inventionCount = 1 + Math.floor(rng() * 3);
  const newlyInventedThisNight: VocabEntry[] = [];
  for (let i = 0; i < inventionCount; i++) {
    const kind = allKinds[Math.floor(rng() * allKinds.length)];
    newlyInventedThisNight.push(inventVocab(vocab, kind, nightNo, rng));
  }

  const themeEntry = pickVocab(vocab, 'theme', rng);
  const physicsEntry = pickVocab(vocab, 'physics', rng);
  const figureEntry = pickVocab(vocab, 'figure', rng);
  const selfEntry = pickVocab(vocab, 'self', rng);

  themeEntry.uses += 1;
  physicsEntry.uses += 1;
  figureEntry.uses += 1;
  selfEntry.uses += 1;

  // 7–11 unique places arranged in a 4D ring loop
  const placeCount = 7 + Math.floor(rng() * 5);
  const usedNames = new Set<string>();
  const ringRadius = 22;
  const exitIndex = Math.floor(rng() * placeCount);

  const places: RingPlace[] = [];
  let anomalyCount = 0;

  for (let i = 0; i < placeCount; i++) {
    const placeEntry = pickVocab(vocab, 'place', rng, usedNames);
    usedNames.add(placeEntry.name);
    placeEntry.uses += 1;

    const isExit = i === exitIndex;
    const isAnomaly = rng() < 0.45;
    let anomalyDescription: string | null = null;
    if (isAnomaly) {
      const anomEntry = pickVocab(vocab, 'anomaly', rng);
      anomEntry.uses += 1;
      anomalyDescription = anomEntry.name;
      anomalyCount += 1;
    }

    const angle = (i / placeCount) * Math.PI * 2 - Math.PI / 2;
    const x = Math.round(Math.cos(angle) * ringRadius * 10) / 10;
    const z = Math.round(Math.sin(angle) * ringRadius * 10) / 10;

    places.push({
      index: i,
      name: placeEntry.name,
      isAnomaly,
      anomalyDescription,
      isExit,
      isInvented: !placeEntry.isOriginal,
      visited: false,
      entityKind: inferEntityKindForPlace(placeEntry.name, i),
      finish: inferFinishForPlace(isAnomaly, isExit, i),
      position: { x, y: 0, z },
    });
  }

  // Guarantee at least 2 anomaly places so the ring loop always carries reality-check leaks
  if (anomalyCount < 2) {
    for (let i = 0; i < places.length && anomalyCount < 2; i++) {
      if (!places[i].isAnomaly) {
        const anomEntry = pickVocab(vocab, 'anomaly', rng);
        anomEntry.uses += 1;
        places[i].isAnomaly = true;
        places[i].anomalyDescription = anomEntry.name;
        places[i].finish = inferFinishForPlace(true, places[i].isExit, i);
        anomalyCount += 1;
      }
    }
  }

  // If the dreamer has injected personal day-residue/journal seeds, guarantee at least 1 personal
  // place and 1 personal anomaly appear in the ring so evening rehearsal mirrors real memories.
  const personalPlaces = vocab.pools.place.filter((e) => e.isPersonalSeed);
  if (personalPlaces.length > 0 && !places.some((p) => personalPlaces.some((s) => s.name === p.name))) {
    const chosen = personalPlaces[Math.floor(rng() * personalPlaces.length)];
    chosen.uses += 1;
    const slotIdx = Math.floor(rng() * places.length);
    places[slotIdx] = {
      ...places[slotIdx],
      name: chosen.name,
      isInvented: !chosen.isOriginal,
      entityKind: inferEntityKindForPlace(chosen.name, slotIdx),
    };
  }

  const personalAnomalies = vocab.pools.anomaly.filter((e) => e.isPersonalSeed);
  if (
    personalAnomalies.length > 0 &&
    !places.some((p) => p.isAnomaly && personalAnomalies.some((s) => s.name === p.anomalyDescription))
  ) {
    const chosenAnom = personalAnomalies[Math.floor(rng() * personalAnomalies.length)];
    chosenAnom.uses += 1;
    const targetAnomPlace = places.find((p) => p.isAnomaly) ?? places[0];
    targetAnomPlace.isAnomaly = true;
    targetAnomPlace.anomalyDescription = chosenAnom.name;
    targetAnomPlace.finish = inferFinishForPlace(true, targetAnomPlace.isExit, targetAnomPlace.index);
  }

  const startIndex = Math.floor(rng() * placeCount);
  places[startIndex].visited = true;

  const imaginedSelf = parseImaginedSelf(selfEntry);
  const partialDream = {
    theme: themeEntry.name,
    physicsRule: physicsEntry.name,
    figure: figureEntry.name,
    imaginedSelf,
    places,
  };
  const slotInfo = inspectDreamSlots(partialDream, vocab);
  const resistanceScore = computeDreamResistance(partialDream, vocab);

  const dream: DreamWorld5D = {
    nightNumber: nightNo,
    ...partialDream,
    exitIndex,
    currentPlaceIndex: startIndex,
    phase: 'dream_walk',
    stepsTaken: 0,
    maxSteps: MAX_STEPS_PER_DREAM,
    lucidAtStep: null,
    instability: 0,
    resistanceScore,
    completedActs: [],
    failedActs: 0,
    newlyInventedThisNight,
    wholeInvented: slotInfo.wholeInvented,
    wholeArcInvented: slotInfo.wholeArcInvented,
    fullMastery: false,
    trace: [
      {
        step: 0,
        phase: 'sleep',
        placeIndex: startIndex,
        text: `Night #${nightNo}: Body asleep, anchor held. 6D Generator invented ${newlyInventedThisNight.length} new element(s) and placed you at "${places[startIndex].name}" wearing "${imaginedSelf.form}".`,
      },
    ],
  };

  return { vocab, dream };
}

/**
 * Step the observer one place forward along the 4D ring loop (Phase 4 -> 5 -> 6).
 * At anomaly places, reality check rolls with probability = anchor.
 */
export function stepDreamRingWalk(
  dream: DreamWorld5D,
  anchor: number,
  rng: () => number = Math.random
): DreamWorld5D {
  if (dream.phase !== 'dream_walk') return dream;

  const nextSteps = dream.stepsTaken + 1;
  const nextIndex = (dream.currentPlaceIndex + 1) % dream.places.length;
  const places = dream.places.map((p, idx) =>
    idx === nextIndex ? { ...p, visited: true } : p
  );
  const currentPlace = places[nextIndex];
  const trace = [...dream.trace];

  if (currentPlace.isAnomaly) {
    const roll = rng();
    if (roll < anchor) {
      trace.push({
        step: nextSteps,
        phase: 'lucid',
        placeIndex: nextIndex,
        text: `Anomaly leak at "${currentPlace.name}" (${currentPlace.anomalyDescription}). Reality check succeeded! "I am dreaming. This self is imagined. My real body is asleep." Control transfers from inside.`,
      });
      return {
        ...dream,
        places,
        currentPlaceIndex: nextIndex,
        stepsTaken: nextSteps,
        phase: 'lucid',
        lucidAtStep: nextSteps,
        trace: trace.slice(-40),
      };
    }

    trace.push({
      step: nextSteps,
      phase: 'dream_walk',
      placeIndex: nextIndex,
      text: `Passed "${currentPlace.name}" — noticed ${currentPlace.anomalyDescription}, but dream momentum carried you onward around the ring.`,
    });
  } else {
    trace.push({
      step: nextSteps,
      phase: 'dream_walk',
      placeIndex: nextIndex,
      text: `Walked the ring as guest to "${currentPlace.name}" (${nextIndex + 1}/${places.length}).`,
    });
  }

  if (nextSteps >= dream.maxSteps) {
    trace.push({
      step: nextSteps,
      phase: 'woke_unlucid',
      placeIndex: nextIndex,
      text: `Reached ${dream.maxSteps} steps without realisation. Morning broke before control transferred.`,
    });
    return {
      ...dream,
      places,
      currentPlaceIndex: nextIndex,
      stepsTaken: nextSteps,
      phase: 'woke_unlucid',
      trace: trace.slice(-40),
    };
  }

  return {
    ...dream,
    places,
    currentPlaceIndex: nextIndex,
    stepsTaken: nextSteps,
    trace: trace.slice(-40),
  };
}

/**
 * Attempt one of Sanath's 7 Mastery Acts once lucid.
 * Authorship acts (summon_place, transform_figure, change_theme, stabilise_self)
 * directly invoke the 6D generator's invention operators!
 */
export function attemptMasteryAct(
  state: ArcProgressionState,
  actId: MasteryActId,
  rng: () => number = Math.random
): { nextState: ArcProgressionState; succeeded: boolean; probability: number; message: string } {
  const dream = state.activeDream;
  if (!dream || dream.phase !== 'lucid') {
    return {
      nextState: state,
      succeeded: false,
      probability: 0,
      message: 'Realisation (lucidity) must occur from inside the dream before attempting mastery acts.',
    };
  }

  const vocab = cloneVocab(state.vocab);
  const prob = computeActSuccessProbability(
    state.skill,
    dream.resistanceScore,
    state.anchor,
    dream.instability
  );
  const roll = rng();
  const succeeded = roll < prob;
  const nextStep = dream.stepsTaken + 1;

  let nextSkill = state.skill;
  let nextInstability = dream.instability;
  let nextDream: DreamWorld5D = {
    ...dream,
    stepsTaken: nextStep,
    places: dream.places.map((p) => ({ ...p })),
    completedActs: [...dream.completedActs],
    trace: [...dream.trace],
  };

  let message = '';

  if (!succeeded) {
    nextInstability = Math.round((nextInstability + 0.26) * 100) / 100;
    nextDream.instability = nextInstability;
    nextDream.failedActs += 1;

    if (nextInstability >= 1.0) {
      nextDream.phase = 'collapsed';
      message = `Dream resistance overwhelmed "${actId}" (instability ${nextInstability.toFixed(2)} >= 1.0). The 5D world collapsed and returned observer to anchor.`;
      nextDream.trace.push({
        step: nextStep,
        phase: 'collapsed',
        placeIndex: nextDream.currentPlaceIndex,
        text: message,
      });
      return {
        nextState: commitNightToMemoryBridge({ ...state, vocab, activeDream: nextDream }),
        succeeded: false,
        probability: prob,
        message,
      };
    }

    message = `Dream resistance pushed back against ${actId} (p=${Math.round(prob * 100)}%). Instability rose to ${nextInstability.toFixed(2)}.`;
    nextDream.trace.push({
      step: nextStep,
      phase: 'lucid',
      placeIndex: nextDream.currentPlaceIndex,
      text: message,
    });
    return {
      nextState: { ...state, vocab, activeDream: nextDream },
      succeeded: false,
      probability: prob,
      message,
    };
  }

  // Act succeeded! Grow skill and record completed act
  nextSkill = Math.round(clamp(state.skill + 0.025, 0.3, 0.96) * 1000) / 1000;
  if (!nextDream.completedActs.includes(actId)) {
    nextDream.completedActs.push(actId);
  }

  switch (actId) {
    case 'stabilise_self': {
      nextDream.instability = Math.max(0, Math.round((nextDream.instability - 0.35) * 100) / 100);
      const newSelfEntry = inventSelf(vocab, dream.nightNumber, rng);
      newSelfEntry.uses += 1;
      rewardVocab(vocab, 'self', newSelfEntry.name, 0.6);
      nextDream.imaginedSelf = parseImaginedSelf(newSelfEntry);
      message = `Stabilised world (instability → ${nextDream.instability.toFixed(2)}) and reshaped imagined self into "${nextDream.imaginedSelf.form}".`;
      break;
    }

    case 'rewrite_physics': {
      const newPhys = inventVocab(vocab, 'physics', dream.nightNumber, rng);
      newPhys.uses += 1;
      rewardVocab(vocab, 'physics', newPhys.name, 0.6);
      nextDream.physicsRule = newPhys.name;
      message = `Rewrote the dream's physical law to "${newPhys.name}".`;
      break;
    }

    case 'summon_place': {
      const newPlaceEntry = inventVocab(vocab, 'place', dream.nightNumber, rng);
      newPlaceEntry.uses += 1;
      rewardVocab(vocab, 'place', newPlaceEntry.name, 0.7);
      const idx = nextDream.places.length;
      const ringRadius = 22;
      const angle = (idx / (idx + 1)) * Math.PI * 2 - Math.PI / 2;
      nextDream.places.push({
        index: idx,
        name: newPlaceEntry.name,
        isAnomaly: false,
        anomalyDescription: null,
        isExit: false,
        isInvented: true,
        visited: true,
        entityKind: inferEntityKindForPlace(newPlaceEntry.name, idx),
        finish: 'gold',
        position: {
          x: Math.round(Math.cos(angle) * ringRadius * 10) / 10,
          y: 0,
          z: Math.round(Math.sin(angle) * ringRadius * 10) / 10,
        },
      });
      nextDream.currentPlaceIndex = idx;
      message = `Directed 6D generator to summon "${newPlaceEntry.name}" directly into the 3D ring.`;
      break;
    }

    case 'transform_figure': {
      const newFig = inventVocab(vocab, 'figure', dream.nightNumber, rng);
      newFig.uses += 1;
      rewardVocab(vocab, 'figure', newFig.name, 0.6);
      nextDream.figure = newFig.name;
      message = `Transformed dream figure into "${newFig.name}".`;
      break;
    }

    case 'change_theme': {
      const newTheme = inventVocab(vocab, 'theme', dream.nightNumber, rng);
      newTheme.uses += 1;
      rewardVocab(vocab, 'theme', newTheme.name, 0.6);
      nextDream.theme = newTheme.name;
      message = `Changed 1D dream theme to "${newTheme.name}".`;
      break;
    }

    case 'fly_to_exit': {
      nextDream.currentPlaceIndex = nextDream.exitIndex;
      nextDream.places[nextDream.exitIndex].visited = true;
      message = `Suspended physics and flew across the ring to the hidden exit at "${nextDream.places[nextDream.exitIndex].name}".`;
      break;
    }

    case 'choose_wake': {
      nextDream.phase = 'woke_chosen';
      nextDream.fullMastery = nextDream.completedActs.length === MASTERY_ACTS.length;
      message = `Chosen waking complete. Imagined self dissolved; observer returned to anchor. Memory bridge committed ("I was there, I realised, I took control").`;
      break;
    }
  }

  // Recompute whole-invented & resistance after authorship mutations
  const slotsAfter = inspectDreamSlots(nextDream, vocab);
  nextDream.wholeInvented = slotsAfter.wholeInvented;
  nextDream.wholeArcInvented = slotsAfter.wholeArcInvented;
  nextDream.fullMastery = nextDream.completedActs.length === MASTERY_ACTS.length;
  nextDream.resistanceScore = computeDreamResistance(nextDream, vocab);

  nextDream.trace.push({
    step: nextStep,
    phase: nextDream.phase,
    placeIndex: nextDream.currentPlaceIndex,
    text: message,
  });

  let updatedState: ArcProgressionState = {
    ...state,
    skill: nextSkill,
    vocab,
    activeDream: nextDream,
  };

  if (nextDream.phase === 'woke_chosen') {
    updatedState = commitNightToMemoryBridge(updatedState);
  }

  return { nextState: updatedState, succeeded: true, probability: prob, message };
}

/**
 * Deterministic lucid grounding action (rubbing hands / focusing on ground texture):
 * calms dream instability by -0.22 (clamped at 0) without rolling failure or mutating imaginedSelf.
 */
export function groundDreamStability(state: ArcProgressionState): {
  nextState: ArcProgressionState;
  message: string;
} {
  const dream = state.activeDream;
  if (!dream || dream.phase !== 'lucid') {
    return {
      nextState: state,
      message: 'Grounding is available once lucid inside the dream.',
    };
  }

  const nextInstability = Math.max(0, Math.round((dream.instability - 0.22) * 100) / 100);
  const message = `Grounded awareness (hands & horizon focus): instability ${dream.instability.toFixed(2)} → ${nextInstability.toFixed(2)}.`;
  const nextDream: DreamWorld5D = {
    ...dream,
    instability: nextInstability,
    trace: [
      ...dream.trace,
      {
        step: dream.stepsTaken,
        phase: 'lucid' as NightPhase,
        placeIndex: dream.currentPlaceIndex,
        text: message,
      },
    ].slice(-40),
  };

  return {
    nextState: { ...state, activeDream: nextDream },
    message,
  };
}

/**
 * Commit a finished night to the Real Person's Memory Bridge, reward lucid vocabulary,
 * grow skill on lucid nights, and record milestones.
 */
export function commitNightToMemoryBridge(state: ArcProgressionState): ArcProgressionState {
  const dream = state.activeDream;
  if (!dream) return state;

  const vocab = cloneVocab(state.vocab);
  let skill = state.skill;

  if (dream.lucidAtStep !== null) {
    // Reward lucid elements so they gain weight across nights (capped at 6.0)
    rewardVocab(vocab, 'theme', dream.theme, 0.45);
    rewardVocab(vocab, 'physics', dream.physicsRule, 0.45);
    rewardVocab(vocab, 'figure', dream.figure, 0.45);
    rewardVocab(vocab, 'self', dream.imaginedSelf.name, 0.5);
    for (const p of dream.places) {
      if (p.visited) rewardVocab(vocab, 'place', p.name, 0.25);
      if (p.isAnomaly && p.anomalyDescription && p.visited) {
        rewardVocab(vocab, 'anomaly', p.anomalyDescription, 0.35);
      }
    }
    skill = Math.round(clamp(skill + 0.015, 0.3, 0.96) * 1000) / 1000;
  }

  const outcome: MemoryBridgeRecord['outcome'] =
    dream.phase === 'woke_chosen'
      ? 'woke_chosen'
      : dream.phase === 'collapsed'
        ? 'collapsed'
        : 'woke_unlucid';

  const record: MemoryBridgeRecord = {
    nightNumber: dream.nightNumber,
    theme: dream.theme,
    physicsRule: dream.physicsRule,
    figure: dream.figure,
    imaginedSelf: dream.imaginedSelf.form,
    outcome,
    lucidAtStep: dream.lucidAtStep,
    totalSteps: dream.stepsTaken,
    completedActsCount: dream.completedActs.length,
    fullMastery: dream.fullMastery,
    wholeInvented: dream.wholeInvented,
    wholeArcInvented: dream.wholeArcInvented,
    summary:
      outcome === 'woke_chosen'
        ? `Night #${dream.nightNumber}: Lucid at step ${dream.lucidAtStep}. Completed ${dream.completedActs.length}/7 acts ("${dream.theme}") and chose to wake with memory.`
        : outcome === 'collapsed'
          ? `Night #${dream.nightNumber}: Realised lucidity at step ${dream.lucidAtStep}, then collapsed under resistance after ${dream.completedActs.length}/7 acts.`
          : `Night #${dream.nightNumber}: Walked all ${dream.stepsTaken} steps inside "${dream.theme}" as a guest without realising.`,
  };

  const milestones = { ...state.milestones };
  if (dream.lucidAtStep !== null && milestones.firstLucidNight === null) {
    milestones.firstLucidNight = dream.nightNumber;
  }
  if (dream.wholeInvented && milestones.firstWholeInventedNight === null) {
    milestones.firstWholeInventedNight = dream.nightNumber;
  }
  if (dream.fullMastery && milestones.firstFullMasteryNight === null) {
    milestones.firstFullMasteryNight = dream.nightNumber;
  }
  if (dream.wholeArcInvented && milestones.firstWholeArcNight === null) {
    milestones.firstWholeArcNight = dream.nightNumber;
  }

  return {
    ...state,
    skill,
    vocab,
    activeDream: dream,
    memories: [record, ...state.memories].slice(0, 60),
    milestones,
  };
}

/**
 * Run a complete single night automatically (walk loop → reality check → attempt all 7 acts → wake/collapse).
 */
export function runSingleNightAuto(
  state: ArcProgressionState,
  rng: () => number = Math.random
): ArcProgressionState {
  const nextNightNo = state.nightNumber + 1;
  const { vocab, dream: initialDream } = generateNightDream(state.vocab, nextNightNo, rng);

  let currentDream = initialDream;
  while (currentDream.phase === 'dream_walk') {
    currentDream = stepDreamRingWalk(currentDream, state.anchor, rng);
  }

  let workingState: ArcProgressionState = {
    ...state,
    nightNumber: nextNightNo,
    vocab,
    activeDream: currentDream,
  };

  if (currentDream.phase === 'woke_unlucid') {
    return commitNightToMemoryBridge(workingState);
  }

  // Lucid! Attempt all 7 mastery acts in sequence until chosen waking or collapse
  for (const act of MASTERY_ACTS) {
    if (!workingState.activeDream || workingState.activeDream.phase !== 'lucid') break;
    const outcome = attemptMasteryAct(workingState, act.id, rng);
    workingState = outcome.nextState;
    // If choose_wake fails without collapse, keep retrying until chosen wake or collapse
    if (act.id === 'choose_wake' && !outcome.succeeded) {
      let retries = 0;
      while (
        workingState.activeDream &&
        workingState.activeDream.phase === 'lucid' &&
        retries < 6
      ) {
        const retry = attemptMasteryAct(workingState, 'choose_wake', rng);
        workingState = retry.nextState;
        retries += 1;
      }
    }
  }

  if (workingState.activeDream && workingState.activeDream.phase === 'lucid') {
    workingState = commitNightToMemoryBridge({
      ...workingState,
      activeDream: { ...workingState.activeDream, phase: 'woke_chosen' },
    });
  }

  return workingState;
}

/**
 * Fast-forward N nights across the 6D generator to observe non-pruning vocabulary growth,
 * skill progression, and whole-invented / full-mastery / whole-arc milestones.
 */
export function simulateMultipleNights(
  state: ArcProgressionState,
  nights: number,
  rng: () => number = Math.random
): ArcProgressionState {
  const count = Math.max(1, Math.min(200, Math.floor(nights)));
  let curr = state;
  for (let i = 0; i < count; i++) {
    curr = runSingleNightAuto(curr, rng);
  }
  return curr;
}

/**
 * Project a 5D Dream World Ring into live 3D Three.js entities, environment, physics,
 * and camera vantage pointing at the observer's current ring place!
 */
export function projectDreamRingTo3D(dream: DreamWorld5D): Projected3DDream {
  const themeLower = dream.theme.toLowerCase();
  const physLower = dream.physicsRule.toLowerCase();

  let atmosphere: AtmospherePreset = 'twilight';
  let terrain: TerrainMode = 'dunes';
  let weather: WeatherMode = 'fireflies';

  if (/sea|ocean|salt|water/.test(themeLower)) {
    atmosphere = 'ocean';
    terrain = 'ocean';
    weather = 'mist';
  } else if (/frozen|still|clock|corridor/.test(themeLower)) {
    atmosphere = 'mist';
    terrain = 'alpine';
    weather = 'snow';
  } else if (/horizon|sky|astral|impossible/.test(themeLower)) {
    atmosphere = 'cosmos';
    terrain = 'dunes';
    weather = 'fireflies';
  } else if (/threshold|dawn|architecture/.test(themeLower)) {
    atmosphere = 'dawn';
    terrain = 'meadow';
    weather = 'mist';
  }

  let gravity = 0.6;
  let timeScale = 0.85;
  let spatialWarp = 0.15;

  if (/invert|-0\./.test(physLower)) {
    gravity = -0.35;
    spatialWarp = 0.3;
  } else if (/zero-g|weightless/.test(physLower)) {
    gravity = 0.0;
    spatialWarp = 0.25;
  } else if (/lunar|0\.25/.test(physLower)) {
    gravity = 0.25;
  } else if (/stillness|dilated|0\.2/.test(physLower)) {
    timeScale = 0.2;
  } else if (/reverse/.test(physLower)) {
    timeScale = -0.5;
  } else if (/non-euclidean|warp/.test(physLower)) {
    spatialWarp = 0.55;
  }

  const environment: DreamEnvironment = {
    atmosphere,
    terrain,
    weather,
    waterLevel: terrain === 'ocean' ? 0.0 : -0.6,
    spontaneousDrift: dream.phase === 'dream_walk',
  };

  const physics = sanitizePhysics({ gravity, timeScale, spatialWarp });

  const entities: DreamEntity[] = dream.places.map((p) => {
    const y = groundHeightAt(p.position.x, p.position.z, terrain);
    const label = p.isExit && dream.phase === 'lucid' ? `${p.name} [Exit]` : p.name;
    return createEntityRecord({
      id: `ring-n${dream.nightNumber}-p${p.index}`,
      kind: p.entityKind,
      name: label,
      position: { x: p.position.x, y, z: p.position.z },
      scale: p.index === dream.currentPlaceIndex ? 1.25 : 0.95,
      finish: p.finish,
      note: p.isAnomaly
        ? `Anomaly place: ${p.anomalyDescription}`
        : `Ring place #${p.index + 1}`,
    });
  });

  // Add the Dream Figure inside the ring
  const figLower = dream.figure.toLowerCase();
  const figureKind: EntityKind = /antler|stag|spirit/.test(figLower)
    ? 'stag'
    : /archivist|cartographer|witness/.test(figLower)
      ? 'sage'
      : 'wanderer';

  entities.push(
    createEntityRecord({
      id: `ring-n${dream.nightNumber}-figure`,
      kind: figureKind,
      name: dream.figure,
      position: { x: 0, y: groundHeightAt(0, -4, terrain), z: -4 },
      scale: 1.15,
      finish: dream.phase === 'lucid' ? 'gold' : 'quartz',
      note: `Dream Figure for Night #${dream.nightNumber}`,
    })
  );

  // Add a hovering Ringed Planet if cosmos or lucid mastery
  if (atmosphere === 'cosmos' || dream.completedActs.length >= 2) {
    entities.push(
      createEntityRecord({
        id: `ring-n${dream.nightNumber}-planet`,
        kind: 'planet',
        name: `5D Horizon`,
        position: { x: 0, y: 18, z: -30 },
        scale: 1.35,
        finish: 'quartz',
        note: `5D Dream World celestial beacon`,
      })
    );
  }

  // Position camera gently inward from the observer's current place looking at it
  const activePlace = dream.places[dream.currentPlaceIndex] ?? dream.places[0];
  const dist = Math.hypot(activePlace.position.x, activePlace.position.z) || 1;
  const nx = activePlace.position.x / dist;
  const nz = activePlace.position.z / dist;
  const camX = activePlace.position.x - nx * 12;
  const camZ = activePlace.position.z - nz * 12;
  const camY = Math.max(3.2, groundHeightAt(camX, camZ, terrain) + 3.0);

  return {
    entities,
    environment,
    physics,
    cameraPosition: { x: camX, y: camY, z: camZ },
    cameraTarget: {
      x: activePlace.position.x,
      y: groundHeightAt(activePlace.position.x, activePlace.position.z, terrain) + 2.2,
      z: activePlace.position.z,
    },
  };
}

export function getBlankResetProjection(): Projected3DDream {
  return {
    entities: [],
    environment: { ...INITIAL_ENVIRONMENT },
    physics: { ...INITIAL_PHYSICS },
    cameraPosition: { x: 0, y: 2.35, z: 11 },
    cameraTarget: { x: 0, y: 2, z: -2 },
  };
}

// =============================================================================
// THE BRIDGE: Software Sensory Rehearsal <-> Real Human Sleep <-> Morning Journal
// =============================================================================

const SENSORY_SIGHT = [
  'light arrives from no visible source',
  'colours are slightly too deep',
  'edges breathe when unwatched',
  'the horizon is closer than it should be',
] as const;

const SENSORY_SOUND = [
  'a hum under everything, almost a voice',
  'your footsteps echo twice',
  'silence has texture, like cloth',
  'distant water, or wind through wires',
] as const;

const SENSORY_TOUCH = [
  'the air is warm against your face',
  'the ground gives slightly, like sand',
  'your hands feel larger than they are',
  'a cool current moves past your skin',
] as const;

const SENSORY_BALANCE = [
  'gravity leans a degree sideways',
  'you feel taller than your body',
  'standing still feels like slow falling',
  'your weight shifts before you move',
] as const;

const SENSORY_EMOTION = [
  'a quiet urgency, unnamed',
  'nostalgia for a place you never lived',
  'the feeling of being expected somewhere',
  'calm with something underneath',
] as const;

function deterministicHash(input: string): number {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Deterministic full-sensory rendering of one dream place for Evening first-person rehearsal.
 */
export function renderSensoryScene(
  place: string,
  physicsRule: string,
  anomaly: string | null = null,
  emotion: string | null = null
): SensoryCueCard {
  const h = deterministicHash(place);
  return {
    place,
    sight: SENSORY_SIGHT[h % SENSORY_SIGHT.length],
    sound: SENSORY_SOUND[Math.floor(h / 7) % SENSORY_SOUND.length],
    touch: SENSORY_TOUCH[Math.floor(h / 13) % SENSORY_TOUCH.length],
    balance: SENSORY_BALANCE[Math.floor(h / 29) % SENSORY_BALANCE.length],
    feeling: emotion && emotion.trim() ? emotion.trim() : SENSORY_EMOTION[Math.floor(h / 43) % SENSORY_EMOTION.length],
    physics: physicsRule,
    anomaly,
  };
}

/**
 * Look up the personal emotion associated with a place/figure/theme seed if one exists.
 */
export function findSeedEmotion(vocab: ArcVocabState, kind: VocabKind, name: string): string | null {
  const entry = vocab.pools[kind].find((e) => e.name.toLowerCase() === name.toLowerCase());
  return entry?.emotion ?? null;
}

/**
 * Evening: inject a real memory / person / place / anomaly / theme / physics / self
 * into the 6D generator at high weight (3.0; or +1.0 if already present). Never pruned.
 */
export function addPersonalSeed(
  state: ArcProgressionState,
  kind: VocabKind,
  rawText: string,
  rawEmotion: string | null = null
): ArcProgressionState {
  const text = rawText.trim();
  if (!text) return state;
  const emotion = rawEmotion && rawEmotion.trim() ? rawEmotion.trim() : null;

  const vocab = cloneVocab(state.vocab);
  const existing = vocab.pools[kind].find(
    (e) => e.name.toLowerCase() === text.toLowerCase()
  );

  if (existing) {
    rewardVocab(vocab, kind, existing.name, 1.0);
    existing.isPersonalSeed = true;
    if (emotion) existing.emotion = emotion;
  } else {
    vocab.pools[kind].push({
      name: text,
      kind,
      weight: 3.0,
      isOriginal: false,
      isPersonalSeed: true,
      emotion,
      parents: ['personal-memory'],
      bornDream: state.nightNumber,
      uses: 0,
    });
    vocab.totalInventions += 1;
  }

  const seedRecord: PersonalSeed = {
    id: `seed-${Date.now()}-${state.bridge.seeds.length + 1}`,
    kind,
    text,
    emotion,
    addedAt: new Date().toISOString(),
  };

  return {
    ...state,
    vocab,
    bridge: {
      ...state.bridge,
      seeds: [seedRecord, ...state.bridge.seeds],
    },
  };
}

/**
 * Evening: set the single intention / reality-check anchor carried into real sleep.
 */
export function setSleepIntention(
  state: ArcProgressionState,
  rawIntention: string
): ArcProgressionState {
  const trimmed = rawIntention.trim();
  return {
    ...state,
    bridge: {
      ...state.bridge,
      intention: trimmed.length > 0 ? trimmed : null,
    },
  };
}

/**
 * Evening Sensory Rehearsal: dreamer personally decides whether to catch an anomaly
 * with a Reality Check (y -> lucidity & caughtAnomalies + 1) or walk past (n -> missedAnomalies + 1).
 */
export function resolveRehearsalAnomalyCheck(
  state: ArcProgressionState,
  didRealityCheck: boolean
): ArcProgressionState {
  const dream = state.activeDream;
  if (!dream || dream.phase !== 'dream_walk') return state;

  const currentPlace = dream.places[dream.currentPlaceIndex];
  const nextSteps = dream.stepsTaken + 1;

  if (didRealityCheck) {
    const nextDream: DreamWorld5D = {
      ...dream,
      phase: 'lucid',
      stepsTaken: nextSteps,
      lucidAtStep: nextSteps,
      trace: [
        ...dream.trace,
        {
          step: nextSteps,
          phase: 'lucid' as NightPhase,
          placeIndex: dream.currentPlaceIndex,
          text: `REALISATION at "${currentPlace.name}" (${currentPlace.anomalyDescription ?? 'anomaly'}): "This is my dream. Awareness + control — mastery is yours to take."`,
        },
      ].slice(-40),
    };
    return {
      ...state,
      activeDream: nextDream,
      bridge: {
        ...state.bridge,
        caughtAnomalies: state.bridge.caughtAnomalies + 1,
      },
    };
  }

  // Dreamer walked past the anomaly without checking reality -> advance around the ring
  const nextIndex = (dream.currentPlaceIndex + 1) % dream.places.length;
  const places = dream.places.map((p, idx) =>
    idx === nextIndex ? { ...p, visited: true } : p
  );
  const reachedMax = nextSteps >= dream.maxSteps;
  const nextPhase: NightPhase = reachedMax ? 'woke_unlucid' : 'dream_walk';

  const nextDream: DreamWorld5D = {
    ...dream,
    places,
    currentPlaceIndex: nextIndex,
    stepsTaken: nextSteps,
    phase: nextPhase,
    trace: [
      ...dream.trace,
      {
        step: nextSteps,
        phase: nextPhase,
        placeIndex: nextIndex,
        text: reachedMax
          ? 'The dream looped on. Tonight, in real sleep, watch for the anomaly you walked past.'
          : `Walked past anomaly at "${currentPlace.name}" onto "${places[nextIndex].name}". Tonight in real sleep, watch for this sign.`,
      },
    ].slice(-40),
  };

  let updated: ArcProgressionState = {
    ...state,
    activeDream: nextDream,
    bridge: {
      ...state.bridge,
      missedAnomalies: state.bridge.missedAnomalies + (currentPlace?.isAnomaly ? 1 : 0),
    },
  };

  if (reachedMax) {
    updated = commitNightToMemoryBridge(updated);
  }
  return updated;
}

export interface MorningJournalInput {
  text: string;
  lucid: boolean;
  lucidityLevel?: 'none' | 'semi' | 'full';
  skipped?: boolean;
  anomalies?: string[];
  places?: string[];
  figures?: string[];
  themes?: string[];
  emotion?: string | null;
  acts?: string[];
}

/**
 * Morning: ingest a real dream report.
 * - Real dream signs become generator anomalies at weight 3.0 (never pruned)
 * - Real places, figures, and themes enter vocabulary at weight 3.0
 * - Anchor moves with real lucidity (+0.08 capped at 0.95), semi-lucidity (+0.03), or missed anomalies (-0.02 floored at 0.05)
 * - Real lucid nights grow skill (+0.01 * max(1, acts.length), capped at 1.0); semi-lucid grows (+0.005)
 */
export function ingestMorningJournal(
  state: ArcProgressionState,
  input: MorningJournalInput
): { nextState: ArcProgressionState; entry: MorningJournalEntry } {
  const cleanList = (arr?: string[]) =>
    (arr ?? []).map((s) => s.trim()).filter((s) => s.length > 0);

  const skipped = Boolean(input.skipped);
  const anomalies = skipped ? [] : cleanList(input.anomalies);
  const places = skipped ? [] : cleanList(input.places);
  const figures = skipped ? [] : cleanList(input.figures);
  const themes = skipped ? [] : cleanList(input.themes);
  const acts = skipped ? [] : cleanList(input.acts);
  const emotion = !skipped && input.emotion && input.emotion.trim() ? input.emotion.trim() : null;
  const text = input.text.trim();

  const resolvedLevel: 'none' | 'semi' | 'full' = skipped
    ? 'none'
    : input.lucidityLevel ?? (input.lucid ? 'full' : 'none');
  const isFullLucid = resolvedLevel === 'full';
  const isSemiLucid = resolvedLevel === 'semi';

  let working = state;
  if (!skipped) {
    for (const item of anomalies) working = addPersonalSeed(working, 'anomaly', item, emotion);
    for (const item of places) working = addPersonalSeed(working, 'place', item, emotion);
    for (const item of figures) working = addPersonalSeed(working, 'figure', item, emotion);
    for (const item of themes) working = addPersonalSeed(working, 'theme', item, emotion);
  }

  const anchorBefore = working.anchor;
  let anchorAfter = anchorBefore;
  let nextSkill = working.skill;
  let caughtAnomalies = working.bridge.caughtAnomalies;
  let missedAnomalies = working.bridge.missedAnomalies;
  let lucidReports = working.bridge.lucidReports;

  if (isFullLucid) {
    lucidReports += 1;
    caughtAnomalies += anomalies.length;
    anchorAfter = Math.min(0.95, Math.round((anchorBefore + 0.08) * 1000) / 1000);
    nextSkill = Math.min(
      1.0,
      Math.round((working.skill + 0.01 * Math.max(1, acts.length)) * 1000) / 1000
    );
  } else if (isSemiLucid) {
    caughtAnomalies += anomalies.length;
    anchorAfter = Math.min(0.95, Math.round((anchorBefore + 0.03) * 1000) / 1000);
    nextSkill = Math.min(1.0, Math.round((working.skill + 0.005) * 1000) / 1000);
  } else if (!skipped) {
    missedAnomalies += anomalies.length;
    if (anomalies.length > 0) {
      anchorAfter = Math.max(0.05, Math.round((anchorBefore - 0.02) * 1000) / 1000);
    }
  }

  const entry: MorningJournalEntry = {
    id: `jrn-${Date.now()}-${working.bridge.journal.length + 1}`,
    ts: new Date().toISOString(),
    text: text || (skipped ? '(Skipped morning journal)' : '(Morning dream note)'),
    lucid: isFullLucid,
    lucidityLevel: resolvedLevel,
    skipped,
    anomalies,
    places,
    figures,
    themes,
    emotion,
    acts,
    anchorBefore,
    anchorAfter,
  };

  const nextState: ArcProgressionState = {
    ...working,
    anchor: anchorAfter,
    skill: nextSkill,
    bridge: {
      ...working.bridge,
      reports: skipped ? working.bridge.reports : working.bridge.reports + 1,
      lucidReports,
      caughtAnomalies,
      missedAnomalies,
      journal: [entry, ...working.bridge.journal].slice(0, 200),
    },
  };

  return { nextState, entry };
}

/**
 * Matches bridge.py `report` output for live feedback tracking.
 */
export function getBridgeReport(state: ArcProgressionState): BridgeReportSummary {
  const vocabTotal = (Object.keys(state.vocab.pools) as VocabKind[]).reduce(
    (sum, k) => sum + state.vocab.pools[k].length,
    0
  );
  return {
    intention: state.bridge.intention,
    anchor: Math.round(state.anchor * 1000) / 1000,
    reports: state.bridge.reports,
    lucidReports: state.bridge.lucidReports,
    caughtAnomalies: state.bridge.caughtAnomalies,
    missedAnomalies: state.bridge.missedAnomalies,
    personalSeeds: state.bridge.seeds.length,
    vocabulary: vocabTotal,
    skill: Math.round(state.skill * 1000) / 1000,
    nightsRehearsed: state.nightNumber,
  };
}

/**
 * Format morning dream journal entries into standard JSONL (journal.jsonl), chronological oldest-first.
 */
export function formatJournalAsJsonl(entries: MorningJournalEntry[]): string {
  return [...entries]
    .reverse()
    .map((e) =>
      JSON.stringify({
        ts: e.ts,
        text: e.text,
        lucid: e.lucid,
        anomalies: e.anomalies,
        places: e.places,
        figures: e.figures,
        themes: e.themes,
        emotion: e.emotion,
        acts: e.acts,
      })
    )
    .join('\n');
}

/**
 * Safely hydrate a saved ArcProgressionState from localStorage (migrating older shapes cleanly).
 */
export function hydrateProgressionState(raw: unknown): ArcProgressionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ArcProgressionState>;
  if (!obj.vocab || !obj.vocab.pools || typeof obj.nightNumber !== 'number') return null;
  const base = createInitialProgression(typeof obj.anchor === 'number' ? obj.anchor : 0.25);
  return {
    ...base,
    ...obj,
    milestones: { ...base.milestones, ...(obj.milestones ?? {}) },
    bridge: {
      ...base.bridge,
      ...(obj.bridge ?? {}),
      seeds: Array.isArray(obj.bridge?.seeds) ? obj.bridge.seeds : [],
      journal: Array.isArray(obj.bridge?.journal) ? obj.bridge.journal : [],
    },
  };
}

