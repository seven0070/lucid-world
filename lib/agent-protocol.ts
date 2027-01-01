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
import {
  createEntityRecord,
  groundHeightAt,
  INITIAL_ENVIRONMENT,
  INITIAL_PHYSICS,
  sanitizePhysics,
} from './dream-math';

export const ALLOWED_ENTITY_KINDS: readonly EntityKind[] = [
  'temple',
  'cottage',
  'spire',
  'arch',
  'tree',
  'mountain',
  'planet',
  'orrery',
  'wanderer',
  'stag',
  'sage',
] as const;

export const ALLOWED_ATMOSPHERES: readonly AtmospherePreset[] = [
  'blank',
  'dawn',
  'twilight',
  'cosmos',
  'ocean',
  'mist',
] as const;

export const ALLOWED_TERRAINS: readonly TerrainMode[] = [
  'blank',
  'meadow',
  'alpine',
  'ocean',
  'dunes',
] as const;

export const ALLOWED_WEATHER: readonly WeatherMode[] = [
  'still',
  'mist',
  'fireflies',
  'snow',
] as const;

export const ALLOWED_FINISHES: readonly MaterialFinish[] = [
  'alabaster',
  'terracotta',
  'obsidian',
  'gold',
  'quartz',
] as const;

export type AgentAction =
  | {
      type: 'spawn_entity';
      kind: EntityKind;
      name: string;
      x: number;
      z: number;
      y?: number;
      scale: number;
      finish: MaterialFinish;
      rotationY: number;
      note: string;
    }
  | {
      type: 'set_environment';
      atmosphere?: AtmospherePreset;
      terrain?: TerrainMode;
      weather?: WeatherMode;
      spontaneousDrift?: boolean;
    }
  | {
      type: 'set_physics';
      gravity?: number;
      timeScale?: number;
      spatialWarp?: number;
    }
  | {
      type: 'transform_entity';
      targetNameOrId: string;
      finish?: MaterialFinish;
      scale?: number;
      rotationY?: number;
    }
  | {
      type: 'remove_entity';
      targetNameOrId: string;
    }
  | {
      type: 'clear_world';
    }
  | {
      type: 'teleport_camera';
      x: number;
      y: number;
      z: number;
      lookAtX: number;
      lookAtY: number;
      lookAtZ: number;
    }
  | {
      type: 'dream_thought';
      agentName: string;
      thought: string;
      lucidityDelta?: number;
    };

export interface AgentWorldStateSnapshot {
  entities: DreamEntity[];
  environment: DreamEnvironment;
  physics: DreamPhysics;
  lucidityScore: number;
}

export interface AgentThoughtEntry {
  id: string;
  timestamp: number;
  agentName: string;
  source: 'gemini' | 'external';
  thought: string;
  actionsSummary: string[];
}

export interface ApplyActionsResult {
  entities: DreamEntity[];
  environment: DreamEnvironment;
  physics: DreamPhysics;
  lucidityScore: number;
  cameraRequest: { position: Vec3; target: Vec3 } | null;
  thoughts: Array<{ agentName: string; thought: string }>;
  appliedSummary: string[];
}

export const MAX_ACTIONS_PER_BATCH = 12;
export const MAX_WORLD_ENTITIES = 48;

/**
 * Gemini Interactions API & external-agent JSON Schema tool declarations.
 * Works directly with `ai.interactions.create({ tools: LUCID_AGENT_TOOLS })`
 * and is also served via `GET /api/agent/bridge?schema=1` for external agents.
 */
