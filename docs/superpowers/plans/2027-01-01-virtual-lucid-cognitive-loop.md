# Virtual Lucid Cognitive Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the browser-native NeuroVault hash-chained ledger, LifeOS TELOS intent & 4D↔5D classical-channel carry tracker, live 3D perceptual anomalies (with Blind No-HUD mode, instability grounding, and character gaze/dialogue), overnight Wake Lock + WBTB/SSILD + TLR auto-tuning, and 15-second Morning Quick-Capture inside `lucid-world`.

**Architecture:** Five pure, deterministic TypeScript domain modules (`lib/neuro-ledger.ts`, `lib/lifeos-intent.ts`, `lib/perceptual-anomalies.ts`, `lib/wake-lock.ts`, plus backward-compatible extensions to `lib/lucid-arc-engine.ts` and `lib/lucid-wave-engine.ts`) power IndexedDB-backed browser persistence (`lib/neuro-storage.ts`), Three.js viewport upgrades (`components/LucidViewport.tsx`), Web Audio keep-alive/low-pass filtering (`lib/web-audio-waves.ts`), and two focused UI surfaces (`components/MorningCaptureModal.tsx`, `components/CognitiveVaultDrawer.tsx`). Every pure module is verified via TDD using `bun test` (with `bun:test`), followed by `npx tsc --noEmit` and `npm run build`.

**Tech Stack:** Next.js 15, React 19, TypeScript 5.9, Three.js 0.188, Tailwind CSS v4, Lucide React, IndexedDB + `localStorage` fallback, Web Audio API, Screen Wake Lock API, Bun test runner (`bun:test`).

**Spec:** `docs/superpowers/specs/2027-01-01-virtual-lucid-cognitive-loop-design.md`

## Global Constraints

- Browser-native & virtual: zero required backend database or local desktop daemons; IndexedDB primary persistence with `localStorage` fallback.
- Exact NeuroVault SHA-256 parity: `GENESIS_HASH = '0'.repeat(64)`, compact alphabetical 7-key JSON payload `(content, id, parent_version_id, prev_hash, source, speaker_role, timestamp_utc)`, binary SHA-256 Merkle root, exact YAML frontmatter (`id, timestamp_utc, speaker_role, source, parent_version_id, prev_hash, entry_hash, tags`).
- Strict privacy & epistemic separation: `redactTextForCloud` ALWAYS runs before any cloud call; Local-Only Privacy Shield defaults ON (anonymizing personal-seed entities across `/api/agent/imagine`, `/api/agent/dream-cycle`, `/api/agent/bridge`); `assistant` entries never enter dream-sign extraction.
- Blank-canvas invariant: initial load starts at `0` entities, `INITIAL_ENVIRONMENT`, `INITIAL_PHYSICS`.
- Audio & visual safety: `clampVolume` ceiling strictly `0.35`; `gentleGlowPulse` off by default; camera roll tilt and micro-sway strictly `0` when `prefers-reduced-motion: reduce`.
- Zero regressions: existing `lib/lucid-arc-engine.ts` 7 Mastery Acts and boolean `ingestMorningJournal` behavior remain backward-compatible; `npx tsc --noEmit` and `npm run build` must exit `0`.

## Review Focus

1. **Unicode & non-ASCII text in pure-TS SHA-256:** Dream notes containing emoji or non-ASCII characters (e.g. `Φ⁺`, Hindi/Unicode) must hash UTF-8 bytes identically to Rust `sha2` (pinned in Task 1).
2. **Corrupted / tampered imported JSONL or broken IndexedDB:** Importing tampered NeuroVault JSONL must report exact `issues` without crashing, and storage must fall back silently to `localStorage` when IndexedDB throws or is unavailable (pinned in Task 1).
3. **Empty / sparse LifeOS `TELOS.md` and zero-journal state:** `parseTelosMarkdown("")` and `computeLucidityHillClimb([], ...)` must return valid zeroed metrics with `carryDelta: null` and never divide by zero or produce `NaN` (pinned in Task 2).
4. **Hysteresis & reduced-motion safety in 3D perceptual anomalies:** Rapidly jittering camera angles near the look-away threshold must not flicker-mutate the plaque every frame, and `prefersReducedMotion: true` must strictly zero out camera roll and micro-sway (pinned in Task 4).
5. **Overnight wall-clock jump & TLR volume cap:** If a device sleeps past all scheduled cues or user logs repeated `'missed'` feedback, `evaluateCueSchedule` must settle cleanly as `completed: true` and `tuneTlrFromOutcome` must never exceed `0.35` or drop below `0.02` (pinned in Task 5).

