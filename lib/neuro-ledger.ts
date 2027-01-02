import type { DreamEntity } from './dream-types';
import { addPersonalSeed, type ArcProgressionState, type VocabKind } from './lucid-arc-engine';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export type SpeakerRole = 'human' | 'assistant' | 'third_party';
export type LucidityLevel = 'none' | 'semi' | 'full';

export type LedgerTag =
  | 'dream:real_journal'
  | 'dream:semi_lucid'
  | 'dream:rehearsal'
  | 'dream:ai_rollout'
  | 'waking:day_residue'
  | 'lifeos:verification'
  | string;

export interface NeuroLedgerMetadata {
  lucid?: boolean;
  lucidity_level?: LucidityLevel;
  journaled?: boolean;
  recall_score?: number;
  anomalies?: string[];
  places?: string[];
  figures?: string[];
  themes?: string[];
  emotion?: string | null;
  acts?: string[];
}

export interface NeuroLedgerEntry {
  id: string;
  timestamp_utc: string;
  speaker_role: SpeakerRole;
  source: string;
  title: string;
  content: string;
  tags: LedgerTag[];
  parent_version_id: string | null;
  prev_hash: string;
  entry_hash: string;
  metadata?: NeuroLedgerMetadata;
}

export interface NewLedgerEntryInput {
  id?: string;
  timestamp_utc?: string;
  speaker_role: SpeakerRole;
  source: string;
  title?: string;
  content: string;
  tags?: LedgerTag[];
  parent_version_id?: string | null;
  metadata?: NeuroLedgerMetadata;
}

export interface ChainIssue {
  index: number;
  id: string;
  reason: string;
}

export interface ChainVerifyReport {
  ok: boolean;
  length: number;
  headHash: string;
  merkleRoot: string;
  issues: ChainIssue[];
}

export interface PrivacySettings {
  localOnlyPrivacyShield: boolean;
  flaggedNames: string[];
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  localOnlyPrivacyShield: true,
  flaggedNames: [],
};

export interface DreamSignItem {
  kind: VocabKind;
  text: string;
  count: number;
  score: number;
  lastSeenUtc: string;
  emotion: string | null;
}

export interface DreamSignProfile {
  topSigns: DreamSignItem[];
  humanDreamCount: number;
  dayResidueCount: number;
}

// ============================================================================
// Pure TypeScript FIPS 180-4 SHA-256 (UTF-8 exact, sync in browser & Bun/Node)
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;

  const view = new DataView(buf.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return bytesToHex(sha256Bytes(bytes));
}

// ============================================================================
// NeuroVault Canonical Serialization, Chaining & Merkle Root (hash.rs parity)
// ============================================================================

export type HashableLedgerFields = Pick<
  NeuroLedgerEntry,
  'content' | 'id' | 'parent_version_id' | 'prev_hash' | 'source' | 'speaker_role' | 'timestamp_utc'
>;

/**
 * Exact byte-for-byte match for `neurovault-core/src/hash.rs::canonical_payload`.
 * Keys strictly sorted alphabetically: content, id, parent_version_id, prev_hash,
 * source, speaker_role, timestamp_utc.
 */
export function canonicalPayload(entry: HashableLedgerFields): string {
  return JSON.stringify({
    content: entry.content,
    id: entry.id,
    parent_version_id: entry.parent_version_id ?? null,
    prev_hash: entry.prev_hash,
    source: entry.source,
    speaker_role: entry.speaker_role,
    timestamp_utc: entry.timestamp_utc,
  });
}

export function computeEntryHash(entry: HashableLedgerFields): string {
  return sha256Hex(canonicalPayload(entry));
}

/**
 * Exact match for `neurovault-core/src/hash.rs::merkle_root`.
 */
export function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return GENESIS_HASH;
  let layer: Uint8Array[] = hashes.map((h) => {
    const decoded = hexToBytes(h);
    return decoded ?? sha256Bytes(new TextEncoder().encode(h));
  });
  while (layer.length > 1) {
    if (layer.length % 2 === 1) {
      layer.push(layer[layer.length - 1]);
    }
    const next: Uint8Array[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const pair = new Uint8Array(layer[i].length + layer[i + 1].length);
      pair.set(layer[i], 0);
      pair.set(layer[i + 1], layer[i].length);
      next.push(sha256Bytes(pair));
    }
    layer = next;
  }
  return bytesToHex(layer[0]);
}

