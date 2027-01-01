import type {
  AtmospherePreset,
  DreamEntity,
  DreamEnvironment,
  EntityKind,
  MaterialFinish,
  TerrainMode,
  WeatherMode,
} from './dream-types';
import { createEntityRecord, groundHeightAt } from './dream-math';

export interface CreationCatalogItem {
  kind: EntityKind;
  label: string;
  category: 'structure' | 'nature' | 'character' | 'artifact';
  defaultFinish: MaterialFinish;
  description: string;
}

export const CREATION_CATALOG: CreationCatalogItem[] = [
  {
    kind: 'temple',
    label: 'Temple Sanctuary',
    category: 'structure',
    defaultFinish: 'alabaster',
    description: 'Stepped colonnade sanctuary with tiered lantern spire',
  },
  {
    kind: 'cottage',
    label: 'Village Cottage',
    category: 'structure',
    defaultFinish: 'terracotta',
    description: 'Timber-framed dwelling with pitched roof and warm hearth',
  },
  {
    kind: 'spire',
    label: 'Skyline Spire',
    category: 'structure',
    defaultFinish: 'obsidian',
    description: 'Cantilevered architectural tower with luminous crown',
  },
  {
    kind: 'arch',
    label: 'Threshold Arch',
    category: 'structure',
    defaultFinish: 'gold',
    description: 'Carved stone portal framing transitions between realms',
  },
  {
    kind: 'tree',
    label: 'Ancient Tree',
    category: 'nature',
    defaultFinish: 'terracotta',
    description: 'Rooted sculptural tree with layered organic canopy',
  },
  {
    kind: 'mountain',
    label: 'Mountain Peak',
    category: 'nature',
    defaultFinish: 'alabaster',
    description: 'Multi-ridge alpine massif with snow-dusted summit',
  },
  {
    kind: 'planet',
    label: 'Ringed Planet',
    category: 'nature',
    defaultFinish: 'quartz',
    description: 'Suspended celestial sphere with tilted rings and moonlet',
  },
  {
    kind: 'orrery',
    label: 'Geometry Orrery',
    category: 'artifact',
    defaultFinish: 'gold',
    description: 'Harmonic gimbal instrument for mathematical contemplation',
  },
  {
    kind: 'wanderer',
    label: 'Dream Wanderer',
    category: 'character',
    defaultFinish: 'alabaster',
    description: 'Autonomous lantern-bearing traveler roaming the canvas',
  },
  {
    kind: 'stag',
    label: 'Spirit Stag',
    category: 'character',
    defaultFinish: 'quartz',
    description: 'Crystalline woodland creature moving with quiet curiosity',
  },
  {
    kind: 'sage',
    label: 'Symbolic Guide',
    category: 'character',
    defaultFinish: 'gold',
    description: 'Contemplative archetype framed by orbiting brass rings',
  },
];

export interface BiomeBlueprint {
  id: string;
  label: string;
  subtitle: string;
  environment: DreamEnvironment;
  build: () => DreamEntity[];
}