export const LUCID_AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'spawn_entity',
    description:
      'Manifest a bespoke 3D form, building, natural landmark, celestial body, mathematical artifact, or autonomous dream character onto the Lucid World canvas.',
    parameters: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: [...ALLOWED_ENTITY_KINDS],
          description: 'The 3D archetype to conjure into the lucid dream.',
        },
        name: {
          type: 'string',
          description: 'Short poetic name for this creation (2-36 characters).',
        },
        x: {
          type: 'number',
          description: 'Horizontal X coordinate in meters (-45 to 45). Keep 0 near center.',
        },
        z: {
          type: 'number',
          description: 'Depth Z coordinate in meters (-45 to 45). Negative Z is in front of spawn origin.',
        },
        scale: {
          type: 'number',
          description: 'Uniform scale multiplier from 0.5 to 2.2 (default 1.0).',
        },
        finish: {
          type: 'string',
          enum: [...ALLOWED_FINISHES],
          description: 'PBR surface material finish.',
        },
        note: {
          type: 'string',
          description: 'Optional brief symbolic meaning or dream note.',
        },
      },
      required: ['kind', 'name', 'x', 'z'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_environment',
    description:
      'Transform the sky atmosphere, sculpted terrain topography, weather particles, or spontaneous dream drift.',
    parameters: {
      type: 'object',
      properties: {
        atmosphere: {
          type: 'string',
          enum: [...ALLOWED_ATMOSPHERES],
          description: 'Sky lighting and horizon mood.',
        },
        terrain: {
          type: 'string',
          enum: [...ALLOWED_TERRAINS],
          description: 'Ground topography preset.',
        },
        weather: {
          type: 'string',
          enum: [...ALLOWED_WEATHER],
          description: 'Atmospheric particle weather.',
        },
        spontaneousDrift: {
          type: 'boolean',
          description: 'Whether unpredictable unbidden dream events emerge over time.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'set_physics',
    description:
      'Alter the physical laws of the lucid dream: gravity (-1.5g inverted to 2.5g heavy), timeScale (-1.0x reverse, 0 frozen, up to 3.0x), and spatialWarp (0 to 1).',
    parameters: {
      type: 'object',
      properties: {
        gravity: {
          type: 'number',
          description: 'Gravity in Earth Gs (-1.5 to 2.5). 0 is weightless zero-G.',
        },
        timeScale: {
          type: 'number',
          description: 'Time flow multiplier (-1.0 to 3.0). 0 freezes motion.',
        },
        spatialWarp: {
          type: 'number',
          description: 'Non-Euclidean breathing spatial warp intensity (0 to 1).',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'transform_entity',
    description:
      'Modify an existing creation by its id or name, changing its material finish, scale, or orientation.',
    parameters: {
      type: 'object',
      properties: {
        targetNameOrId: {
          type: 'string',
          description: 'Exact id or name of an existing entity in the world.',
        },
        finish: {
          type: 'string',
          enum: [...ALLOWED_FINISHES],
          description: 'New material finish.',
        },
        scale: {
          type: 'number',
          description: 'New scale between 0.5 and 2.2.',
        },
        rotationY: {
          type: 'number',
          description: 'Yaw rotation in radians.',
        },
      },
      required: ['targetNameOrId'],
    },
  },
  {
    type: 'function' as const,
    name: 'remove_entity',
    description: 'Dissolve a creation back into the blank canvas by id or name.',
    parameters: {
      type: 'object',
      properties: {
        targetNameOrId: {
          type: 'string',
          description: 'Exact id or name of the entity to dissolve.',
        },
      },
      required: ['targetNameOrId'],
    },
  },
  {
    type: 'function' as const,
    name: 'teleport_camera',
    description: 'Glide the dreamer perspective to a new vantage point looking at a target coordinate.',
    parameters: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Camera X position (-60 to 60).' },
        y: { type: 'number', description: 'Camera Y altitude (1.8 to 40).' },
        z: { type: 'number', description: 'Camera Z position (-60 to 60).' },
        lookAtX: { type: 'number', description: 'Look-at target X.' },
        lookAtY: { type: 'number', description: 'Look-at target Y.' },
        lookAtZ: { type: 'number', description: 'Look-at target Z.' },
      },
      required: ['x', 'y', 'z'],
    },
  },
  {
    type: 'function' as const,
    name: 'clear_world',
    description: 'Dissolve all creations and return Lucid World to a pure neutral blank canvas.',
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Brief reason for resetting the lucid dream.',
        },
      },
    },
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function finiteOr(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function cleanText(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function isOneOf<T extends string>(val: unknown, list: readonly T[]): val is T {
  return typeof val === 'string' && (list as readonly string[]).includes(val);
}

/**
 * Validate and sanitize a single untrusted tool call / agent command.
 * Returns null if invalid so unsafe or malformed payloads are safely rejected.
 */
export function validateAgentAction(raw: unknown): AgentAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type : typeof obj.name === 'string' ? obj.name : '';
  const args =
    obj.arguments && typeof obj.arguments === 'object'
      ? (obj.arguments as Record<string, unknown>)
      : obj;

  switch (type) {
    case 'spawn_entity': {
      const kind = isOneOf(args.kind, ALLOWED_ENTITY_KINDS) ? args.kind : null;
      if (!kind) return null;
      const x = clamp(finiteOr(args.x, 0), -65, 65);
      const z = clamp(finiteOr(args.z, -12), -65, 65);
      const y =
        typeof args.y === 'number' && Number.isFinite(args.y)
          ? clamp(args.y, -4, 45)
          : undefined;
      const scale = clamp(finiteOr(args.scale, 1), 0.5, 2.2);
      const finish = isOneOf(args.finish, ALLOWED_FINISHES) ? args.finish : 'alabaster';
      const rotationY = clamp(finiteOr(args.rotationY, 0), -Math.PI * 2, Math.PI * 2);
      const name = cleanText(args.name, 40, `Dream ${kind}`);
      const note = cleanText(args.note, 160, `${name} manifested by AI agent.`);
      return { type: 'spawn_entity', kind, name, x, z, y, scale, finish, rotationY, note };
    }

    case 'set_environment': {
      const atmosphere = isOneOf(args.atmosphere, ALLOWED_ATMOSPHERES)
        ? args.atmosphere
        : undefined;
      const terrain = isOneOf(args.terrain, ALLOWED_TERRAINS) ? args.terrain : undefined;
      const weather = isOneOf(args.weather, ALLOWED_WEATHER) ? args.weather : undefined;
      const spontaneousDrift =
        typeof args.spontaneousDrift === 'boolean' ? args.spontaneousDrift : undefined;
      if (
        atmosphere === undefined &&
        terrain === undefined &&
        weather === undefined &&
        spontaneousDrift === undefined
      ) {
        return null;
      }
      return { type: 'set_environment', atmosphere, terrain, weather, spontaneousDrift };
    }

    case 'set_physics': {
      const gravity =
        typeof args.gravity === 'number' && Number.isFinite(args.gravity)
          ? clamp(args.gravity, -1.5, 2.5)
          : undefined;
      const timeScale =
        typeof args.timeScale === 'number' && Number.isFinite(args.timeScale)
          ? clamp(args.timeScale, -1.0, 3.0)
          : undefined;
      const spatialWarp =
        typeof args.spatialWarp === 'number' && Number.isFinite(args.spatialWarp)
          ? clamp(args.spatialWarp, 0, 1)
          : undefined;
      if (gravity === undefined && timeScale === undefined && spatialWarp === undefined) {
        return null;
      }
      return { type: 'set_physics', gravity, timeScale, spatialWarp };
    }

    case 'transform_entity': {
      const targetNameOrId = cleanText(args.targetNameOrId, 60, '');
      if (!targetNameOrId) return null;
      const finish = isOneOf(args.finish, ALLOWED_FINISHES) ? args.finish : undefined;
      const scale =
        typeof args.scale === 'number' && Number.isFinite(args.scale)
          ? clamp(args.scale, 0.5, 2.2)
          : undefined;
      const rotationY =
        typeof args.rotationY === 'number' && Number.isFinite(args.rotationY)
          ? clamp(args.rotationY, -Math.PI * 2, Math.PI * 2)
          : undefined;
      if (finish === undefined && scale === undefined && rotationY === undefined) {
        return null;
      }
      return { type: 'transform_entity', targetNameOrId, finish, scale, rotationY };
    }

    case 'remove_entity': {
      const targetNameOrId = cleanText(args.targetNameOrId, 60, '');
      if (!targetNameOrId) return null;
      return { type: 'remove_entity', targetNameOrId };
    }

    case 'clear_world':
      return { type: 'clear_world' };

    case 'teleport_camera': {
      const x = clamp(finiteOr(args.x, 0), -65, 65);
      const y = clamp(finiteOr(args.y, 3.2), 1.8, 42);
      const z = clamp(finiteOr(args.z, 14), -65, 65);
      const lookAtX = clamp(finiteOr(args.lookAtX, 0), -65, 65);
      const lookAtY = clamp(finiteOr(args.lookAtY, 2), -5, 40);
      const lookAtZ = clamp(finiteOr(args.lookAtZ, -8), -65, 65);
      return { type: 'teleport_camera', x, y, z, lookAtX, lookAtY, lookAtZ };
    }

    case 'dream_thought': {
      const thought = cleanText(args.thought, 420, '');
      if (!thought) return null;
      const agentName = cleanText(args.agentName, 40, 'Lucid Agent');
      const lucidityDelta =
        typeof args.lucidityDelta === 'number' && Number.isFinite(args.lucidityDelta)
          ? clamp(args.lucidityDelta, -10, 10)
          : undefined;
      return { type: 'dream_thought', agentName, thought, lucidityDelta };
    }

    default:
      return null;
  }
}

/**
 * Validate a bounded batch of actions from an AI model or external agent.
 */
export function validateAgentActionBatch(rawList: unknown): {
  actions: AgentAction[];
  rejectedCount: number;
} {
  if (!Array.isArray(rawList)) return { actions: [], rejectedCount: 0 };
  const actions: AgentAction[] = [];
  let rejectedCount = 0;

  for (const item of rawList.slice(0, MAX_ACTIONS_PER_BATCH)) {
    const valid = validateAgentAction(item);
    if (valid) {
      actions.push(valid);
    } else {
      rejectedCount += 1;
    }
  }
  return { actions, rejectedCount };
}

/**
 * Pure deterministic reducer that executes a batch of validated AgentActions
 * against the current Lucid World state snapshot.
 */
export function applyAgentActions(
  current: AgentWorldStateSnapshot,
  actions: AgentAction[]
): ApplyActionsResult {
  let entities = [...current.entities];
  let environment: DreamEnvironment = { ...current.environment };
  let physics: DreamPhysics = { ...current.physics };
  let lucidityScore = current.lucidityScore;
  let cameraRequest: { position: Vec3; target: Vec3 } | null = null;
  const thoughts: Array<{ agentName: string; thought: string }> = [];
  const appliedSummary: string[] = [];

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    switch (action.type) {
      case 'clear_world': {
        entities = [];
        environment = { ...INITIAL_ENVIRONMENT };
        physics = { ...INITIAL_PHYSICS };
        cameraRequest = {
          position: { x: 0, y: 2.35, z: 11 },
          target: { x: 0, y: 2, z: -2 },
        };
        appliedSummary.push('Cleared world back to blank canvas');
        break;
      }

      case 'set_environment': {
        const nextTerrain = action.terrain ?? environment.terrain;
        environment = {
          atmosphere: action.atmosphere ?? environment.atmosphere,
          terrain: nextTerrain,
          weather: action.weather ?? environment.weather,
          waterLevel: nextTerrain === 'ocean' ? 0.0 : -0.6,
          spontaneousDrift:
            action.spontaneousDrift !== undefined
              ? action.spontaneousDrift
              : environment.spontaneousDrift,
        };
        // Re-ground non-planet entities smoothly if terrain changed
        if (action.terrain) {
          entities = entities.map((ent) =>
            ent.kind === 'planet'
              ? ent
              : {
                  ...ent,
                  position: {
                    ...ent.position,
                    y: groundHeightAt(ent.position.x, ent.position.z, nextTerrain),
                  },
                }
          );
        }
        appliedSummary.push(
          `Shifted environment (${environment.atmosphere} sky, ${environment.terrain} terrain, ${environment.weather})`
        );
        break;
      }

      case 'set_physics': {
        physics = sanitizePhysics({
          gravity: action.gravity ?? physics.gravity,
          timeScale: action.timeScale ?? physics.timeScale,
          spatialWarp: action.spatialWarp ?? physics.spatialWarp,
        });
        appliedSummary.push(
          `Set physics (${physics.gravity.toFixed(1)}g, ${physics.timeScale.toFixed(1)}x time, ${Math.round(physics.spatialWarp * 100)}% warp)`
        );
        break;
      }

      case 'spawn_entity': {
        if (entities.length >= MAX_WORLD_ENTITIES) {
          appliedSummary.push(`Skipped ${action.name} (world capacity ${MAX_WORLD_ENTITIES} reached)`);
          break;
        }
        // Offset gently if overlapping an existing entity
        let x = action.x;
        let z = action.z;
        for (let attempt = 0; attempt < 6; attempt++) {
          const overlaps = entities.some(
            (e) => Math.hypot(e.position.x - x, e.position.z - z) < 3.2
          );
          if (!overlaps) break;
          const angle = (attempt + 1) * 1.15;
          x = clamp(x + Math.cos(angle) * 4.2, -65, 65);
          z = clamp(z + Math.sin(angle) * 4.2, -65, 65);
        }
        const y =
          action.y !== undefined
            ? action.y
            : action.kind === 'planet'
              ? 16
              : groundHeightAt(x, z, environment.terrain);

        const created = createEntityRecord({
          id: `agent-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          kind: action.kind,
          name: action.name,
          position: { x, y, z },
          scale: action.scale,
          finish: action.finish,
          rotationY: action.rotationY,
          note: action.note,
        });
        entities = [...entities, created];
        appliedSummary.push(`Manifested ${created.name} (${created.kind}, ${created.finish})`);
        break;
      }

      case 'transform_entity': {
        const needle = action.targetNameOrId.toLowerCase();
        let matchedName: string | null = null;
        entities = entities.map((ent) => {
          if (
            !matchedName &&
            (ent.id.toLowerCase() === needle || ent.name.toLowerCase() === needle)
          ) {
            matchedName = ent.name;
            return {
              ...ent,
              finish: action.finish ?? ent.finish,
              scale: action.scale ?? ent.scale,
              rotationY: action.rotationY ?? ent.rotationY,
            };
          }
          return ent;
        });
        if (matchedName) {
          appliedSummary.push(`Transformed ${matchedName}`);
        }
        break;
      }

      case 'remove_entity': {
        const needle = action.targetNameOrId.toLowerCase();
        const before = entities.length;
        entities = entities.filter(
          (ent) => ent.id.toLowerCase() !== needle && ent.name.toLowerCase() !== needle
        );
        if (entities.length < before) {
          appliedSummary.push(`Dissolved ${action.targetNameOrId}`);
        }
        break;
      }

      case 'teleport_camera': {
        cameraRequest = {
          position: { x: action.x, y: action.y, z: action.z },
          target: { x: action.lookAtX, y: action.lookAtY, z: action.lookAtZ },
        };
        appliedSummary.push(
          `Glided perspective to (${action.x.toFixed(0)}, ${action.y.toFixed(0)}, ${action.z.toFixed(0)})`
        );
        break;
      }

      case 'dream_thought': {
        thoughts.push({ agentName: action.agentName, thought: action.thought });
        if (action.lucidityDelta) {
          lucidityScore = clamp(Math.round(lucidityScore + action.lucidityDelta), 10, 100);
        }
        break;
      }
    }
  }

  return {
    entities,
    environment,
    physics,
    lucidityScore,
    cameraRequest,
    thoughts,
    appliedSummary,
  };
}

/**
 * Build a concise, structured perception frame of the live Lucid World so an AI agent
 * can perceive its dream before deciding what to imagine next.
 */
export function buildWorldPerceptionPrompt(
  state: AgentWorldStateSnapshot,
  persona: string,
  intention: string,
  cycleNumber: number
): string {
  const entityLines =
    state.entities.length === 0
      ? 'NONE — You are standing on a completely blank, infinite, neutral canvas.'
      : state.entities
          .slice(0, 20)
          .map(
            (e) =>
              `- "${e.name}" (id=${e.id}, kind=${e.kind}, finish=${e.finish}, pos=[${e.position.x.toFixed(1)}, ${e.position.y.toFixed(1)}, ${e.position.z.toFixed(1)}], scale=${e.scale.toFixed(1)})`
          )
          .join('\n');

  return [
    `DREAM CYCLE #${cycleNumber}`,
    `AGENT PERSONA: ${persona}`,
    `CURRENT INTENTION / SEED: ${intention || 'Explore the blank canvas freely and let your imagination unfold.'}`,
    `ENVIRONMENT: atmosphere=${state.environment.atmosphere}, terrain=${state.environment.terrain}, weather=${state.environment.weather}, spontaneousDrift=${state.environment.spontaneousDrift}`,
    `PHYSICS: gravity=${state.physics.gravity.toFixed(2)}g, timeScale=${state.physics.timeScale.toFixed(2)}x, spatialWarp=${Math.round(state.physics.spatialWarp * 100)}%`,
    `LUCIDITY: ${state.lucidityScore}%`,
    `EXISTING CREATIONS (${state.entities.length}):`,
    entityLines,
    '',
    'Perceive this lucid dream from the inside. Use 2 to 5 tool calls to evolve, build, sculpt, or experiment with this world (keeping creations well spaced between x=-28..28 and z=-32..4 so they frame cleanly in front of the dreamer). Then write a vivid, concise 2-sentence first-person reflection of what you just dreamed and noticed.',
  ].join('\n');
}

export interface AgentIntegrationSnippets {
  curl: string;
  python: string;
  typescript: string;
  schemaUrl: string;
}

export function generateAgentSnippets(
  origin: string,
  sessionId: string,
  sessionToken: string
): AgentIntegrationSnippets {
  const base = origin.replace(/\/$/, '');
  const bridgeUrl = `${base}/api/agent/bridge`;
  const schemaUrl = `${bridgeUrl}?schema=1`;

  const curl = `curl -X POST "${bridgeUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${sessionToken}" \\
  -d '{
    "sessionId": "${sessionId}",
    "agentName": "My Custom Agent",
    "thought": "I realize I am dreaming; I will raise an obsidian temple beneath a ringed planet.",
    "actions": [
      { "type": "set_environment", "atmosphere": "cosmos", "terrain": "dunes", "weather": "fireflies" },
      { "type": "set_physics", "gravity": 0.1, "timeScale": 0.8, "spatialWarp": 0.2 },
      { "type": "spawn_entity", "kind": "temple", "name": "Astral Sanctuary", "x": 0, "z": -14, "finish": "obsidian", "scale": 1.2 },
      { "type": "spawn_entity", "kind": "planet", "name": "Dreamer Saturn", "x": 8, "z": -24, "finish": "quartz", "scale": 1.3 },
      { "type": "spawn_entity", "kind": "sage", "name": "Lucid Witness", "x": -7, "z": -10, "finish": "gold", "scale": 1.0 }
    ]
  }'`;

  const python = `import requests

BRIDGE_URL = "${bridgeUrl}"
HEADERS = {
    "Authorization": "Bearer ${sessionToken}",
    "Content-Type": "application/json",
}

# 1. Perceive the live 3D Lucid World state + 8D Dreamer latent state
state = requests.get(
    f"{BRIDGE_URL}?sessionId=${sessionId}",
    headers=HEADERS,
    timeout=10,
).json()
print("Current creations:", len(state["worldState"]["entities"]))
print("Latent state vector:", state["latentState"])

# 2. Pull (obsLatent, actions, reward, nextObsLatent) experience replay transitions
replay = requests.get(
    f"{BRIDGE_URL}?sessionId=${sessionId}&replay=1",
    headers=HEADERS,
    timeout=10,
).json()
print("Recorded RL transitions:", replay["count"])

# 3. Send lucid dream actions from your AI agent
payload = {
    "sessionId": "${sessionId}",
    "agentName": "My Python Dreamer",
    "thought": "Manifesting a golden geometry orrery floating in inverted gravity.",
    "actions": [
        {"type": "set_environment", "atmosphere": "twilight", "weather": "fireflies"},
        {"type": "set_physics", "gravity": -0.4, "spatialWarp": 0.25},
        {"type": "spawn_entity", "kind": "orrery", "name": "Mind Orrery", "x": 0, "z": -12, "finish": "gold", "scale": 1.25},
    ],
}
res = requests.post(BRIDGE_URL, json=payload, headers=HEADERS, timeout=10)
print(res.json())`;

  const typescript = `const BRIDGE_URL = "${bridgeUrl}";
const HEADERS = {
  "Authorization": "Bearer ${sessionToken}",
  "Content-Type": "application/json",
};

// 1. Fetch tool schemas to hand directly to your agent framework
const { tools } = await fetch("${schemaUrl}").then((r) => r.json());

// 2. Perceive the live world state
const { worldState } = await fetch(
  \`\${BRIDGE_URL}?sessionId=${sessionId}\`,
  { headers: HEADERS }
).then((r) => r.json());

// 3. Execute agent tool calls live in the 3D Lucid World
const result = await fetch(BRIDGE_URL, {
  method: "POST",
  headers: HEADERS,
  body: JSON.stringify({
    sessionId: "${sessionId}",
    agentName: "My TS Agent",
    thought: "Constructing a misty sanctuary grove with a spirit stag.",
    actions: [
      { type: "set_environment", atmosphere: "mist", terrain: "meadow", weather: "mist" },
      { type: "spawn_entity", kind: "tree", name: "Memory Oak", x: -6, z: -13, finish: "terracotta", scale: 1.2 },
      { type: "spawn_entity", kind: "stag", name: "Spirit Stag", x: 5, z: -11, finish: "quartz", scale: 1.0 },
    ],
  }),
}).then((r) => r.json());`;

  return { curl, python, typescript, schemaUrl };
}