function generateSortableUuidV7(nowMs = Date.now()): string {
  const tsHex = Math.max(0, Math.floor(nowMs)).toString(16).padStart(12, '0');
  const randHex = (len: number) => {
    let s = '';
    for (let i = 0; i < len; i++) {
      s += Math.floor(Math.random() * 16).toString(16);
    }
    return s;
  };
  const ver = `7${randHex(3)}`;
  const variantNibble = (8 + Math.floor(Math.random() * 4)).toString(16);
  const seq = `${variantNibble}${randHex(3)}`;
  return `${tsHex.slice(0, 8)}-${tsHex.slice(8, 12)}-${ver}-${seq}-${randHex(12)}`;
}

function deriveFirstLineTitle(content: string): string {
  const line = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  return (line ?? 'Untitled').slice(0, 80);
}

export function appendLedgerEntry(
  chain: NeuroLedgerEntry[],
  input: NewLedgerEntryInput
): { chain: NeuroLedgerEntry[]; entry: NeuroLedgerEntry } {
  const prevHash = chain.length > 0 ? chain[chain.length - 1].entry_hash : GENESIS_HASH;
  const now = new Date();
  const content = input.content.trim() || '(Empty note)';
  const base: HashableLedgerFields = {
    id: input.id?.trim() || generateSortableUuidV7(now.getTime()),
    timestamp_utc: input.timestamp_utc?.trim() || now.toISOString(),
    speaker_role: input.speaker_role,
    source: input.source.trim() || 'lucid-world',
    content,
    parent_version_id: input.parent_version_id ?? null,
    prev_hash: prevHash,
  };
  const entry: NeuroLedgerEntry = {
    ...base,
    title: input.title?.trim() || deriveFirstLineTitle(content),
    tags: Array.isArray(input.tags) && input.tags.length > 0 ? [...new Set(input.tags)] : ['inbox'],
    entry_hash: computeEntryHash(base),
    metadata: input.metadata ? { ...input.metadata } : undefined,
  };
  return {
    chain: [...chain, entry],
    entry,
  };
}

export function verifyLedgerChain(chain: NeuroLedgerEntry[]): ChainVerifyReport {
  const issues: ChainIssue[] = [];
  let expectedPrev = GENESIS_HASH;
  const hashes: string[] = [];

  for (let i = 0; i < chain.length; i++) {
    const e = chain[i];
    if (e.prev_hash !== expectedPrev) {
      issues.push({
        index: i,
        id: e.id,
        reason: `prev_hash mismatch (expected ${expectedPrev.slice(0, 10)}…, got ${String(e.prev_hash).slice(0, 10)}…)`,
      });
    }
    const recomputed = computeEntryHash(e);
    if (e.entry_hash !== recomputed) {
      issues.push({
        index: i,
        id: e.id,
        reason: `entry_hash mismatch (content or header modified)`,
      });
    }
    expectedPrev = e.entry_hash;
    hashes.push(e.entry_hash);
  }

  return {
    ok: issues.length === 0,
    length: chain.length,
    headHash: chain.length > 0 ? chain[chain.length - 1].entry_hash : GENESIS_HASH,
    merkleRoot: computeMerkleRoot(hashes),
    issues,
  };
}

// ============================================================================
// Privacy Redaction Gate (NeuroVault privacy.rs parity) & Cloud Shield
// ============================================================================

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function redactTextForCloud(
  text: string,
  flaggedNames: string[] = []
): { redacted: string; findings: string[] } {
  const findings: string[] = [];
  let redacted = text;

  const emailRe = /\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b/gi;
  redacted = redacted.replace(emailRe, (m) => {
    findings.push(`email:${m}`);
    return '[redacted-email]';
  });

  const phoneRe = /(?:\+?\d{1,3}[\s.\-]?)?(?:\(?\d{3}\)?[\s.\-]?)\d{3}[\s.\-]?\d{4}\b/g;
  redacted = redacted.replace(phoneRe, (m) => {
    findings.push(`phone:${m}`);
    return '[redacted-phone]';
  });

  const tokenRe = /\b(token|api[_-]?key|secret|bearer|password)\s*[=:]\s*([A-Za-z0-9_\-.]{6,})/gi;
  redacted = redacted.replace(tokenRe, (_m, key) => {
    findings.push(`token:${key}`);
    return `${key}=[redacted-token]`;
  });

  for (const name of flaggedNames) {
    const trimmed = name.trim();
    if (trimmed.length < 2) continue;
    const re = new RegExp(`\\b${escapeRegex(trimmed)}\\b`, 'gi');
    if (re.test(redacted)) {
      findings.push(`name:${trimmed}`);
      redacted = redacted.replace(re, '[redacted-name]');
    }
  }

  return { redacted, findings };
}