---

### Task 1: Browser-Native NeuroVault Ledger, Privacy Scrubber & Storage

**Files:**
- Create: `lib/neuro-ledger.ts`
- Create: `lib/neuro-storage.ts`
- Test: `lib/neuro-ledger.test.ts`

**Interfaces:**
- Consumes: `ArcProgressionState`, `VocabKind`, `addPersonalSeed` from `lib/lucid-arc-engine.ts`; `DreamEntity` from `lib/dream-types.ts`.
- Produces (from `lib/neuro-ledger.ts`):
  - `GENESIS_HASH: string` (64 `'0'` chars)
  - `SpeakerRole = 'human' | 'assistant' | 'third_party'`
  - `LucidityLevel = 'none' | 'semi' | 'full'`
  - `NeuroLedgerEntry`, `NewLedgerEntryInput`, `ChainVerifyReport`, `DreamSignItem`, `DreamSignProfile`, `PrivacySettings`
  - `sha256Hex(input: string | Uint8Array): string`
  - `canonicalPayload(entry: Pick<NeuroLedgerEntry, 'content' | 'id' | 'parent_version_id' | 'prev_hash' | 'source' | 'speaker_role' | 'timestamp_utc'>): string`
  - `computeEntryHash(entry: ...): string`
  - `computeMerkleRoot(hashes: string[]): string`
  - `appendLedgerEntry(chain: NeuroLedgerEntry[], input: NewLedgerEntryInput): { chain: NeuroLedgerEntry[]; entry: NeuroLedgerEntry }`
  - `verifyLedgerChain(chain: NeuroLedgerEntry[]): ChainVerifyReport`
  - `redactTextForCloud(text: string, flaggedNames?: string[]): { redacted: string; findings: string[] }`
  - `sanitizeEntitiesForCloud(entities: DreamEntity[], personalSeedNames: Set<string>, privacyShieldOn: boolean, flaggedNames?: string[]): DreamEntity[]`
  - `extractDreamSignsFromText(text: string): { anomalies: string[]; places: string[]; figures: string[]; themes: string[] }`
  - `extractDreamSignProfile(chain: NeuroLedgerEntry[], nowMs?: number): DreamSignProfile`
  - `syncDreamSignsToArc(arcState: ArcProgressionState, chain: NeuroLedgerEntry[], limit?: number): ArcProgressionState`
  - `exportLedgerAsJsonl(chain: NeuroLedgerEntry[]): string`
  - `exportLedgerAsObsidianMarkdown(chain: NeuroLedgerEntry[]): string`
  - `parseImportedMemories(filename: string, rawText: string): { drafts: NewLedgerEntryInput[]; verifiedImportedChain: NeuroLedgerEntry[] | null; verifyReport: ChainVerifyReport | null }`
- Produces (from `lib/neuro-storage.ts`):
  - `loadVaultBundle(): Promise<{ ledger: NeuroLedgerEntry[]; lifeOs: unknown | null; privacy: PrivacySettings | null }>`
  - `saveVaultBundle(bundle: { ledger: NeuroLedgerEntry[]; lifeOs: unknown | null; privacy: PrivacySettings }): Promise<void>`

- [ ] **Step 1: Write the failing test in `lib/neuro-ledger.test.ts`**

