import { describe, expect, test } from 'bun:test';
import crypto from 'node:crypto';
import {
  GENESIS_HASH,
  appendLedgerEntry,
  canonicalPayload,
  computeEntryHash,
  computeMerkleRoot,
  exportLedgerAsJsonl,
  exportLedgerAsObsidianMarkdown,
  extractDreamSignProfile,
  extractDreamSignsFromText,
  parseImportedMemories,
  redactTextForCloud,
  sanitizeEntitiesForCloud,
  sanitizeReplayBufferForCloud,
  sha256Hex,
  syncDreamSignsToArc,
  verifyLedgerChain,
} from './neuro-ledger';
import { createEntityRecord } from './dream-math';
import { createInitialProgression } from './lucid-arc-engine';

describe('Task 1: Browser-Native NeuroVault Ledger', () => {
  test('sha256Hex matches FIPS 180-4 and UTF-8 Node crypto exactly', () => {
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    const unicodeSample = 'Φ⁺ lucid dream on Glass Stairwell 🌙 — नमस्ते';
    const expected = crypto.createHash('sha256').update(unicodeSample, 'utf8').digest('hex');
    expect(sha256Hex(unicodeSample)).toBe(expected);
  });

  test('canonicalPayload, GENESIS_HASH, Merkle root, and verifyLedgerChain match NeuroVault hash.rs', () => {
    expect(GENESIS_HASH).toBe('0'.repeat(64));

    const step1 = appendLedgerEntry([], {
      id: '01950000-0000-7000-8000-000000000001',
      timestamp_utc: '2027-01-01T10:00:00.000Z',
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Stairwell Dream',
      content: 'Walked up a floating glass stairwell and noticed clocks spinning backwards.',
      tags: ['dream:real_journal'],
      parent_version_id: null,
    });

    // Alphabetical 7-key compact JSON matching Rust serde_json::Map
    expect(canonicalPayload(step1.entry)).toBe(
      '{"content":"Walked up a floating glass stairwell and noticed clocks spinning backwards.","id":"01950000-0000-7000-8000-000000000001","parent_version_id":null,"prev_hash":"0000000000000000000000000000000000000000000000000000000000000000","source":"lucid-world:morning-journal","speaker_role":"human","timestamp_utc":"2027-01-01T10:00:00.000Z"}'
    );
    expect(step1.entry.entry_hash).toBe(computeEntryHash(step1.entry));

    const step2 = appendLedgerEntry(step1.chain, {
      speaker_role: 'assistant',
      source: 'lucid-world:agent',
      title: 'AI Branch',
      content: 'Manifested a cosmic orrery.',
      tags: ['dream:ai_rollout'],
    });
    expect(step2.entry.prev_hash).toBe(step1.entry.entry_hash);

    const report = verifyLedgerChain(step2.chain);
    expect(report.ok).toBe(true);
    expect(report.length).toBe(2);
    expect(report.headHash).toBe(step2.entry.entry_hash);
    expect(report.merkleRoot).toBe(
      computeMerkleRoot([step1.entry.entry_hash, step2.entry.entry_hash])
    );

    // Tamper with entry 0 content -> must flag hash mismatch
    const tampered = step2.chain.map((e, i) =>
      i === 0 ? { ...e, content: 'Tampered content' } : e
    );
    const badReport = verifyLedgerChain(tampered);
    expect(badReport.ok).toBe(false);
    expect(badReport.issues.length).toBeGreaterThan(0);
    expect(badReport.issues[0].index).toBe(0);
  });

  test('redactTextForCloud scrubs PII and sanitizeEntitiesForCloud enforces Privacy Shield', () => {
    const res = redactTextForCloud(
      'Meet alice@example.com at 555-867-5309 with token=abc123SECRET and tell Sanath.',
      ['Sanath']
    );
    expect(res.redacted).toContain('[redacted-email]');
    expect(res.redacted).toContain('[redacted-phone]');
    expect(res.redacted).toContain('[redacted-token]');
    expect(res.redacted).toContain('[redacted-name]');
    expect(res.redacted).not.toContain('alice@example.com');
    expect(res.redacted).not.toContain('Sanath');

    const entities = [
      createEntityRecord({
        id: 'e1',
        kind: 'cottage',
        name: 'Childhood House',
        position: { x: 0, y: 0, z: -10 },
        note: 'Personal seed from alice@example.com',
      }),
      createEntityRecord({
        id: 'e2',
        kind: 'arch',
        name: 'Childhood House [Exit]',
        position: { x: 5, y: 0, z: -10 },
        note: 'Dream exit',
      }),
      createEntityRecord({
        id: 'e3',
        kind: 'cottage',
        name: 'Childhood House II',
        position: { x: 8, y: 0, z: -10 },
        note: 'Cloned structure',
      }),
      createEntityRecord({
        id: 'e4',
        kind: 'temple',
        name: 'Glass Stairwell',
        position: { x: -4, y: 0, z: -10 },
        note: 'Anomaly place: secret basement elevator floods',
      }),
    ];
    const personalSeeds = new Set(['childhood house', 'secret basement elevator floods']);

    const shielded = sanitizeEntitiesForCloud(entities, personalSeeds, true, ['Sanath']);
    expect(shielded[0].name).toBe('Personal Structure');
    expect(shielded[0].note).not.toContain('alice@example.com');
    expect(shielded[1].name).toBe('Personal Structure');
    expect(shielded[2].name).toBe('Personal Structure');
    expect(shielded[3].name).toBe('Personal Structure');
    expect(shielded[3].note).not.toContain('secret basement elevator floods');

    // Even with shield OFF, PII must still be scrubbed!
    const unshielded = sanitizeEntitiesForCloud(entities, personalSeeds, false, ['Sanath']);
    expect(unshielded[0].name).toBe('Childhood House');
    expect(unshielded[0].note).toContain('[redacted-email]');

    const safeReplay = sanitizeReplayBufferForCloud(
      [
        {
          thought: 'Tell Sanath at alice@example.com about Childhood House',
          branchLabel: 'Childhood House Branch',
          actionsSummary: ['Spawned Childhood House for 555-867-5309'],
        },
      ],
      personalSeeds,
      true,
      ['Sanath']
    );
    expect(safeReplay[0].thought).not.toContain('alice@example.com');
    expect(safeReplay[0].thought).not.toContain('Sanath');
    expect(safeReplay[0].thought).not.toContain('Childhood House');
    expect(safeReplay[0].branchLabel).not.toContain('Childhood House');
    expect(safeReplay[0].actionsSummary[0]).not.toContain('555-867-5309');
  });

  test('extractDreamSignProfile ignores assistant rollouts and syncs human seeds to 6D arc', () => {
    let chain = appendLedgerEntry([], {
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Night 1',
      content: 'The mirror in the hallway reflected a purple sky while stairs melted.',
      tags: ['dream:real_journal'],
      metadata: {
        lucid: true,
        lucidity_level: 'full',
        anomalies: ['mirrors reflect a different sky'],
        places: ['Glass Stairwell', 'Childhood Rooftop'],
        figures: ['Childhood Friend'],
        themes: ['escaping stairs'],
        emotion: 'wonder',
      },
    }).chain;

    // Assistant rollout must NEVER pollute personal dream signs
    chain = appendLedgerEntry(chain, {
      speaker_role: 'assistant',
      source: 'lucid-world:agent',
      title: 'AI Dreamer Rollout',
      content: 'Spawned synthetic quantum dragon.',
      tags: ['dream:ai_rollout'],
      metadata: {
        places: ['Synthetic AI Citadel'],
        anomalies: ['synthetic glitch'],
      },
    }).chain;

    const extracted = extractDreamSignsFromText(
      'My phone stopped working on the floating stairs and the clock ran backwards.'
    );
    expect(extracted.anomalies.length).toBeGreaterThan(0);

    const profile = extractDreamSignProfile(chain);
    expect(profile.topSigns.some((s) => s.text === 'Childhood Rooftop')).toBe(true);
    expect(profile.topSigns.some((s) => s.text === 'Synthetic AI Citadel')).toBe(false);

    const initialArc = createInitialProgression(0.25);
    const syncedArc = syncDreamSignsToArc(initialArc, chain);
    const newPersonalPlace = syncedArc.vocab.pools.place.find(
      (p) => p.name === 'Childhood Rooftop' && p.isPersonalSeed
    );
    expect(newPersonalPlace).toBeDefined();
    expect(newPersonalPlace?.weight).toBeGreaterThanOrEqual(3.0);

    const boostedStarter = syncedArc.vocab.pools.place.find(
      (p) => p.name === 'Glass Stairwell' && p.isPersonalSeed
    );
    expect(boostedStarter?.weight).toBeGreaterThanOrEqual(2.0);
  });

  test('export & import round-trips NeuroVault JSONL and Markdown safely even on tampered input', () => {
    let chain = appendLedgerEntry([], {
      speaker_role: 'human',
      source: 'lucid-world:morning-journal',
      title: 'Ocean Mirror',
      content: 'Floated above a mirror sea.',
      tags: ['dream:real_journal'],
    }).chain;
    chain = appendLedgerEntry(chain, {
      speaker_role: 'human',
      source: 'lucid-world:day-residue',
      title: 'Day Note',
      content: 'Walked across the suspension bridge at dusk.',
      tags: ['waking:day_residue'],
    }).chain;

    const jsonl = exportLedgerAsJsonl(chain);
    const importedValid = parseImportedMemories('neurovault.jsonl', jsonl);
    expect(importedValid.verifiedImportedChain?.length).toBe(2);
    expect(importedValid.verifyReport?.ok).toBe(true);

    // Tampered JSONL does not throw and flags invalid chain
    const tamperedJsonl = jsonl.replace('mirror sea', 'altered sea');
    const importedTampered = parseImportedMemories('neurovault.jsonl', tamperedJsonl);
    expect(importedTampered.verifyReport?.ok).toBe(false);
    expect(importedTampered.drafts.length).toBe(2);

    const md = exportLedgerAsObsidianMarkdown(chain);
    expect(md).toContain('speaker_role: human');
    expect(md).toContain('entry_hash:');
    const importedMd = parseImportedMemories('notes.md', md);
    expect(importedMd.drafts.length).toBe(2);
  });
});