export const BIOME_BLUEPRINTS: BiomeBlueprint[] = [
  {
    id: 'sanctuary',
    label: 'Mountain Temple',
    subtitle: 'Alpine sanctuary, pine grove, and symbolic guide',
    environment: {
      atmosphere: 'dawn',
      terrain: 'alpine',
      weather: 'mist',
      waterLevel: -2.0,
      spontaneousDrift: true,
    },
    build: () => {
      const terrain: TerrainMode = 'alpine';
      const items: Array<{ kind: EntityKind; name: string; x: number; z: number; finish: MaterialFinish; scale?: number; rot?: number }> = [
        { kind: 'temple', name: 'Summit Sanctuary', x: 0, z: -12, finish: 'alabaster', scale: 1.2 },
        { kind: 'arch', name: 'Gate of Lucidity', x: 0, z: -2, finish: 'gold', scale: 1.0 },
        { kind: 'sage', name: 'Mountain Guide', x: 4, z: -6, finish: 'gold', scale: 1.0 },
        { kind: 'tree', name: 'Cedar Sentinel', x: -7, z: -9, finish: 'terracotta', scale: 1.15 },
        { kind: 'tree', name: 'Highland Cypress', x: 8, z: -11, finish: 'terracotta', scale: 0.95 },
        { kind: 'mountain', name: 'North Massif', x: -18, z: -28, finish: 'alabaster', scale: 1.35 },
        { kind: 'mountain', name: 'East Ridge', x: 20, z: -24, finish: 'alabaster', scale: 1.15 },
      ];
      return items.map((it, idx) =>
        createEntityRecord({
          id: `biome-sanc-${Date.now()}-${idx}`,
          kind: it.kind,
          name: it.name,
          position: { x: it.x, y: groundHeightAt(it.x, it.z, terrain), z: it.z },
          finish: it.finish,
          scale: it.scale,
          rotationY: it.rot ?? idx * 0.4,
        })
      );
    },
  },
  {
    id: 'citadel',
    label: 'Dream City',
    subtitle: 'Architectural spires, avenues, and wandering dreamers',
    environment: {
      atmosphere: 'twilight',
      terrain: 'blank',
      weather: 'fireflies',
      waterLevel: -2.0,
      spontaneousDrift: true,
    },
    build: () => {
      const items: Array<{ kind: EntityKind; name: string; x: number; z: number; finish: MaterialFinish; scale?: number }> = [
        { kind: 'spire', name: 'Central Monolith', x: 0, z: -16, finish: 'obsidian', scale: 1.35 },
        { kind: 'spire', name: 'West Glass Tower', x: -11, z: -12, finish: 'quartz', scale: 1.0 },
        { kind: 'spire', name: 'East Brass Tower', x: 11, z: -11, finish: 'gold', scale: 1.1 },
        { kind: 'cottage', name: 'Corner Atelier', x: -8, z: -3, finish: 'terracotta', scale: 0.95 },
        { kind: 'arch', name: 'Promenade Portal', x: 0, z: -4, finish: 'alabaster', scale: 1.0 },
        { kind: 'orrery', name: 'Plaza Observatory', x: 6, z: -4, finish: 'gold', scale: 0.9 },
        { kind: 'wanderer', name: 'Evening Walker', x: -3, z: -6, finish: 'alabaster', scale: 1.0 },
        { kind: 'wanderer', name: 'Dream Cartographer', x: 4, z: -8, finish: 'quartz', scale: 1.0 },
      ];
      return items.map((it, idx) =>
        createEntityRecord({
          id: `biome-city-${Date.now()}-${idx}`,
          kind: it.kind,
          name: it.name,
          position: { x: it.x, y: 0, z: it.z },
          finish: it.finish,
          scale: it.scale,
        })
      );
    },
  },
  {
    id: 'cosmos',
    label: 'Celestial Observatory',
    subtitle: 'Ringed planets, mathematical orreries, and twilight stillness',
    environment: {
      atmosphere: 'cosmos',
      terrain: 'dunes',
      weather: 'fireflies',
      waterLevel: -3.0,
      spontaneousDrift: true,
    },
    build: () => {
      const terrain: TerrainMode = 'dunes';
      const items: Array<{ kind: EntityKind; name: string; x: number; y?: number; z: number; finish: MaterialFinish; scale?: number }> = [
        { kind: 'orrery', name: 'Prime Harmonic Orrery', x: 0, z: -9, finish: 'gold', scale: 1.35 },
        { kind: 'planet', name: 'Aurelia Ringed World', x: -12, y: 15, z: -22, finish: 'quartz', scale: 1.4 },
        { kind: 'planet', name: 'Obsidian Moon', x: 15, y: 18, z: -26, finish: 'gold', scale: 0.9 },
        { kind: 'arch', name: 'Meridian Gate', x: -7, z: -6, finish: 'obsidian', scale: 1.0 },
        { kind: 'sage', name: 'Astronomer Archetype', x: 5, z: -7, finish: 'alabaster', scale: 1.05 },
      ];
      return items.map((it, idx) =>
        createEntityRecord({
          id: `biome-cos-${Date.now()}-${idx}`,
          kind: it.kind,
          name: it.name,
          position: {
            x: it.x,
            y: it.y ?? groundHeightAt(it.x, it.z, terrain),
            z: it.z,
          },
          finish: it.finish,
          scale: it.scale,
        })
      );
    },
  },
  {
    id: 'archipelago',
    label: 'Quiet Ocean Shoal',
    subtitle: 'Luminous sea horizon, floating sanctuary, and diving realm',
    environment: {
      atmosphere: 'ocean',
      terrain: 'ocean',
      weather: 'mist',
      waterLevel: 0.0,
      spontaneousDrift: true,
    },
    build: () => {
      const terrain: TerrainMode = 'ocean';
      const items: Array<{ kind: EntityKind; name: string; x: number; z: number; finish: MaterialFinish; scale?: number }> = [
        { kind: 'temple', name: 'Tidal Pavilion', x: 0, z: -8, finish: 'alabaster', scale: 1.1 },
        { kind: 'tree', name: 'Shoal Banyan', x: -5, z: -5, finish: 'terracotta', scale: 1.0 },
        { kind: 'stag', name: 'Tide Spirit', x: 4, z: -4, finish: 'quartz', scale: 1.0 },
        { kind: 'planet', name: 'Tidal Moon', x: 10, z: -25, finish: 'alabaster', scale: 1.2 },
      ];
      return items.map((it, idx) =>
        createEntityRecord({
          id: `biome-sea-${Date.now()}-${idx}`,
          kind: it.kind,
          name: it.name,
          position: {
            x: it.x,
            y: it.kind === 'planet' ? 16 : Math.max(0, groundHeightAt(it.x, it.z, terrain)),
            z: it.z,
          },
          finish: it.finish,
          scale: it.scale,
        })
      );
    },
  },
];