Cover:
1. NIST FIPS 180-4 SHA-256 vectors (`""` → `e3b0c442...`, `"abc"` → `ba7816bf...`, UTF-8 Unicode `"Φ⁺ dream 🌙"` matches Node `crypto.createHash('sha256')`).
2. Byte-exact NeuroVault `canonicalPayload` (7 alphabetical keys, `parent_version_id: null`), `GENESIS_HASH` (`'0'.repeat(64)`), `appendLedgerEntry`, `computeMerkleRoot`, and `verifyLedgerChain` detecting both tampered `content` and broken `prev_hash`.
3. `redactTextForCloud` scrubbing email, phone, token query param, and custom flagged name; `sanitizeEntitiesForCloud` anonymizing personal-seed entities when `privacyShieldOn=true` and still scrubbing PII when `privacyShieldOn=false`.
4. `extractDreamSignProfile` ranking `human` entries only (strictly ignoring `assistant` `dream:ai_rollout` entries!) and `syncDreamSignsToArc` injecting top signs at weight `3.0`.
5. Round-trip `exportLedgerAsJsonl` / `exportLedgerAsObsidianMarkdown` and `parseImportedMemories` handling both valid NeuroVault JSONL and tampered JSONL cleanly without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test lib/neuro-ledger.test.ts`
Expected: FAIL because `lib/neuro-ledger.ts` does not exist yet.

- [ ] **Step 3: Implement `lib/neuro-ledger.ts` and `lib/neuro-storage.ts`**

Implement pure-TS UTF-8 FIPS 180-4 `sha256Hex`, exact NeuroVault `hash.rs` canonical serialization & Merkle root, PII scrubber matching `privacy.rs`, free-text & structured dream-sign extractor, Markdown/JSONL importer & exporter, and IndexedDB (`lucid-neurovault-v1`) storage wrapper with transparent `localStorage` fallback in `lib/neuro-storage.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test lib/neuro-ledger.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add lib/neuro-ledger.ts lib/neuro-storage.ts lib/neuro-ledger.test.ts
git commit -m "feat(neurovault): add browser-native SHA-256 ledger, privacy scrubber, and day-residue engine"
```

---

### Task 2: Browser-Native LifeOS TELOS Engine, Hill-Climb, 4D↔5D Carry Metrics & Portable Skill

**Files:**
- Create: `lib/lifeos-intent.ts`
- Create: `lib/lifeos-intent.test.ts`
- Create: `skills/lucid-bridge/SKILL.md`

**Interfaces:**
- Consumes: `NeuroLedgerEntry`, `DreamSignProfile`, `extractDreamSignProfile` from `lib/neuro-ledger.ts`; `ArcProgressionState` from `lib/lucid-arc-engine.ts`.
- Produces (from `lib/lifeos-intent.ts`):
  - `LifeOsGoal`, `WakingVerificationItem`, `LifeOsState`, `CarryPredictionStats`, `LucidityHillClimbReport`, `LifeOsPulseExport`
  - `createDefaultLifeOsState(): LifeOsState`
  - `parseTelosMarkdown(md: string): Partial<Pick<LifeOsState, 'principalName' | 'mission' | 'goals'>>`
  - `buildNightlyIntention(lifeOs: LifeOsState, profile: DreamSignProfile): string`
  - `computeCarryPrediction(chain: NeuroLedgerEntry[]): CarryPredictionStats` (compares journaled vs. skipped mornings; returns `carryDelta: number | null` cleanly without `NaN`)
  - `computeLucidityHillClimb(chain: NeuroLedgerEntry[], lifeOs: LifeOsState, arcState: ArcProgressionState, nowMs?: number): LucidityHillClimbReport`
  - `exportLifeOsPulseState(lifeOs: LifeOsState, arcState: ArcProgressionState, chain: NeuroLedgerEntry[], nowMs?: number): LifeOsPulseExport`

- [ ] **Step 1: Write the failing test in `lib/lifeos-intent.test.ts`**

Cover:
1. `parseTelosMarkdown` extracting `MISSION`, `GOALS`, `CHALLENGES`, and `IDEAL STATE` from a sample `danielmiessler/LifeOS` `TELOS.md`, plus graceful empty-string handling (`""` produces empty goals, no throw).
2. `buildNightlyIntention` combining primary active goal's `dreamQuestion` with #1 recurring NeuroVault dream sign (and sensible fallback when either is empty).
3. `computeLucidityHillClimb` on empty ledger (zeroed metrics, `carryDelta: null`, no `NaN`) and on populated 14-day ledger containing `full` (`1.0` weight), `semi` (`0.5` weight), `none`, and `skipped` mornings (`journaled: false`) — verifying exact `fullLucid14d`, `semiLucid14d`, `progressPct`, `recallStreakDays`, and `carryPrediction.carryDelta`.
4. `exportLifeOsPulseState` returning valid versioned Pulse JSON with `lucidityHillClimb`, `carryPrediction`, `activeGoals`, and `verifications`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test lib/lifeos-intent.test.ts`
Expected: FAIL because `lib/lifeos-intent.ts` does not exist yet.

