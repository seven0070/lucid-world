export type EntityKind =
  | 'temple'
  | 'cottage'
  | 'spire'
  | 'arch'
  | 'tree'
  | 'mountain'
  | 'planet'
  | 'orrery'
  | 'wanderer'
  | 'stag'
  | 'sage'
  | 'canvas_frame';

export type MaterialFinish =
  | 'alabaster'
  | 'gold'
  | 'obsidian'
  | 'terracotta'
  | 'quartz';

export type AtmospherePreset =
  | 'blank'
  | 'dawn'
  | 'twilight'
  | 'ocean'
  | 'cosmos'
  | 'mist';

export type TerrainMode =
  | 'blank'
  | 'meadow'
  | 'ocean'
  | 'alpine'
  | 'dunes';

export type WeatherMode =
  | 'still'
  | 'snow'
  | 'fireflies'
  | 'mist';

export type ExplorationMode =
  | 'walk'
  | 'fly'
  | 'underwater'
  | 'orbit';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DreamEntity {
  id: string;
  kind: EntityKind;
  name: string;
  category: 'structure' | 'nature' | 'character' | 'artifact';
  position: Vec3;
  rotationY: number;
  scale: number;
  finish: MaterialFinish;
  isCharacter: boolean;
  /** Autonomous wander heading in radians for dream characters */
  heading: number;
  /** Vertical velocity for alternative gravity physics */
  velocityY: number;
  /** Optional SVG markup projected onto a 3D canvas_frame */
  svgData?: string;
  /** Subtle descriptive note for memory indexing & semantic search */
  note: string;
  createdAt: number;
}

export interface DreamPhysics {
  /** Gravity in Earth g: -1.5 (ascending) to 2.5 (heavy) */
  gravity: number;
  /** Time dilation multiplier: -1.0 (reverse) to 3.0 (fast) */
  timeScale: number;
  /** Non-Euclidean spatial breathing / warp intensity: 0 to 1 */
  spatialWarp: number;
}

export interface DreamEnvironment {
  atmosphere: AtmospherePreset;
  terrain: TerrainMode;
  weather: WeatherMode;
  waterLevel: number;
  spontaneousDrift: boolean;
}

export interface DreamEventEntry {
  id: string;
  timestamp: number;
  kind: 'creation' | 'drift' | 'reality_check' | 'physics' | 'dialogue';
  text: string;
}

export interface DreamSnapshot {
  id: string;
  title: string;
  summary: string;
  savedAt: number;
  entities: DreamEntity[];
  physics: DreamPhysics;
  environment: DreamEnvironment;
  lucidityScore: number;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
}

export interface DreamWorldState {
  entities: DreamEntity[];
  physics: DreamPhysics;
  environment: DreamEnvironment;
  explorationMode: ExplorationMode;
  lucidityScore: number;
  realityChecksCompleted: number;
  selectedEntityId: string | null;
  events: DreamEventEntry[];
}

export type DockTab =
  | 'conjure'
  | 'explore'
  | 'physics'
  | 'atmosphere'
  | 'inspect';

export type StudioDrawer =
  | null
  | 'night_arc'
  | 'agent'
  | 'mind_lab'
  | 'layers'
  | 'memory'
  | 'reality'
  | 'vault_lifeos'
  | 'morning_capture';
