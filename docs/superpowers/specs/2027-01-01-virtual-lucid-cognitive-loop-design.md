# Virtual Lucid Cognitive Loop Design (Lucid World + NeuroVault + LifeOS)

**Date:** 2027-01-01  
**Status:** Draft (pending user approval)  
**Target Repository:** `/home/antigravity/seven0070/lucid-world`

---

## 1. Intent & Why

Lucid World already models the phenomenology of lucid dreaming (6D non-pruning vocabulary, 4D ring walk with anomaly leaks, dream resistance & instability, and Targeted Lucidity Reactivation [TLR] audio cues). However, two practical bottlenecks limit real-world lucid dream results:

1. **Disconnection from real waking memory and waking goals:** Dreams in the 6D generator currently lean on procedural syllable names (`"Vaelra Spire-Hall"`) stored in fragile browser `localStorage`, rather than recombining the user's real recent memories ("day residue") and active life goals.
2. **Rehearsal & overnight execution gaps:** Anomalies are mostly read as text cards rather than visually experienced in 3D, instability isn't felt viscerally in the viewport, the 4.5-hour REM audio scheduler can be suspended by sleeping browsers/phones, and logging a dream right after waking takes too many form fields before memory fades.

This design brings the core mechanics of **NeuroVault** (local-first SHA-256 hash-chained memory ledger, speaker separation, privacy scrubbing, dream-sign extraction) and **LifeOS** (`TELOS.md` intent engineering, current-vs-ideal hill-climbing, empirical waking verification) **natively into Lucid World's browser app**—so the full cognitive loop runs **virtually in any browser whenever needed** (bedside phone or laptop, zero required desktop daemons) while remaining file- and protocol-compatible with both external tools.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Increase real-world lucid dream rate, recall, and stability** through four coupled mechanisms:
  1. **Real day-residue seeding (NeuroVault):** Import or log waking notes and morning dream reports into a tamper-evident SHA-256 ledger; extract recurring personal dream signs and feed them directly into the 6D generator (`weight = 3.0`) so evening rehearsal reflects the user's actual mind.
  2. **Goal-aligned sleep incubation (LifeOS):** Import/edit `TELOS.md` goals and distill them + top recurring dream signs into one crisp nightly MILD/TLR intention, tracking current-vs-ideal lucidity progress and waking verification of dream insights.
  3. **Visual reality-check conditioning (3D Viewport):** Render real perceptual anomalies in Three.js (text plaques that mutate when looked away from and reread, gentle horizon tilt, reversed orbital time, peripheral shifts), drive subtle instability vignette/fog from `dream.instability`, and make dream characters turn toward and converse with the dreamer.
  4. **Overnight & morning execution reliability:** Add Screen Wake Lock + audio keep-alive + OLED-safe Bedside Dim Mode for the 4.5h REM cue, plus a 15-second Morning Quick-Capture modal (voice dictation + 1-tap dream sign chips).