- [ ] **Step 3: Implement `lib/lifeos-intent.ts` and `skills/lucid-bridge/SKILL.md`**

Implement the TELOS parser, MILD intention distiller, 14-day hill-climb & 4D↔5D carry-delta calculator, Pulse JSON exporter, and portable `skills/lucid-bridge/SKILL.md` documenting how a LifeOS agent connects to `/api/agent/bridge` and exchanges `TELOS.md` / `LIFEOS_STATE.json` / NeuroVault JSONL.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test lib/lifeos-intent.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add lib/lifeos-intent.ts lib/lifeos-intent.test.ts skills/lucid-bridge/SKILL.md
git commit -m "feat(lifeos): add TELOS intent engine, lucidity hill-climb, carry metrics, and portable skill"
```

---

### Task 3: 6D Night Arc Upgrades (Personal Seed Guarantee, Deterministic Grounding & Semi-Lucid / Skipped-Morning Math)

**Files:**
- Modify: `lib/dream-types.ts`
- Modify: `lib/lucid-arc-engine.ts`
- Create: `lib/lucid-arc-upgrades.test.ts` (uses `bun:test` so `bun test` executes all new assertions cleanly while keeping existing `lib/lucid-arc-engine.test.ts` untouched)

**Interfaces:**
- Consumes: `LucidityLevel` (or inline `'none' | 'semi' | 'full'`).
- Produces (additions to `lib/dream-types.ts` & `lib/lucid-arc-engine.ts`):
  - `StudioDrawer` adds `'vault_lifeos' | 'morning_capture'`
  - `MorningJournalInput` adds optional `lucidityLevel?: 'none' | 'semi' | 'full'` and `skipped?: boolean`
  - `MorningJournalEntry` adds optional `lucidityLevel?: 'none' | 'semi' | 'full'` and `skipped?: boolean`
  - `groundDreamStability(state: ArcProgressionState): { nextState: ArcProgressionState; message: string }` — deterministic `-0.22` instability reduction (clamped `>= 0`) in `'lucid'` phase without rolling failure or mutating `imaginedSelf`.
  - `generateNightDream`: when `vocab.pools.place` or `vocab.pools.anomaly` has entries with `isPersonalSeed === true`, ensures at least 1–2 personal seeds appear in the generated ring (without changing behavior when no personal seeds exist).

- [ ] **Step 1: Write the failing test in `lib/lucid-arc-upgrades.test.ts`**

Cover:
1. `groundDreamStability` reduces `dream.instability` from `0.78` to `0.56` deterministically without changing `imaginedSelf`, without incrementing `failedActs`, and clamps at `0`.
2. `ingestMorningJournal` with `lucidityLevel: 'semi'` gives `anchor +0.03` (capped `0.95`), `skill +0.005` (capped `1.0`), `lucid: false`, `caughtAnomalies += anomalies.length`; with `skipped: true` logs `skipped: true` without altering `anchor` downward; and existing boolean-only `{ lucid: true }` / `{ lucid: false }` calls keep exact original deltas (`+0.08` / `-0.02`).
3. `generateNightDream` with personal place & anomaly seeds weaves at least one personal seed into the ring across multiple RNG seeds.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test lib/lucid-arc-upgrades.test.ts`
Expected: FAIL because `groundDreamStability` and semi-lucid handling do not exist yet.

- [ ] **Step 3: Update `lib/dream-types.ts` and `lib/lucid-arc-engine.ts`**

Add `'vault_lifeos' | 'morning_capture'` to `StudioDrawer`; implement `groundDreamStability`, semi-lucid & skipped-morning branches in `ingestMorningJournal`, and personal-seed preference in `generateNightDream`.

- [ ] **Step 4: Run tests to verify pass**

Run: `bun test lib/lucid-arc-upgrades.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add lib/dream-types.ts lib/lucid-arc-engine.ts lib/lucid-arc-upgrades.test.ts
git commit -m "feat(arc): add deterministic grounding, semi-lucid math, and personal-seed ring injection"
```

---

### Task 4: Live 3D Perceptual Anomalies, Blind Rehearsal, Instability Feedback & Dream Character Gaze/Dialogue