export const ATMOSPHERE_META: Record<
  AtmospherePreset,
  {
    label: string;
    skyHex: string;
    fogHex: string;
    fogDensity: number;
    sunHex: string;
    sunIntensity: number;
    hemiSkyHex: string;
    hemiGroundHex: string;
    hemiIntensity: number;
    isDark: boolean;
  }
> = {
  blank: {
    label: 'Blank Canvas',
    skyHex: '#eef0f4',
    fogHex: '#eef0f4',
    fogDensity: 0.014,
    sunHex: '#fff5e4',
    sunIntensity: 1.85,
    hemiSkyHex: '#dce8f8',
    hemiGroundHex: '#cfd3dc',
    hemiIntensity: 1.1,
    isDark: false,
  },
  dawn: {
    label: 'Golden Dawn',
    skyHex: '#f1dfd0',
    fogHex: '#edd6c4',
    fogDensity: 0.016,
    sunHex: '#ffc685',
    sunIntensity: 2.2,
    hemiSkyHex: '#c8d6eb',
    hemiGroundHex: '#8d7968',
    hemiIntensity: 0.95,
    isDark: false,
  },
  twilight: {
    label: 'Twilight Indigo',
    skyHex: '#1b2234',
    fogHex: '#1c2438',
    fogDensity: 0.018,
    sunHex: '#f4b87e',
    sunIntensity: 1.65,
    hemiSkyHex: '#5a78ad',
    hemiGroundHex: '#232836',
    hemiIntensity: 0.85,
    isDark: true,
  },
  ocean: {
    label: 'Pelagic Mist',
    skyHex: '#c8dfe8',
    fogHex: '#c2dce6',
    fogDensity: 0.015,
    sunHex: '#fff3d6',
    sunIntensity: 1.95,
    hemiSkyHex: '#9ac6db',
    hemiGroundHex: '#3c6878',
    hemiIntensity: 1.0,
    isDark: false,
  },
  cosmos: {
    label: 'Cosmic Void',
    skyHex: '#0d111a',
    fogHex: '#0f1420',
    fogDensity: 0.011,
    sunHex: '#f5d9a8',
    sunIntensity: 1.75,
    hemiSkyHex: '#4f6d9e',
    hemiGroundHex: '#171c28',
    hemiIntensity: 0.75,
    isDark: true,
  },
  mist: {
    label: 'Forest Mist',
    skyHex: '#d9e3dc',
    fogHex: '#d2ded6',
    fogDensity: 0.02,
    sunHex: '#fff1d0',
    sunIntensity: 1.75,
    hemiSkyHex: '#b8d1c2',
    hemiGroundHex: '#637568',
    hemiIntensity: 0.95,
    isDark: false,
  },
};

export const MATERIAL_FINISH_META: Record<
  MaterialFinish,
  { label: string; primaryHex: string; accentHex: string; roughness: number; metalness: number }
> = {
  alabaster: {
    label: 'Alabaster',
    primaryHex: '#edeae4',
    accentHex: '#c7a467',
    roughness: 0.74,
    metalness: 0.05,
  },
  gold: {
    label: 'Brushed Brass',
    primaryHex: '#d3a655',
    accentHex: '#2f343f',
    roughness: 0.24,
    metalness: 0.88,
  },
  obsidian: {
    label: 'Obsidian',
    primaryHex: '#262b36',
    accentHex: '#d8a657',
    roughness: 0.22,
    metalness: 0.45,
  },
  terracotta: {
    label: 'Terracotta',
    primaryHex: '#b96d51',
    accentHex: '#e7ddd1',
    roughness: 0.82,
    metalness: 0.04,
  },
  quartz: {
    label: 'Luminous Quartz',
    primaryHex: '#8ebcd1',
    accentHex: '#f1f5f9',
    roughness: 0.16,
    metalness: 0.25,
  },
};

export const TERRAIN_OPTIONS: Array<{ id: TerrainMode; label: string }> = [
  { id: 'blank', label: 'Blank Plane' },
  { id: 'meadow', label: 'Rolling Meadow' },
  { id: 'ocean', label: 'Ocean Basin' },
  { id: 'alpine', label: 'Alpine Ridges' },
  { id: 'dunes', label: 'Quiet Dunes' },
];