function neutralLabelForCategory(category: DreamEntity['category']): string {
  switch (category) {
    case 'character':
      return 'Personal Dream Figure';
    case 'nature':
      return 'Personal Landmark';
    case 'artifact':
      return 'Personal Artifact';
    default:
      return 'Personal Structure';
  }
}

function normalizeEntityNameForSeedMatch(name: string): string {
  return name
    .trim()
    .replace(/\s+\[exit\]$/i, '')
    .replace(/\s+ii$/i, '')
    .trim()
    .toLowerCase();
}

function textContainsPersonalSeed(text: string, personalSeedNames: Set<string>): boolean {
  if (!text || personalSeedNames.size === 0) return false;
  const lower = text.toLowerCase();
  for (const seed of personalSeedNames) {
    const trimmed = seed.trim().toLowerCase();
    if (trimmed.length >= 3 && lower.includes(trimmed)) {
      return true;
    }
  }
  return false;
}

export function sanitizeEntitiesForCloud(
  entities: DreamEntity[],
  personalSeedNames: Set<string>,
  privacyShieldOn: boolean,
  flaggedNames: string[] = []
): DreamEntity[] {
  return entities.map((ent) => {
    const normalizedName = normalizeEntityNameForSeedMatch(ent.name);
    const isPersonal =
      personalSeedNames.has(ent.name.toLowerCase()) ||
      personalSeedNames.has(normalizedName) ||
      /personal seed|neurovault|day residue/i.test(ent.note) ||
      textContainsPersonalSeed(ent.name, personalSeedNames) ||
      textContainsPersonalSeed(ent.note, personalSeedNames);

    if (privacyShieldOn && isPersonal) {
      return {
        ...ent,
        name: neutralLabelForCategory(ent.category),
        note: 'Anonymized by Local-Only Privacy Shield.',
      };
    }

    return {
      ...ent,
      name: redactTextForCloud(ent.name, flaggedNames).redacted,
      note: redactTextForCloud(ent.note, flaggedNames).redacted,
    };
  });
}

export function sanitizeReplayBufferForCloud<
  T extends {
    thought: string;
    branchLabel: string;
    actionsSummary: string[];
    actions?: Array<Record<string, unknown>>;
  },
>(
  replayBuffer: T[],
  personalSeedNames: Set<string>,
  privacyShieldOn: boolean,
  flaggedNames: string[] = []
): T[] {
  const effectiveFlagged = privacyShieldOn
    ? [...new Set([...flaggedNames, ...personalSeedNames])]
    : flaggedNames;

  const scrub = (raw: string): string => redactTextForCloud(raw, effectiveFlagged).redacted;

  return replayBuffer.map((item) => ({
    ...item,
    thought: scrub(item.thought),
    branchLabel: scrub(item.branchLabel),
    actionsSummary: item.actionsSummary.map(scrub),
    ...(Array.isArray(item.actions)
      ? {
          actions: item.actions.map((act) => {
            const copy = { ...act };
            if (typeof copy.name === 'string') copy.name = scrub(copy.name);
            if (typeof copy.note === 'string') copy.note = scrub(copy.note);
            return copy;
          }),
        }
      : {}),
  }));
}

// ============================================================================
// Day-Residue & Dream-Sign Pattern Extractor (human entries ONLY)
// ============================================================================