**Files:**
- Create: `lib/perceptual-anomalies.ts`
- Create: `lib/perceptual-anomalies.test.ts`
- Modify: `components/LucidViewport.tsx`

**Interfaces:**
- Consumes: `DreamEntity`, `Vec3` from `lib/dream-types.ts`; `DreamWorld5D` from `lib/lucid-arc-engine.ts`; `DreamSignProfile` from `lib/neuro-ledger.ts`.
- Produces (from `lib/perceptual-anomalies.ts`):
  - `AnomalyEffectKind = 'text_mutate' | 'horizon_tilt' | 'reverse_time' | 'peripheral_shift'`
  - `ActiveAnomalyVisual = { placeName: string; description: string; position: Vec3; effect: AnomalyEffectKind; seed: number }`
  - `LookAwayTrackerState = { wasLooking: boolean; mutationIndex: number }`
  - `classifyAnomalyEffect(description: string): AnomalyEffectKind`
  - `getPlaqueVariants(placeName: string, description: string): readonly string[]`
  - `stepLookAwayHysteresis(state: LookAwayTrackerState, dotProduct: number): { next: LookAwayTrackerState; mutated: boolean }` (hysteresis: `dot > 0.72` latches `wasLooking = true`; `dot < 0.45` transitions out; next `dot > 0.72` increments `mutationIndex` once — zero flicker near threshold!)
  - `computeCameraRollTarget(effect: AnomalyEffectKind | null, reducedMotion: boolean): number` (`0.14` rad for `'horizon_tilt'` when `!reducedMotion`, strictly `0` when `reducedMotion`)
  - `computeInstabilityEffects(instability: number, reducedMotion: boolean): { fogMultiplier: number; vignetteOpacity: number; swayAmplitude: number; audioLowpassHz: number }`
  - `generateCharacterDreamReply(params: { characterName: string; characterKind: DreamEntity['kind']; promptId: 'are_we_dreaming' | 'place_meaning' | 'dream_sign'; activeDream: DreamWorld5D | null; topDreamSigns: string[]; intention: string | null }): string`
- Updates to `components/LucidViewport.tsx`:
  - Add optional props `dreamInstability?: number` and `activeAnomaly?: ActiveAnomalyVisual | null`.
  - Render a 3D `CanvasTexture` **Dream Sign Plaque** next to `activeAnomaly.position` when `effect === 'text_mutate'`, updating texture cleanly on look-away/look-back hysteresis (disposing old texture on unmount).
  - Apply gentle `camera.rotation.z` roll for `'horizon_tilt'`, reversed sub-part spin for `'reverse_time'`, peripheral rotation pulse for `'peripheral_shift'`, fog thickening from `dreamInstability`, and proximity gaze-turning (`dist < 8m`) for `wanderer`, `stag`, and `sage` characters (zero per-frame heap allocations).

- [ ] **Step 1: Write the failing test in `lib/perceptual-anomalies.test.ts`**

Cover:
1. `classifyAnomalyEffect` mapping text/book → `'text_mutate'`, gravity/tilt → `'horizon_tilt'`, clock/reverse/mirror → `'reverse_time'`, corridor/door → `'peripheral_shift'`.
2. `stepLookAwayHysteresis` verifying jitter between `0.55` and `0.68` never triggers spurious mutation, while looking at plaque (`0.85`) → looking away (`0.20`) → looking back (`0.82`) increments `mutationIndex` exactly once.
3. `computeCameraRollTarget` and `computeInstabilityEffects` strictly returning `0` roll and `0` sway when `reducedMotion = true`.
4. `generateCharacterDreamReply` incorporating `topDreamSigns` and `activeDream` context locally without empty strings.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test lib/perceptual-anomalies.test.ts`
Expected: FAIL because `lib/perceptual-anomalies.ts` does not exist yet.

- [ ] **Step 3: Implement `lib/perceptual-anomalies.ts` and wire props/effects into `components/LucidViewport.tsx`**

Implement the pure anomaly/hysteresis/dialogue helpers and update `LucidViewport.tsx` using pre-allocated scratch vectors (`_vToTarget`) and clean GPU resource disposal.

- [ ] **Step 4: Run test & TypeScript check**

Run: `bun test lib/perceptual-anomalies.test.ts && npx tsc --noEmit`
Expected: PASS and 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add lib/perceptual-anomalies.ts lib/perceptual-anomalies.test.ts components/LucidViewport.tsx
git commit -m "feat(3d): add live perceptual anomalies, instability visuals, and dream character gaze"
```