export const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string }> = [
  { id: 'still', label: 'Stillness' },
  { id: 'mist', label: 'Ascending Mist' },
  { id: 'snow', label: 'Drifting Snow' },
  { id: 'fireflies', label: 'Luminous Motes' },
];

export const SPONTANEOUS_EVENTS: Array<{
  kind: EntityKind;
  name: string;
  finish: MaterialFinish;
  logText: string;
}> = [
  {
    kind: 'wanderer',
    name: 'Unbidden Traveler',
    finish: 'alabaster',
    logText: 'A lantern-bearing traveler materialized near the mist horizon.',
  },
  {
    kind: 'arch',
    name: 'Spontaneous Threshold',
    finish: 'gold',
    logText: 'A freestanding brass threshold condensed out of the dream atmosphere.',
  },
  {
    kind: 'stag',
    name: 'Drifting Spirit Stag',
    finish: 'quartz',
    logText: 'A luminous stag wandered in from beyond the peripheral fog.',
  },
  {
    kind: 'orrery',
    name: 'Harmonic Echo',
    finish: 'gold',
    logText: 'A rotating mathematical orrery crystallized spontaneously in mid-space.',
  },
];

export const STARTER_LAYERED_SVGS: Array<{ id: string; title: string; svg: string }> = [
  {
    id: 'lucid-mandala',
    title: 'Dream Sanctuary Blueprint',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <g id="layer-sky-horizon" data-name="Sky Horizon">
    <rect x="0" y="0" width="800" height="500" fill="#182032" />
    <circle cx="400" cy="215" r="140" fill="#d99b38" fill-opacity="0.22" />
    <circle cx="400" cy="215" r="88" fill="#e9b963" fill-opacity="0.45" />
  </g>
  <g id="layer-sacred-rings" data-name="Harmonic Rings">
    <circle cx="400" cy="215" r="172" fill="none" stroke="#8fbcd4" stroke-width="1.5" stroke-dasharray="6 6" />
    <circle cx="400" cy="215" r="118" fill="none" stroke="#e9b963" stroke-width="2" />
    <line x1="160" y1="215" x2="640" y2="215" stroke="#8fbcd4" stroke-width="1" stroke-opacity="0.5" />
  </g>
  <g id="layer-sanctuary-arch" data-name="Sanctuary Architecture">
    <path d="M 270 370 L 270 230 A 130 130 0 0 1 530 230 L 530 370 Z" fill="#232c42" stroke="#e9b963" stroke-width="2.5" />
    <rect x="240" y="370" width="320" height="22" fill="#d99b38" />
    <rect x="210" y="392" width="380" height="18" fill="#2d374e" />
  </g>
  <g id="layer-inscription" data-name="Title & Inscription">
    <text x="400" y="452" text-anchor="middle" fill="#f4f5f7" font-family="Georgia, serif" font-size="24" letter-spacing="3">LUCID SANCTUARY · LAYER 01</text>
    <text x="400" y="478" text-anchor="middle" fill="#9ca8be" font-family="sans-serif" font-size="13">Edit layers, colors, or copy live — then project onto the 3D canvas</text>
  </g>
</svg>`,
  },
  {
    id: 'celestial-chart',
    title: 'Non-Euclidean Gravity Chart',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <g id="layer-void-field" data-name="Void Backdrop">
    <rect x="0" y="0" width="800" height="500" fill="#101521" />
    <ellipse cx="400" cy="250" rx="310" ry="110" fill="none" stroke="#394966" stroke-width="1.5" />
    <ellipse cx="400" cy="250" rx="220" ry="74" fill="none" stroke="#536b91" stroke-width="1.5" />
  </g>
  <g id="layer-orbit-bodies" data-name="Celestial Bodies">
    <circle cx="400" cy="250" r="46" fill="#d99b38" />
    <circle cx="620" cy="250" r="18" fill="#77b5cf" />
    <circle cx="215" cy="196" r="12" fill="#e5d9c3" />
  </g>
  <g id="layer-grid-vectors" data-name="Gravity Vectors">
    <path d="M 140 360 Q 400 280 660 360" fill="none" stroke="#d99b38" stroke-width="2" />
    <path d="M 140 140 Q 400 220 660 140" fill="none" stroke="#77b5cf" stroke-width="2" />
  </g>
  <g id="layer-annotations" data-name="Chart Labels">
    <text x="400" y="76" text-anchor="middle" fill="#f1f5f9" font-family="Georgia, serif" font-size="22" letter-spacing="2">GRAVITATIONAL WELL STUDY</text>
    <text x="620" y="294" text-anchor="middle" fill="#a8bed6" font-family="monospace" font-size="12">ORBITAL NODE B</text>
  </g>
</svg>`,
  },
];