const ANOMALY_HEURISTICS: Array<[RegExp, string]> = [
  [/\b(clock|watch|time|hour|minute|digits?)\b/i, 'clocks behave impossibly'],
  [/\b(text|book|sign|read|words?|letters?|screen|phone)\b/i, 'text or phone screens rewrite when reread'],
  [/\b(mirror|reflection|glass)\b/i, 'mirrors reflect a different sky or face'],
  [/\b(gravity|float|fly|flying|falling|tilt|hover|levitat)\b/i, 'gravity tilts or lifts you upward'],
  [/\b(door|stairs|stairwell|corridor|hallway|elevator|room)\b/i, 'doorways or stairs loop into unexpected rooms'],
  [/\b(water|ocean|sea|flood|swim|breathing underwater)\b/i, 'breathing or moving impossibly through water'],
  [/\b(teeth|hands?|fingers?)\b/i, 'hands or body proportions shift when checked'],
  [/\b(light switch|lights? won't|darkness)\b/i, 'light switches fail to change room lighting'],
];

const PLACE_HEURISTICS: Array<[RegExp, string]> = [
  [/\b(stairwell|stairs|staircase)\b/i, 'Floating Stairwell'],
  [/\b(school|classroom|campus|college)\b/i, 'Familiar School'],
  [/\b(house|home|bedroom|apartment|kitchen)\b/i, 'Childhood Home'],
  [/\b(bridge|harbor|pier|coast|beach|ocean|sea)\b/i, 'Mirror Harbor'],
  [/\b(train|station|airport|bus|car|highway)\b/i, 'Transit Station'],
  [/\b(library|bookshop|archive|hall)\b/i, 'Clockless Library'],
  [/\b(forest|woods|mountain|valley|garden)\b/i, 'Misty Grove'],
  [/\b(city|tower|rooftop|skyline|street)\b/i, 'Twilight Skyline'],
];

const FIGURE_HEURISTICS: Array<[RegExp, string]> = [
  [/\b(friend|classmate|colleague)\b/i, 'Familiar Friend'],
  [/\b(family|mother|father|sister|brother|parent)\b/i, 'Family Witness'],
  [/\b(stranger|shadow|hooded|guide|voice)\b/i, 'Dream Stranger'],
  [/\b(animal|dog|cat|bird|stag|deer|wolf)\b/i, 'Spirit Creature'],
];

export function extractDreamSignsFromText(text: string): {
  anomalies: string[];
  places: string[];
  figures: string[];
  themes: string[];
} {
  const anomalies: string[] = [];
  const places: string[] = [];
  const figures: string[] = [];
  const themes: string[] = [];

  for (const [re, label] of ANOMALY_HEURISTICS) {
    if (re.test(text)) anomalies.push(label);
  }
  for (const [re, label] of PLACE_HEURISTICS) {
    if (re.test(text)) places.push(label);
  }
  for (const [re, label] of FIGURE_HEURISTICS) {
    if (re.test(text)) figures.push(label);
  }
  if (/\b(chase|running|escape|late|lost|searching)\b/i.test(text)) {
    themes.push('searching or escaping across shifting paths');
  }
  if (/\b(fly|flying|soar|sky|stars|cosmos)\b/i.test(text)) {
    themes.push('crossing an open horizon');
  }

  return {
    anomalies: [...new Set(anomalies)],
    places: [...new Set(places)],
    figures: [...new Set(figures)],
    themes: [...new Set(themes)],
  };
}

export function extractDreamSignProfile(
  chain: NeuroLedgerEntry[],
  nowMs = Date.now()
): DreamSignProfile {
  const bucket = new Map<string, DreamSignItem>();
  let humanDreamCount = 0;
  let dayResidueCount = 0;

  const recordSign = (
    kind: VocabKind,
    rawText: string,
    tsUtc: string,
    weight: number,
    emotion: string | null
  ) => {
    const text = rawText.trim();
    if (!text) return;
    const key = `${kind}::${text.toLowerCase()}`;
    const tsMs = Date.parse(tsUtc);
    const daysAgo = Number.isFinite(tsMs) ? Math.max(0, (nowMs - tsMs) / 86_400_000) : 0;
    const decay = Math.exp(-daysAgo / 14);
    const addScore = weight * decay;

    const existing = bucket.get(key);
    if (existing) {
      existing.count += 1;
      existing.score = Math.round((existing.score + addScore) * 1000) / 1000;
      if (tsUtc > existing.lastSeenUtc) {
        existing.lastSeenUtc = tsUtc;
        if (emotion) existing.emotion = emotion;
      }
    } else {
      bucket.set(key, {
        kind,
        text,
        count: 1,
        score: Math.round(addScore * 1000) / 1000,
        lastSeenUtc: tsUtc,
        emotion,
      });
    }
  };

  for (const entry of chain) {
    // Strictly human memories & real dreams only — never AI agent simulations
    if (entry.speaker_role !== 'human') continue;
    if (entry.tags.includes('dream:ai_rollout')) continue;
    if (entry.metadata?.journaled === false) continue;

    const isDream = entry.tags.includes('dream:real_journal');
    const isDayResidue = entry.tags.includes('waking:day_residue');
    if (!isDream && !isDayResidue) continue;

    if (isDream) humanDreamCount += 1;
    if (isDayResidue) dayResidueCount += 1;

    const emotion = entry.metadata?.emotion ?? null;
    const baseWeight = isDream ? 1.4 : 0.9;

    const meta = entry.metadata;
    if (meta) {
      (meta.anomalies ?? []).forEach((s) => recordSign('anomaly', s, entry.timestamp_utc, baseWeight * 1.25, emotion));
      (meta.places ?? []).forEach((s) => recordSign('place', s, entry.timestamp_utc, baseWeight, emotion));
      (meta.figures ?? []).forEach((s) => recordSign('figure', s, entry.timestamp_utc, baseWeight, emotion));
      (meta.themes ?? []).forEach((s) => recordSign('theme', s, entry.timestamp_utc, baseWeight * 0.9, emotion));
    }

    // Also mine free-text heuristics at lighter weight so raw notes still seed rehearsal
    const mined = extractDreamSignsFromText(`${entry.title}\n${entry.content}`);
    mined.anomalies.forEach((s) => recordSign('anomaly', s, entry.timestamp_utc, baseWeight * 0.65, emotion));
    mined.places.forEach((s) => recordSign('place', s, entry.timestamp_utc, baseWeight * 0.55, emotion));
    mined.figures.forEach((s) => recordSign('figure', s, entry.timestamp_utc, baseWeight * 0.5, emotion));
    mined.themes.forEach((s) => recordSign('theme', s, entry.timestamp_utc, baseWeight * 0.45, emotion));
  }

  const topSigns = [...bucket.values()].sort(
    (a, b) => b.score - a.score || b.count - a.count || a.text.localeCompare(b.text)
  );

  return {
    topSigns,
    humanDreamCount,
    dayResidueCount,
  };
}

export function syncDreamSignsToArc(
  arcState: ArcProgressionState,
  chain: NeuroLedgerEntry[],
  limit = 10
): ArcProgressionState {
  const profile = extractDreamSignProfile(chain);
  let working = arcState;
  for (const sign of profile.topSigns.slice(0, limit)) {
    working = addPersonalSeed(working, sign.kind, sign.text, sign.emotion);
  }
  return working;
}

// ============================================================================
// NeuroVault Interop: JSONL & Obsidian Markdown Export / Import
// ============================================================================

export function exportLedgerAsJsonl(chain: NeuroLedgerEntry[]): string {
  return chain.map((e) => JSON.stringify(e)).join('\n');
}

/**
 * Matches `neurovault-core/src/store.rs::render_markdown` YAML frontmatter keys.
 */
export function exportLedgerAsObsidianMarkdown(chain: NeuroLedgerEntry[]): string {
  return chain
    .map(
      (entry) =>
        `---\nid: ${entry.id}\ntimestamp_utc: ${entry.timestamp_utc}\nspeaker_role: ${entry.speaker_role}\nsource: ${entry.source}\nparent_version_id: ${entry.parent_version_id ?? ''}\nprev_hash: ${entry.prev_hash}\nentry_hash: ${entry.entry_hash}\ntags: [${entry.tags.join(', ')}]\n---\n\n# ${entry.title}\n\n${entry.content}\n`
    )
    .join('\n');
}

function parseSingleMarkdownDoc(block: string, filename: string): NewLedgerEntryInput | null {
  const trimmed = block.trim();
  if (!trimmed) return null;

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(trimmed);
  if (!fmMatch) {
    return {
      speaker_role: 'human',
      source: `import:${filename}`,
      title: deriveFirstLineTitle(trimmed),
      content: trimmed,
      tags: ['waking:day_residue'],
    };
  }

  const fmLines = fmMatch[1].split(/\r?\n/);
  const meta: Record<string, string> = {};
  for (const line of fmLines) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }

  let body = fmMatch[2].trim();
  let title = filename.replace(/\.[^.]+$/, '');
  const h1Match = /^#\s+(.+?)\r?\n+([\s\S]*)$/.exec(body);
  if (h1Match) {
    title = h1Match[1].trim();
    body = h1Match[2].trim();
  }

  const rawRole = meta.speaker_role;
  const speakerRole: SpeakerRole =
    rawRole === 'assistant' || rawRole === 'third_party' ? rawRole : 'human';

  const tagsRaw = (meta.tags ?? '').replace(/^\[|\]$/g, '');
  const tags = tagsRaw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  return {
    id: meta.id || undefined,
    timestamp_utc: meta.timestamp_utc || undefined,
    speaker_role: speakerRole,
    source: meta.source || `import:${filename}`,
    title,
    content: body || title,
    tags: tags.length > 0 ? tags : ['waking:day_residue'],
    parent_version_id: meta.parent_version_id || null,
  };
}

export function parseImportedMemories(
  filename: string,
  rawText: string
): {
  drafts: NewLedgerEntryInput[];
  verifiedImportedChain: NeuroLedgerEntry[] | null;
  verifyReport: ChainVerifyReport | null;
} {
  const lower = filename.toLowerCase();
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { drafts: [], verifiedImportedChain: null, verifyReport: null };
  }

  // Try JSONL / JSON first
  if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson') || lower.endsWith('.json')) {
    const lines = lower.endsWith('.json')
      ? (() => {
          try {
            const parsed = JSON.parse(trimmed);
            return Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            return [];
          }
        })()
      : trimmed
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => {
            try {
              return JSON.parse(l);
            } catch {
              return null;
            }
          })
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));

    const maybeChain: NeuroLedgerEntry[] = [];
    const drafts: NewLedgerEntryInput[] = [];
    let allHaveHashes = lines.length > 0;

    for (const obj of lines) {
      const content = typeof obj.content === 'string'
        ? obj.content
        : typeof obj.text === 'string'
          ? obj.text
          : '';
      if (!content.trim()) continue;
      const role: SpeakerRole =
        obj.speaker_role === 'assistant' || obj.speaker_role === 'third_party'
          ? obj.speaker_role
          : 'human';
      const tags = Array.isArray(obj.tags)
        ? obj.tags.filter((t: unknown): t is string => typeof t === 'string')
        : obj.lucid !== undefined
          ? ['dream:real_journal']
          : ['waking:day_residue'];

      drafts.push({
        id: typeof obj.id === 'string' ? obj.id : undefined,
        timestamp_utc:
          typeof obj.timestamp_utc === 'string'
            ? obj.timestamp_utc
            : typeof obj.ts === 'string'
              ? obj.ts
              : undefined,
        speaker_role: role,
        source: typeof obj.source === 'string' ? obj.source : `import:${filename}`,
        title: typeof obj.title === 'string' ? obj.title : undefined,
        content,
        tags,
        parent_version_id: typeof obj.parent_version_id === 'string' ? obj.parent_version_id : null,
        metadata:
          obj.metadata && typeof obj.metadata === 'object'
            ? (obj.metadata as NeuroLedgerMetadata)
            : obj.lucid !== undefined
              ? {
                  lucid: Boolean(obj.lucid),
                  anomalies: Array.isArray(obj.anomalies) ? (obj.anomalies as string[]) : undefined,
                  places: Array.isArray(obj.places) ? (obj.places as string[]) : undefined,
                  figures: Array.isArray(obj.figures) ? (obj.figures as string[]) : undefined,
                  themes: Array.isArray(obj.themes) ? (obj.themes as string[]) : undefined,
                  emotion: typeof obj.emotion === 'string' ? obj.emotion : null,
                }
              : undefined,
      });

      if (
        typeof obj.id === 'string' &&
        typeof obj.timestamp_utc === 'string' &&
        typeof obj.prev_hash === 'string' &&
        typeof obj.entry_hash === 'string' &&
        typeof obj.source === 'string'
      ) {
        maybeChain.push({
          id: obj.id,
          timestamp_utc: obj.timestamp_utc,
          speaker_role: role,
          source: obj.source,
          title: typeof obj.title === 'string' ? obj.title : deriveFirstLineTitle(content),
          content,
          tags,
          parent_version_id: typeof obj.parent_version_id === 'string' ? obj.parent_version_id : null,
          prev_hash: obj.prev_hash,
          entry_hash: obj.entry_hash,
          metadata:
            obj.metadata && typeof obj.metadata === 'object'
              ? (obj.metadata as NeuroLedgerMetadata)
              : undefined,
        });
      } else {
        allHaveHashes = false;
      }
    }

    if (allHaveHashes && maybeChain.length === drafts.length && maybeChain.length > 0) {
      const report = verifyLedgerChain(maybeChain);
      return {
        drafts,
        verifiedImportedChain: report.ok ? maybeChain : null,
        verifyReport: report,
      };
    }

    return { drafts, verifiedImportedChain: null, verifyReport: null };
  }

  // Obsidian / NeuroVault Markdown (supports multi-entry combined export separated by `---`)
  const docs = trimmed.split(/(?=^---\r?\nid:\s)/m).filter((s) => s.trim().length > 0);
  const drafts = docs
    .map((block) => parseSingleMarkdownDoc(block, filename))
    .filter((d): d is NewLedgerEntryInput => d !== null);

  return { drafts, verifiedImportedChain: null, verifyReport: null };
}
