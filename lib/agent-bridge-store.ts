import crypto from 'node:crypto';
import type {
  AgentAction,
  AgentThoughtEntry,
  AgentWorldStateSnapshot,
} from './agent-protocol';
import type { EpisodeTransition } from './dreamer-world-model';
import { INITIAL_ENVIRONMENT, INITIAL_PHYSICS } from './dream-math';

interface BridgeSessionRecord {
  sessionId: string;
  tokenHash: Buffer;
  worldState: AgentWorldStateSnapshot;
  pendingActions: AgentAction[];
  pendingThoughts: AgentThoughtEntry[];
  recentThoughts: AgentThoughtEntry[];
  replayBuffer: EpisodeTransition[];
  createdAt: number;
  updatedAt: number;
}

const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_SESSIONS = 64;
const MAX_PENDING_ACTIONS = 48;
const MAX_REPLAY_TRANSITIONS = 120;

const globalStore = globalThis as unknown as {
  __lucidAgentBridgeSessions?: Map<string, BridgeSessionRecord>;
};

function getSessionMap(): Map<string, BridgeSessionRecord> {
  if (!globalStore.__lucidAgentBridgeSessions) {
    globalStore.__lucidAgentBridgeSessions = new Map();
  }
  return globalStore.__lucidAgentBridgeSessions;
}

function hashToken(token: string): Buffer {
  return crypto.createHash('sha256').update(token).digest();
}

function pruneExpiredSessions(map: Map<string, BridgeSessionRecord>): void {
  const now = Date.now();
  for (const [id, rec] of map.entries()) {
    if (now - rec.updatedAt > SESSION_TTL_MS) {
      map.delete(id);
    }
  }
  // Evict oldest if over capacity
  if (map.size > MAX_SESSIONS) {
    const entries = [...map.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    while (map.size > MAX_SESSIONS && entries.length > 0) {
      const oldest = entries.shift();
      if (oldest) map.delete(oldest[0]);
    }
  }
}

export function createBridgeSession(
  initialState?: Partial<AgentWorldStateSnapshot>
): { sessionId: string; sessionToken: string; expiresInSeconds: number } {
  const map = getSessionMap();
  pruneExpiredSessions(map);

  const sessionId = `lucid-${crypto.randomBytes(6).toString('hex')}`;
  const sessionToken = `lw_${crypto.randomBytes(24).toString('hex')}`;
  const now = Date.now();

  const record: BridgeSessionRecord = {
    sessionId,
    tokenHash: hashToken(sessionToken),
    worldState: {
      entities: Array.isArray(initialState?.entities) ? initialState.entities : [],
      environment: initialState?.environment ?? { ...INITIAL_ENVIRONMENT },
      physics: initialState?.physics ?? { ...INITIAL_PHYSICS },
      lucidityScore:
        typeof initialState?.lucidityScore === 'number' ? initialState.lucidityScore : 88,
    },
    pendingActions: [],
    pendingThoughts: [],
    recentThoughts: [],
    replayBuffer: [],
    createdAt: now,
    updatedAt: now,
  };

  map.set(sessionId, record);
  return {
    sessionId,
    sessionToken,
    expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export function authenticateBridgeSession(
  sessionId: string,
  bearerToken: string | null
): BridgeSessionRecord | null {
  if (!sessionId || !bearerToken) return null;
  const map = getSessionMap();
  pruneExpiredSessions(map);

  const record = map.get(sessionId);
  if (!record) return null;

  const providedHash = hashToken(bearerToken);
  if (
    providedHash.length !== record.tokenHash.length ||
    !crypto.timingSafeEqual(providedHash, record.tokenHash)
  ) {
    return null;
  }

  record.updatedAt = Date.now();
  return record;
}

export function syncViewportWorldState(
  record: BridgeSessionRecord,
  state: AgentWorldStateSnapshot
): void {
  record.worldState = {
    entities: Array.isArray(state.entities) ? state.entities.slice(0, 48) : [],
    environment: state.environment,
    physics: state.physics,
    lucidityScore: state.lucidityScore,
  };
  record.updatedAt = Date.now();
}

export function enqueueExternalAgentCommands(
  record: BridgeSessionRecord,
  actions: AgentAction[],
  thoughtEntry?: AgentThoughtEntry
): number {
  const spaceLeft = Math.max(0, MAX_PENDING_ACTIONS - record.pendingActions.length);
  const accepted = actions.slice(0, spaceLeft);
  record.pendingActions.push(...accepted);

  if (thoughtEntry) {
    record.pendingThoughts.push(thoughtEntry);
    record.recentThoughts = [thoughtEntry, ...record.recentThoughts].slice(0, 24);
  }
  record.updatedAt = Date.now();
  return accepted.length;
}

export function drainPendingAgentCommands(record: BridgeSessionRecord): {
  actions: AgentAction[];
  thoughts: AgentThoughtEntry[];
} {
  const actions = record.pendingActions.splice(0, record.pendingActions.length);
  const thoughts = record.pendingThoughts.splice(0, record.pendingThoughts.length);
  record.updatedAt = Date.now();
  return { actions, thoughts };
}

export function syncReplayBuffer(
  record: BridgeSessionRecord,
  transitions: EpisodeTransition[]
): void {
  record.replayBuffer = transitions.slice(0, MAX_REPLAY_TRANSITIONS);
  record.updatedAt = Date.now();
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([A-Za-z0-9_\-.]+)$/.exec(authHeader.trim());
  return match ? match[1] : null;
}