---

### Task 5: Overnight Bedside TLR Reliability, Sleep-Onset Offset, Closed-Loop Auto-Tuning & Guided WBTB + SSILD

**Files:**
- Create: `lib/wake-lock.ts`
- Modify: `lib/lucid-wave-engine.ts`
- Modify: `lib/web-audio-waves.ts`
- Create: `lib/lucid-wave-upgrades.test.ts`
- Modify: `components/NightWavePanel.tsx`

**Interfaces:**
- Produces (from `lib/wake-lock.ts`):
  - `WakeLockStatus = 'idle' | 'active' | 'unsupported' | 'denied'`
  - `ScreenWakeLockController` class with `acquire()`, `release()`, `getStatus()`, and automatic `visibilitychange` re-acquisition.
- Produces (additions to `lib/lucid-wave-engine.ts`):
  - `TlrCueOutcome = 'heard_in_dream' | 'woke_me_up' | 'missed'`
  - `NightSignalConfig` adds `sleepOnsetDelayMin: number` (default `20`)
  - `computeEffectiveFirstCueMin(config: Pick<NightSignalConfig, 'firstCueDelayMin' | 'sleepOnsetDelayMin'>): number` (note: demo delays `< 1 min` skip sleep-onset offset so 15s demo test still fires in 15s!)
  - `tuneTlrFromOutcome(config: NightSignalConfig, outcome: TlrCueOutcome): { nextConfig: NightSignalConfig; summary: string }` (strictly clamps volume in `[0.02, 0.35]`, shifts `firstCueDelayMin` gently within `[60, 420]` when missed)
  - `SSILD_PHASES`: 3-sense guided cycle metadata (`Sight behind closed eyes`, `Ambient sounds`, `Bodily sensations`, 30s each × 4 cycles).
- Produces (additions to `lib/web-audio-waves.ts`):
  - `startNightKeepAlive()` / `stopNightKeepAlive()` (ultra-quiet `0.00001` gain keep-alive node inside `AudioContext`)
  - `setInstabilityFilter(instability: number)` (smooth `BiquadFilterNode` low-pass from `2400 Hz` down to `420 Hz` as instability rises).

- [ ] **Step 1: Write the failing test in `lib/lucid-wave-upgrades.test.ts`**

Cover:
1. `computeEffectiveFirstCueMin` adds `sleepOnsetDelayMin` for real sleep windows (`>= 1 min`) and skips offset for `< 1 min` demo tests (`0.25 min` stays `0.25 min`).
2. `tuneTlrFromOutcome` lowers volume (`-0.03`, floor `0.02`) on `'woke_me_up'`, raises volume (`+0.02`, strict ceiling `0.35`) and shifts `firstCueDelayMin` on `'missed'`, and preserves settings on `'heard_in_dream'`.
3. `evaluateCueSchedule` with huge wall-clock jump (e.g. `elapsedSec = 36000`, 10 hours later) settles cleanly with `completed: true`, `cuesFired === totalCues`, `nextCueInSec === null`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test lib/lucid-wave-upgrades.test.ts`
Expected: FAIL because `computeEffectiveFirstCueMin` and `tuneTlrFromOutcome` do not exist yet.

- [ ] **Step 3: Implement `lib/wake-lock.ts`, update `lib/lucid-wave-engine.ts`, `lib/web-audio-waves.ts`, and `components/NightWavePanel.tsx`**

Add Wake Lock status badge, Sleep-Onset Latency slider (`0–60 min`), **Enter Bedside Dim Mode** & **Start WBTB + SSILD Cycle** buttons in `NightWavePanel.tsx`.

- [ ] **Step 4: Run test & TypeScript check**

Run: `bun test lib/lucid-wave-upgrades.test.ts && npx tsc --noEmit`
Expected: PASS and 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add lib/wake-lock.ts lib/lucid-wave-engine.ts lib/web-audio-waves.ts lib/lucid-wave-upgrades.test.ts components/NightWavePanel.tsx
git commit -m "feat(waves): add Wake Lock, audio keep-alive, sleep-onset auto-tuning, and WBTB/SSILD support"
```