- **Full interoperability without lock-in:** Import/export NeuroVault-compatible Markdown/JSONL and LifeOS `TELOS.md` / `LIFEOS_STATE.json`, plus ship a portable LifeOS skill (`skills/lucid-bridge/SKILL.md`) for [`/api/agent/bridge`](file:///home/antigravity/seven0070/lucid-world/app/api/agent/bridge/route.ts).

### Non-Goals
- Merging the Rust/Tauri NeuroVault desktop app or Bun/CLI LifeOS harness into this Next.js repo.
- Requiring a cloud database, user login, or always-on backend server for core lucidity workflows (everything must work client-side offline).
- Shipping EEG hardware integrations or medical claims.

### Anti-Goals (Failure even if code works)
- **Privacy leak:** Sending personal NeuroVault memories or unredacted morning dream journals to Gemini APIs without explicit opt-in and PII scrubbing.
- **Epistemic blurring:** Mixing AI-generated dream thoughts (`speaker_role: 'assistant'`) with real human waking/dream memories (`speaker_role: 'human'`), or presenting dream insights as verified waking facts.
- **Breaking the blank-canvas invariant:** On initial page load, the 3D viewport must remain an empty neutral canvas (`0` entities, `INITIAL_ENVIRONMENT`, `INITIAL_PHYSICS`) until the user initiates rehearsal or creation.
- **Sleep disruption:** Exceeding the hard `0.35` audio gain cap or emitting bright light during Bedside Night Mode.
- **High-friction morning capture:** Requiring more than 15 seconds / 2 taps to log a dream right after waking.

---

## 3. Constraints

- **Stack:** Next.js 15 (`app/`), React 19, TypeScript 5.9, Three.js 0.188, Tailwind CSS v4, Lucide icons, Bun (`bun test` for tests, `npm run build` / `npx tsc --noEmit` for verification).
- **Virtual / Cross-Device:** Must work cleanly on desktop and mobile browsers without local filesystem daemons. Persistent storage uses **IndexedDB** with automatic fallback to `localStorage` if IndexedDB is blocked (e.g. private browsing / restricted iframe).
- **Three.js / Rendering:** Preserve single-mount `WebGLRenderer`, zero per-frame heap allocations in `tick()`, software-WebGL fallback (`fenceSync`), proper `dispose()` cleanup, and respect `prefers-reduced-motion` (disable camera roll tilt when reduced motion is preferred).
- **Safety:** Keep `clampVolume` ceiling strictly at `0.35`, keep amber screen glow opt-in and off by default, and keep `RealityDistinctionModal` intact.

---

## 4. Approaches Considered

1. **Approach 1 — Browser-Native Cognitive Loop inside Lucid World with NeuroVault & LifeOS Interop (Selected):**  
   Implement NeuroVault's hash-chained ledger + day-residue extractor and LifeOS's TELOS intent/hill-climb natively in Lucid World alongside 3D perceptual anomalies, Wake Lock Bedside TLR, and 15-second Morning Quick-Capture, plus import/export and a drop-in LifeOS skill.  
   *Why chosen:* Satisfies "virtual whenever needed" on any device with zero external daemons, directly attacks every real-world lucid-dreaming bottleneck, and preserves full compatibility with NeuroVault and LifeOS.
2. **Approach 2 — External Sync Bridge Only:**  
   Add Next.js proxy routes to talk to local NeuroVault/LifeOS processes without upgrading Lucid World's rehearsal/TLR mechanics.  
   *Why rejected:* Breaks when away from a desktop host and leaves the 3D visual anomaly, overnight Wake Lock, and morning recall bottlenecks unsolved.
3. **Approach 3 — Pure Lucidity Upgrades Only (Defer NeuroVault & LifeOS):**  
   Ship only 3D anomalies + Wake Lock + morning capture and skip NeuroVault/LifeOS schemas.  
   *Why rejected:* Misses the day-residue memory pipeline and TELOS waking-intent alignment the user explicitly asked to combine.

---

## 5. System Architecture & Module Specifications

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Lucid World (Browser App)                       │
│                                                                         │
│  ┌──────────────────────┐   ┌───────────────────────┐   ┌────────────┐  │
│  │ LifeOS Intent Engine │   │ NeuroVault Ledger     │   │ Morning    │  │
│  │ lib/lifeos-intent.ts │──▶│ lib/neuro-ledger.ts   │◄──│ Quick-Log  │  │
│  │ - TELOS.md parser    │   │ - SHA-256 hash chain  │   │ Modal      │  │
│  │ - Hill-climb metrics │   │ - IndexedDB + fallback│   │ (15s voice │  │
│  │ - Intention builder  │   │ - Day-residue mining  │   │  & chips)  │  │
│  │ - Waking proofs      │   │ - PII scrubber        │   └────────────┘  │
│  └──────────┬───────────┘   └───────────┬───────────┘                   │
│             │                           │ personal seeds (weight 3.0)   │
│             │ nightly MILD intention    ▼                               │
│             └──────────────▶┌───────────────────────┐                   │
│                             │ 6D Night Arc Engine   │                   │
│                             │ lib/lucid-arc-engine  │                   │
│                             └───────────┬───────────┘                   │
│                                         │                               │
│              ┌──────────────────────────┴──────────────────────────┐    │
│              ▼                                                     ▼    │
│  ┌──────────────────────────────┐                 ┌──────────────────┐  │
│  │ 3D Perceptual Anomaly Engine │                 │ Bedside TLR +    │  │
│  │ lib/perceptual-anomalies.ts  │                 │ Wake Lock Engine │  │
│  │ + LucidViewport.tsx          │                 │ lib/wake-lock.ts │  │
│  │ - Look-away mutating plaque  │                 │ + NightWavePanel │  │
│  │ - Horizon tilt & reverse spin│                 │ - ScreenWakeLock │  │
│  │ - Instability vignette/fog   │                 │ - Audio keepalive│  │
│  │ - Character gaze & dialogue  │                 │ - OLED Dim Mode  │  │
│  └──────────────────────────────┘                 └──────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
        ▲                                                   ▲
        │ Import/Export .md / .jsonl                        │ HTTP Bridge
        ▼                                                   ▼
 [External NeuroVault]                       [External LifeOS Skill:
  (Obsidian MD / JSONL)                       skills/lucid-bridge/SKILL.md]
```

### 5.1 Module 1: Browser-Native NeuroVault Ledger & Day-Residue Engine

**Files:** `lib/neuro-ledger.ts`, `lib/neuro-storage.ts`, `lib/neuro-ledger.test.ts`

- **Ledger Schema (Byte-Exact NeuroVault Parity):**
  Matches `neuro-vault/crates/neurovault-core/src/model.rs` and `hash.rs` exactly so exported JSONL verifies inside external NeuroVault (and vice versa):
  ```ts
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

  export interface NeuroLedgerEntry {
    id: string;                 // UUIDv7-style sortable id
    timestamp_utc: string;      // RFC 3339 millisecond UTC string (e.g. 2027-01-01T16:00:00.000Z)
    speaker_role: SpeakerRole;  // strict human vs assistant separation
    source: string;             // e.g. 'lucid-world:morning-journal', 'neurovault:import', 'lucid-world:agent'
    title: string;
    content: string;
    tags: LedgerTag[];
    parent_version_id: string | null;
    prev_hash: string;          // 64 lowercase zeros ('0'.repeat(64)) for index 0
    entry_hash: string;         // lowercase hex SHA-256 of canonical 7-field JSON payload
    metadata?: {
      lucid?: boolean;
      lucidity_level?: LucidityLevel;
      anomalies?: string[];
      places?: string[];
      figures?: string[];
      themes?: string[];
      emotion?: string | null;
      acts?: string[];
    };
  }
  ```
- **Deterministic Hashing & Chain Verification (Exact NeuroVault `hash.rs` Spec):**
  - `GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000'` (64 lowercase zeros).
  - Pure TypeScript FIPS 180-4 SHA-256 implementation (synchronous in both browser and `bun test`).
  - `canonicalPayload(entry)` produces compact `JSON.stringify` with **strictly alphabetical 7-key order** matching Rust `serde_json::Map` (`BTreeMap`):
    `{"content":...,"id":...,"parent_version_id":...|null,"prev_hash":...,"source":...,"speaker_role":...,"timestamp_utc":...}`
    (`title`, `tags`, and `metadata` are excluded from the hash payload, matching `neurovault-core`).
  - `computeMerkleRoot(hashes)` computes the binary SHA-256 Merkle root (duplicating odd trailing leaves, returning `GENESIS_HASH` when empty).
  - `verifyLedgerChain(chain)` walks every entry and returns `{ ok, length, headHash, merkleRoot, issues }`.
- **Persistence (`lib/neuro-storage.ts`):**
  - Primary: IndexedDB (`db: 'lucid-neurovault-v1'`, object stores: `ledger`, `lifeos`, `settings`).
  - Fallback: `localStorage` (`lucid-neurovault-fallback-v1`) if IndexedDB fails or is unavailable.
  - One-time migration: on first hydration, if existing `arcState.bridge.journal` entries exist in `lucid-world-bridge-v1` and are not yet in the ledger, backfill them cleanly as `speaker_role: 'human'` entries tagged `dream:real_journal`.
- **Auto-Append Triggers (Builder Call — Low Volume, High Signal):**
  - **Auto-appended:**
    1. Morning Quick-Capture & Morning Journal submissions (`speaker_role: 'human'`, tag `'dream:real_journal'`, plus `'dream:semi_lucid'` if semi-lucid).
    2. Manual waking day-residue notes added in Vault & LifeOS (`speaker_role: 'human'`, tag `'waking:day_residue'`).
    3. Interactive single-night 6D rehearsal completions (`woke_chosen`, `collapsed`, `woke_unlucid` — `speaker_role: 'human'`, tag `'dream:rehearsal'`).
    4. User-initiated Dreamer branch manifestations and single manual Gemini dream cycles (`speaker_role: 'assistant'`, tag `'dream:ai_rollout'`).
  - **Explicitly NOT auto-appended** (prevents chain flooding): batch `simulateMultipleNights(N)` runs and the 12-second repeating `autonomousLoop`.
- **Privacy Redaction Gate & Shield Boundaries (`redactTextForCloud` — Builder Call):**
  - Mirrors NeuroVault's `privacy.rs`: always replaces emails (`[redacted-email]`), phone numbers (`[redacted-phone]`), URL token query values (`[redacted-token]`), and user-configured private keywords (`[redacted-name]`).
  - **Unconditional PII scrubbing:** `redactTextForCloud` **always** runs on outgoing cloud payloads even when the shield is toggled OFF.
  - **Local-Only Privacy Shield (default `true`):** when ON, any world entity flagged as originating from personal seeds (`note` containing personal seed marker or matching a personal seed name) has its name and note anonymized to a neutral archetype label (e.g. `"Personal Landmark"`, `"Personal Dream Figure"`) before being sent to `/api/agent/imagine`, `/api/agent/dream-cycle`, or `/api/agent/bridge` (`viewport_sync`). When toggled OFF, entity names/notes still pass through `redactTextForCloud` without full anonymization.
- **Day-Residue & Dream-Sign Pattern Engine (`extractDreamSignProfile`):**
  - Scans `speaker_role === 'human'` entries (`dream:real_journal` + `waking:day_residue`) — **never** `dream:ai_rollout` entries.
  - Extracts and ranks recurring **dream signs** (`anomalies`, `places`, `figures`, `themes`, `emotions`) weighted by frequency + recency decay (`exp(-daysAgo / 14)`), plus automatic keyword/phrase heuristics on free-text notes (classic dream-sign cues: clocks, text, stairs, mirrors, water, flying, doors, familiar rooms, lost devices).
  - `syncDreamSignsToArc(arcState, ledger)` injects top personal signs into `arcState.vocab` via [`addPersonalSeed`](file:///home/antigravity/seven0070/lucid-world/lib/lucid-arc-engine.ts#L1433-L1483) (`weight = 3.0`, never pruned).
  - **6D Generator Upgrade (`lib/lucid-arc-engine.ts`):** When personal seeds exist in `vocab.pools.place` or `vocab.pools.anomaly`, `generateNightDream` guarantees at least 1–2 personal seeds are woven into the 7–11 place ring (while still inventing 1–3 new elements and preserving all existing tests when no personal seeds are present).
- **Import / Export Interop:**
  - `parseImportedMemories(filename, text)`: parses Obsidian/NeuroVault Markdown (YAML frontmatter matching `store.rs::render_markdown`), plain text notes, or JSONL. Imported NeuroVault JSONL with valid hashes is verified first; un-chained notes are appended & hashed into the local chain.
  - `exportLedgerAsJsonl(entries)` exports exact NeuroVault-verifiable JSONL; `exportLedgerAsObsidianMarkdown(entries)` exports a single combined Obsidian-compatible `.md` file using NeuroVault's exact YAML frontmatter keys (`id`, `timestamp_utc`, `speaker_role`, `source`, `parent_version_id`, `prev_hash`, `entry_hash`, `tags`).

### 5.2 Module 2: Browser-Native LifeOS Intent & Hill-Climb Engine

**Files:** `lib/lifeos-intent.ts`, `lib/lifeos-intent.test.ts`, `skills/lucid-bridge/SKILL.md`

- **Schema:**
  ```ts
  export interface LifeOsGoal {
    id: string;
    title: string;
    domain: 'lucidity' | 'creative' | 'personal' | 'health' | 'work';
    currentState: string;
    idealState: string;
    dreamQuestion: string; // question or scenario to incubate while lucid
    active: boolean;
  }

  export interface WakingVerificationItem {
    id: string;
    ledgerEntryId: string | null;
    createdAt: string;
    dreamInsight: string;
    wakingHypothesis: string;
    status: 'untested' | 'verified' | 'refuted';
    evidenceNote: string;
  }

  export interface LifeOsState {
    principalName: string;
    mission: string;
    targetLucidPer14Days: number;   // default 4
    targetRecallRatePct: number;    // default 80
    goals: LifeOsGoal[];
    verifications: WakingVerificationItem[];
    rawTelosMarkdown: string;
    updatedAt: string;
  }
  ```
- **`TELOS.md` Parser & `LIFEOS_STATE.json` Exporter (Builder Call — File Interop + Existing Spatial Bridge):**
  - `/api/agent/bridge` stays focused on its existing 3D spatial perception/action/replay protocol (no new backend DB/routes required). `TELOS.md`, `LIFEOS_STATE.json`, and NeuroVault exports flow through browser file import/export.
  - `parseTelosMarkdown(md)` extracts `MISSION`, `GOALS`, `CHALLENGES` / `PROBLEMS`, and `IDEAL STATE` sections from standard `danielmiessler/LifeOS` `USER/TELOS/TELOS.md` files into structured `LifeOsGoal[]` records.
  - `exportLifeOsPulseState(lifeOs, arcState, ledger)` outputs a self-describing LifeOS Pulse-ready JSON object (`version: '1.0'`, `source: 'lucid-world'`, `generatedAt`, `principal`, `mission`, `lucidityHillClimb`, `activeGoals`, `verifications`).
- **Nightly MILD/TLR Intention Distiller (`buildNightlyIntention`):**
  - Combines the user's primary active `LifeOsGoal` + #1 recurring NeuroVault dream sign into a concise first-person MILD phrase (e.g., *"Next time I see [top dream sign], I will remember I am dreaming and explore [dreamQuestion]"*), with a 1-click **"Apply to Tonight's Sleep Intention"** button that updates `arcState.bridge.intention` and pairs with Night Wave whisper cues.
- **Lucidity Hill-Climb Metrics (`computeLucidityHillClimb`):**
  - Computes from `human` `dream:real_journal` entries:
    - `fullLucid14d` (strictly `lucid === true`) and `semiLucid14d` (`lucidity_level === 'semi'`)
    - Weighted progress toward `targetLucidPer14Days` (`(fullLucid14d + 0.5 * semiLucid14d) / targetLucidPer14Days`)
    - Consecutive morning recall streak (days)
    - Catch rate (`caughtAnomalies / (caughtAnomalies + missedAnomalies)`)
    - Top 5 recurring dream signs with hit counts
    - Recommended next action (e.g., *"Recall streak is 0 — focus on 15s morning capture first"* vs *"Top sign 'stairs' appeared 3× — run 2 evening visual-anomaly rehearsals"*).
- **Portable LifeOS Skill (`skills/lucid-bridge/SKILL.md`):**
  - Self-contained skill file following `danielmiessler/LifeOS` conventions documenting how a LifeOS agent uses the existing `/api/agent/bridge` spatial API (`GET ?schema=1`, `GET ?sessionId=...`, `POST`) and imports/exports `TELOS.md`, `LIFEOS_STATE.json`, and NeuroVault JSONL files.

### 5.3 Module 3: Live 3D Perceptual Anomalies, Instability & Character Gaze

**Files:** `lib/perceptual-anomalies.ts`, `lib/perceptual-anomalies.test.ts`, updates to `lib/lucid-arc-engine.ts`, `lib/dream-models.ts`, `components/LucidViewport.tsx`, `components/LucidWorldApp.tsx`

- **Anomaly Classifier (`classifyAnomalyEffect`):**
  Pure function mapping any `anomalyDescription` string to a deterministic visual glitch spec:
  - `'text_mutate'` (text/book/read/sign/word/clock/letter) → spawns a floating **Dream Sign Plaque** (`CanvasTexture` on a beveled dark-stone stele next to the active ring node). Tracks camera look-angle (`dot(camForward, toPlaque)`); every time the user looks away (`dot < 0.45`) and looks back (`dot > 0.72`), the plaque redraws with a mutated string (e.g., `"03:14 · ROOM 4"` → `"83:91 · ROON 7"` → `"ARE YOU DREAMING?"`), directly replicating the real-world text-reread reality check.
  - `'horizon_tilt'` (gravity/tilt/lean/sideways/fall/weight) → gently rolls camera `rotation.z` toward `±0.14 rad` (~8°—noticeably uncanny without triggering nausea; strictly `0` when `prefers-reduced-motion: reduce`).
  - `'reverse_time'` (clock/echo/backward/reverse/mirror/sky) → reverses internal animations (`anim_spin_y`, `anim_gimbal_*`) on that node and applies an inverted emissive tint shift on the active node.
  - `'peripheral_shift'` (door/corridor/room/edge/breathe/fallback) → whenever the active anomaly entity leaves the camera forward cone (`dot < 0.25`) and re-enters, subtly rotates it by `0.45 rad` and pulses its emissive aura.
- **Visceral Instability Feedback & Grounding Action (Builder Call):**
  - `LucidViewport` accepts optional `dreamInstability` (`0..1`) and `activeAnomaly` props (defaulting to `0` / `null` outside Night Arc so normal sandbox mode is unaffected).
  - As `dreamInstability` rises above `0.15`, fog density subtly tightens (`baseDensity * (1 + instability * 1.4)`), camera micro-sway adds a tiny organic tremor (disabled under `prefers-reduced-motion`), and a subtle radial edge vignette overlay in `LucidWorldApp` darkens the edges (`opacity = instability * 0.55`).
  - When `dream.phase === 'lucid'` and `dream.instability >= 0.4`, a **"Ground & Stabilize"** button appears on the live HUD. Unlike the existing `stabilise_self` Mastery Act (which rolls `computeActSuccessProbability`, can fail and spike instability, and mutates `imaginedSelf`), this HUD button calls a new deterministic `groundDreamStability(dream)` helper in `lib/lucid-arc-engine.ts` that reduces `instability` by `0.22` (clamped at `0`) without rolling or mutating `imaginedSelf`—mirroring real lucid-dream grounding (rubbing hands / focusing on textures) while keeping all 7 existing Mastery Acts untouched.
  - In [`web-audio-waves.ts`](file:///home/antigravity/seven0070/lucid-world/lib/web-audio-waves.ts), an optional `BiquadFilterNode` (low-pass) smoothly muffles the wave as instability rises and opens back to crystal clarity upon grounding/stabilization.
- **Dream Character Gaze & Local Contextual Dialogue (Builder Call):**
  - In `LucidViewport`'s render loop, when the camera is within `8m` of a character (`wanderer`, `stag`, `sage`), the character smoothly turns its `rotation.y` toward the dreamer instead of walking blindly past.
  - Selecting a character adds a compact **"Ask Dream Character"** panel in the Inspect tab with 3 lucid-dream test prompts (*"Are we dreaming?"*, *"What does this place represent?"*, *"Show me tonight's dream sign"*). Responses are generated **100% locally** from the active `DreamWorld5D`, entity note, and top NeuroVault dream signs (zero latency, zero extra API route, zero privacy risk).

### 5.4 Module 4: Overnight Bedside TLR Reliability

**Files:** `lib/wake-lock.ts`, updates to `lib/lucid-wave-engine.ts`, `lib/web-audio-waves.ts`, `components/NightWavePanel.tsx`, `components/LucidWorldApp.tsx`

- **Screen Wake Lock Manager (`lib/wake-lock.ts`):**
  - Wraps `navigator.wakeLock?.request('screen')` with clean TypeScript types, automatic re-acquisition on `document.visibilitychange === 'visible'`, explicit release on disarm/unmount, and clear status reporting: `'active' | 'unsupported' | 'denied' | 'idle'`.
- **Silent Audio Keep-Alive (`lib/web-audio-waves.ts`):**
  - Adds `startNightKeepAlive()` / `stopNightKeepAlive()` using an ultra-quiet (`0.00001` gain) oscillator inside the active `AudioContext` so mobile/desktop browsers keep the audio pipeline warm across a multi-hour REM delay without audible noise.
- **Drift-Resistant Wall-Clock Scheduler:**
  - Persists `{ armedAtMs, config, firedCount }` in `localStorage` (`lucid-night-arm-v1`) so the 1-second evaluator always computes `elapsedSec = (Date.now() - armedAtMs) / 1000` (immune to timer throttling).
  - If the tab wakes up after `completed === true` (morning!), sets a gentle `morningPromptReady` flag so the user sees a subtle one-tap **"Good morning — Log Your Dream (15s)"** banner.
- **OLED-Safe Bedside Dim Mode:**
  - Full-screen pure-black (`#000000`) overlay toggled from `NightWavePanel` (or automatically offered when arming Night Signal). Displays only ultra-dim muted-amber (`#6e5020`) REM countdown, Wake Lock indicator, and a calm *"Tap twice to exit Bedside Mode"* target so light never disrupts melatonin.

### 5.5 Module 5: 15-Second Morning Quick-Capture & Vault/TELOS Drawer

**Files:** `components/MorningCaptureModal.tsx`, `components/CognitiveVaultDrawer.tsx`, updates to `components/LucidDock.tsx`, `components/LucidWorldApp.tsx`, `lib/dream-types.ts`, `lib/lucid-arc-engine.ts`

- **Morning Quick-Capture Modal (`components/MorningCaptureModal.tsx`):**
  - Accessible in 1 tap from:
    1. Top header (`Wake Log` button next to `Reality Check`)
    2. Blank Canvas opening invitation (subtle secondary button)
    3. Automatic post-sleep morning banner if a Night REM schedule completed
  - Optimized for sleepy eyes (< 15 seconds):
    - Large auto-focused dream note textarea + **Voice Dictate** button (`SpeechRecognition` / `webkitSpeechRecognition`, hidden cleanly if browser lacks support).
    - 3-button lucidity picker: **Not Lucid** (`none`) · **Almost / Semi-Lucid** (`semi`) · **Fully Lucid** (`full`).
    - **Semi-Lucid Progression Mapping (Builder Call — Backward-Compatible):**
      - `MorningJournalInput` gains optional `lucidityLevel?: 'none' | 'semi' | 'full'` (existing boolean `lucid` callers stay 100% unchanged).
      - `'full'` → existing `lucid: true` path (`anchor +0.08`, `skill +0.01 * max(1, acts.length)`, `lucidReports +1`).
      - `'semi'` → `lucid: false`, `anchor +0.03` (capped `0.95`), `skill +0.005` (capped `1.0`), anomalies counted as caught (`caughtAnomalies += anomalies.length`), stored in NeuroVault with `metadata.lucidity_level = 'semi'` and tag `'dream:semi_lucid'`, and weighted `0.5` in Hill-Climb progress.
      - `'none'` → existing `lucid: false` path (`anchor -0.02` if anomalies missed, floored `0.05`).
    - **Auto-Detected Dream Signs** (live client-side extraction from typed/dictated text as clickable toggle chips, plus quick inline add) and 1-tap emotion pills (`Wonder`, `Calm`, `Urgent`, `Uncanny`, `Nostalgic`, `Joy`).
    - Primary button: **"Save to NeuroVault & Prime Tonight"** → appends `human` hash-chained entry, runs `ingestMorningJournal`, updates LifeOS hill-climb & top dream signs, and shows a 1-line confirmation (*"Logged to NeuroVault chain (#12 verified) · Top sign 'stairs' primed for tonight"*).
- **Vault & LifeOS Drawer (`components/CognitiveVaultDrawer.tsx`):**
  - Opened via a new **`Vault & LifeOS`** button in [`LucidDock.tsx`](file:///home/antigravity/seven0070/lucid-world/components/LucidDock.tsx) (`StudioDrawer` union adds `'vault_lifeos' | 'morning_capture'`).
  - Clean 3-tab layout matching Lucid World's dark-obsidian & lucid-amber visual language:
    1. **LifeOS & Hill-Climb:** Current vs. Ideal lucidity progress bar (`fullLucid14d` + `semiLucid14d`), recall streak, top recurring dream signs, active TELOS goals editor + `TELOS.md` import/export, 1-click **"Distill Tonight's MILD Intention"**, and Waking Verification list (mark dream insights `untested / verified / refuted`).
    2. **NeuroVault Ledger:** Chain integrity badge (`SHA-256 Chain Verified · N entries`), filter by `All | Human Real Dreams | Day Residue | AI Simulations`, quick **"Add Waking Day-Residue Note"** input, 1-click **"Sync Top Signs → 6D Rehearsal Seeds"**, file import (`.md`, `.txt`, `.jsonl`), and 1-click export to NeuroVault Obsidian Markdown / JSONL.
    3. **Privacy & Interop:** **Local-Only Privacy Shield** toggle (default ON), custom private words redaction list, live preview of redacted cloud output, and copy/download for `skills/lucid-bridge/SKILL.md` + `LIFEOS_STATE.json`.

---

## 6. Decisions Made & What's Left to the Builder

### Decisions Locked In (Including Builder Review Calls)
- **Storage:** Browser IndexedDB primary + `localStorage` fallback; no backend DB required.
- **NeuroVault Byte-Exact Parity:** Exact 7-field alphabetical canonical JSON + 64-zero `GENESIS_HASH` + binary SHA-256 Merkle root matching `neurovault-core/src/hash.rs` and `store.rs::render_markdown`.
- **Privacy & Epistemic Separation:** PII scrubbing (`redactTextForCloud`) always runs on cloud calls; Local-Only Privacy Shield defaults ON (anonymizing personal seed entities across `/api/agent/imagine`, `/api/agent/dream-cycle`, and `/api/agent/bridge`); `human` vs `assistant` entries never mix during dream-sign extraction.
- **HUD Grounding vs. Mastery Acts:** HUD "Ground & Stabilize" uses a deterministic `-0.22` instability grounding helper so it never triggers collapse, leaving all 7 existing Mastery Acts untouched.
- **Semi-Lucid Math:** Backward-compatible `lucidityLevel: 'semi'` gives `+0.03` anchor, `+0.005` skill, and `0.5` weight toward Hill-Climb while keeping strict `full` lucid counts separate.
- **Dream Character Dialogue:** 100% local contextual generation (no extra Gemini route).
- **Ledger Auto-Logging:** Auto-logs morning journals, manual day-residue notes, interactive rehearsal completions, and manual AI manifestations; skips batch simulations and the 12-second autonomous loop to prevent chain flooding.
- **Zero Regressions:** Blank-canvas startup (`0` entities), `<= 0.35` gain ceiling, existing 6D arc math, and existing test suites remain intact.

### Left to the Builder
- Exact CSS/Tailwind spacing, icon selection, and micro-animation curves matching existing drawers (`#12161f` / `#d99b38` palette).
- Exact pure-TS FIPS 180-4 SHA-256 helper implementation (verified against standard NIST test vectors).
- Exact CanvasTexture typography/layout for the 3D mutating dream-sign plaque.
- Exact heuristic wordlists for quick dream-sign chip extraction in Morning Quick-Capture.

---

## 7. Addendum — 4D↔5D Quantum Link Classical Channel & Real-Sleep Upgrades

Approved additions folded into the same build:

1. **4D↔5D Classical-Channel Carry Metrics (in `lib/lifeos-intent.ts` & `CognitiveVaultDrawer`):**
   - Tracks the falsifiable prediction from `quantum_link/bridge.py`: compares average dream-state carry/recall score on **journaled mornings** (`journaled: true`, return channel open) vs. **skipped mornings** (`journaled: false`, return channel broken) and surfaces the live `carryDelta`, plus evening anchor strength (`anchor`) and round-trip channel status (`Entry Anchor Open/Closed` × `Return Memory Bridge Open/Closed`).
   - Morning Quick-Capture adds a 1-tap **"Mark Morning Skipped (No Recall)"** option so skipped mornings are honestly logged for the prediction test without inflating recall stats.
2. **Blind / No-HUD 3D Rehearsal Mode (in `LucidWorldApp` & `LucidViewport`):**
   - Opt-in toggle (`blindRehearsal: boolean`, available in Evening Rehearsal & live HUD) that hides anomaly spoiler text and the `Catch` button while walking the 3D ring—requiring the dreamer to spot the live 3D perceptual glitch (mutating plaque, horizon tilt, reverse spin, peripheral shift) and click **Reality Check** themselves.
3. **Sleep-Onset Offset, Closed-Loop TLR Outcome Auto-Tuning & Guided WBTB + SSILD (in `lib/lucid-wave-engine.ts` & `NightWavePanel.tsx`):**
   - Adds `sleepOnsetDelayMin` (default `20` min) added before REM cycle calculation (`effectiveFirstCueMin = sleepOnsetDelayMin + firstCueDelayMin`).
   - Adds pure `tuneTlrFromOutcome(config, outcome)` (`'heard_in_dream' | 'woke_me_up' | 'missed'`): nudges `volume` down (`-0.03`, min `0.02`) if it woke the sleeper, up (`+0.02`, max `0.35`) if missed, and keeps optimal settings when heard inside a dream. Morning Quick-Capture exposes a 1-tap TLR cue feedback row when a night schedule ran.
   - Adds a dark-red **WBTB + SSILD Guided Cycle** mode inside Bedside Dim Mode (4 silent sensory cycles of sight → hearing → body sensation at 30s each with gentle dark-red phase indicator, followed by automatic REM-rebound TLR re-arming at `+30 min`).