---

### Task 6: 15-Second Morning Quick-Capture, Vault & LifeOS Drawer, Bedside Dim Overlay & Full App Integration

**Files:**
- Create: `components/MorningCaptureModal.tsx`
- Create: `components/CognitiveVaultDrawer.tsx`
- Modify: `components/LucidDock.tsx`
- Modify: `components/LucidWorldApp.tsx`

**Interfaces:**
- Consumes: all exports from Tasks 1–5.
- Produces:
  - `MorningCaptureModal`: 15-second wake-up flow with voice dictation (`SpeechRecognition` graceful fallback), `Not Lucid / Semi-Lucid / Fully Lucid` 3-way picker, live auto-detected dream-sign chips, emotion pills, optional TLR cue feedback row (`Heard in dream / Woke me / Missed`), 1-tap `Skip (No Recall)` button for honest 4D↔5D carry testing, and primary `Save to NeuroVault & Prime Tonight` button.
  - `CognitiveVaultDrawer`: 3 accessible tabs (`LifeOS & Hill-Climb`, `NeuroVault Ledger`, `Privacy & Interop`) with TELOS.md import/export, `LIFEOS_STATE.json` export, live 4D↔5D classical-channel carry delta card, SHA-256 chain verification badge, waking day-residue input, 1-click `Sync Signs → 6D Rehearsal Seeds`, NeuroVault `.md`/`.jsonl` import & export, Local-Only Privacy Shield toggle + custom private words + live redaction preview, and `SKILL.md` download/copy.
  - `LucidDock.tsx`: adds `Vault & LifeOS` studio button and compact local **Ask Dream Character** panel inside `Inspect` tab when a character entity is selected.
  - `LucidWorldApp.tsx`:
    - Hydrates & persists NeuroVault ledger, LifeOS state, and Privacy Settings via `lib/neuro-storage.ts` (migrating existing `arcState.bridge.journal` once without breaking blank-canvas startup!).
    - Applies `sanitizeEntitiesForCloud` before `/api/agent/imagine`, `/api/agent/dream-cycle`, and `/api/agent/bridge` (`viewport_sync`).
    - Auto-appends high-signal ledger entries (morning journals, waking day-residue notes, single interactive rehearsal completions, manual Dreamer branch / Gemini manifestations; skipping `simulateMultipleNights` and `autonomousLoop`).
    - Wires `dreamInstability` + `activeAnomaly` into `LucidViewport`, adds subtle edge instability vignette + **Ground & Stabilize** HUD button (`instability >= 0.4`), adds **Blind No-HUD** toggle on the Night Arc HUD, adds **Wake Log** button on header & blank canvas + post-sleep morning banner, and renders the pure-black OLED **Bedside Dim Mode** + **WBTB/SSILD** overlay.

- [ ] **Step 1: Create `components/MorningCaptureModal.tsx` and `components/CognitiveVaultDrawer.tsx`**

Match Lucid World's obsidian `#12161f` / lucid-amber `#d99b38` design system, Escape-key dismiss, accessible `role="dialog"`, `role="tablist"`, and responsive mobile layouts.

- [ ] **Step 2: Update `components/LucidDock.tsx` and `components/LucidWorldApp.tsx`**

Wire all state, IndexedDB hydration, privacy gate, Wake Lock + Bedside Dim Mode + WBTB/SSILD overlay, Blind Rehearsal toggle, HUD Grounding button, and Character Dream Dialogue cleanly while preserving the blank-canvas initial load (`0` entities).

- [ ] **Step 3: Run full verification suite**

Run:
1. `bun test lib/`
2. `python3 quantum_link/test_quantum_link.py -v`
3. `npx tsc --noEmit`
4. `npm run build`
Expected: ALL tests pass (`0` failures), `tsc` exits `0`, and `next build` exits `0`.

- [ ] **Step 4: Commit**

```bash
git add components/MorningCaptureModal.tsx components/CognitiveVaultDrawer.tsx components/LucidDock.tsx components/LucidWorldApp.tsx docs/superpowers/
git commit -m "feat(app): integrate NeuroVault, LifeOS, 3D anomalies, Bedside WBTB/TLR, and Morning Capture"
```
