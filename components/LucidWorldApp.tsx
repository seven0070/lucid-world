'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Eye,
  EyeOff,
  Footprints,
  Hand,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Sunrise,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import type {
  DockTab,
  DreamEntity,
  DreamEnvironment,
  DreamEventEntry,
  DreamPhysics,
  DreamSnapshot,
  EntityKind,
  ExplorationMode,
  StudioDrawer,
  Vec3,
} from '@/lib/dream-types';
import {
  createEntityRecord,
  findSpawnPosition,
  groundHeightAt,
  INITIAL_ENVIRONMENT,
  INITIAL_PHYSICS,
  sanitizePhysics,
  type LocalDreamBlueprint,
} from '@/lib/dream-math';
import {
  applyAgentActions,
  type AgentAction,
  type AgentThoughtEntry,
  type AgentWorldStateSnapshot,
} from '@/lib/agent-protocol';
import {
  encodeLatentState,
  evaluateDreamerBranches,
  generateLocalImaginationBranches,
  latentDistance,
  type EpisodeTransition,
  type EvaluatedDreamerBranch,
  type LatentStateVector,
} from '@/lib/dreamer-world-model';
import {
  ATMOSPHERE_META,
  BIOME_BLUEPRINTS,
  CREATION_CATALOG,
  SPONTANEOUS_EVENTS,
} from '@/lib/dream-presets';
import {
  addPersonalSeed,
  attemptMasteryAct,
  commitNightToMemoryBridge,
  createInitialProgression,
  generateNightDream,
  getBlankResetProjection,
  groundDreamStability,
  hydrateProgressionState,
  ingestMorningJournal,
  projectDreamRingTo3D,
  resolveRehearsalAnomalyCheck,
  setSleepIntention,
  simulateMultipleNights,
  stepDreamRingWalk,
  type ArcProgressionState,
  type DreamWorld5D,
  type MasteryActId,
  type MorningJournalInput,
  type VocabKind,
} from '@/lib/lucid-arc-engine';
import {
  clampVolume,
  computeEffectiveFirstCueMin,
  DEFAULT_NIGHT_SIGNAL_CONFIG,
  evaluateCueSchedule,
  formatCountdown,
  SSILD_PHASES,
  tuneTlrFromOutcome,
  WAVE_PRESETS,
  type CueScheduleStatus,
  type NightSignalConfig,
  type WavePresetId,
} from '@/lib/lucid-wave-engine';
import { LucidWaveSynth } from '@/lib/web-audio-waves';
import {
  appendLedgerEntry,
  DEFAULT_PRIVACY_SETTINGS,
  extractDreamSignProfile,
  redactTextForCloud,
  sanitizeEntitiesForCloud,
  sanitizeReplayBufferForCloud,
  syncDreamSignsToArc,
  type NeuroLedgerEntry,
  type NewLedgerEntryInput,
  type PrivacySettings,
} from '@/lib/neuro-ledger';
import { loadVaultBundle, saveVaultBundle } from '@/lib/neuro-storage';
import {
  createDefaultLifeOsState,
  hydrateLifeOsState,
  type LifeOsState,
} from '@/lib/lifeos-intent';
import {
  classifyAnomalyEffect,
  computeInstabilityEffects,
  generateCharacterDreamReply,
  type ActiveAnomalyVisual,
  type CharacterPromptId,
} from '@/lib/perceptual-anomalies';
import { ScreenWakeLockController, type WakeLockStatus } from '@/lib/wake-lock';
import dynamic from 'next/dynamic';
import type { LucidViewportHandle } from './LucidViewport';
import LucidDock from './LucidDock';
import LucidArcDrawer from './LucidArcDrawer';
import AgentDreamDrawer, { type AgentBridgeSessionInfo } from './AgentDreamDrawer';
import MindLabDrawer from './MindLabDrawer';
import MemoryAtlasDrawer from './MemoryAtlasDrawer';
import RealityDistinctionModal from './RealityDistinctionModal';
import MorningCaptureModal, { type MorningCaptureSubmission } from './MorningCaptureModal';
import CognitiveVaultDrawer from './CognitiveVaultDrawer';

const LucidViewport = dynamic(() => import('./LucidViewport'), {
  ssr: false,
  loading: () => (
    <div
      className="fixed inset-0 w-full h-full bg-[#eef0f4]"
      aria-hidden="true"
    />
  ),
});

const LayersStudioDrawer = dynamic(() => import('./LayersStudioDrawer'), {
  ssr: false,
});

const STORAGE_KEY = 'lucid-world-snapshots-v1';
const BRIDGE_STORAGE_KEY = 'lucid-world-bridge-v1';
const NIGHT_ARM_STORAGE_KEY = 'lucid-night-arm-v1';
const WAVE_CONFIG_STORAGE_KEY = 'lucid-wave-config-v1';

export default function LucidWorldApp() {
  // Initial World State: STRICTLY BLANK CANVAS (0 objects, neutral environment, Earth laws)
  const [entities, setEntities] = useState<DreamEntity[]>([]);
  const [physics, setPhysics] = useState<DreamPhysics>(INITIAL_PHYSICS);
  const [environment, setEnvironment] = useState<DreamEnvironment>(INITIAL_ENVIRONMENT);
  const [explorationMode, setExplorationMode] = useState<ExplorationMode>('walk');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [lucidityScore, setLucidityScore] = useState<number>(88);
  const [realityChecksCompleted, setRealityChecksCompleted] = useState<number>(0);
  const [events, setEvents] = useState<DreamEventEntry[]>([]);
  const [snapshots, setSnapshots] = useState<DreamSnapshot[]>([]);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('conjure');
  const [activeDrawer, setActiveDrawer] = useState<StudioDrawer>(null);
  const [dismissedBlankHint, setDismissedBlankHint] = useState(false);

  // NeuroVault SHA-256 Ledger, LifeOS TELOS Intent & Privacy Shield State
  const [ledger, setLedger] = useState<NeuroLedgerEntry[]>([]);
  const [lifeOs, setLifeOs] = useState<LifeOsState>(() => createDefaultLifeOsState());
  const [privacy, setPrivacy] = useState<PrivacySettings>(() => ({
    ...DEFAULT_PRIVACY_SETTINGS,
  }));
  const [vaultHydrated, setVaultHydrated] = useState(false);

  // Blind No-HUD Rehearsal & Reduced Motion State
  const [blindRehearsal, setBlindRehearsal] = useState(false);
  const [blindFeedback, setBlindFeedback] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  // AI Agent Lucid Dream Integration State (bridge token kept strictly in memory)
  const [agentPersona, setAgentPersona] = useState(
    'Lucid World Architect — sculpts serene temples, arches, landscapes, and atmospheric sanctuaries from blank space.'
  );
  const [agentIntention, setAgentIntention] = useState('');
  const [isAgentDreaming, setIsAgentDreaming] = useState(false);
  const [autonomousLoop, setAutonomousLoop] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [thoughtStream, setThoughtStream] = useState<AgentThoughtEntry[]>([]);
  const [bridgeSession, setBridgeSession] = useState<AgentBridgeSessionInfo | null>(null);
  const [bridgeLoading, setBridgeLoading] = useState(false);

  // Dreamer World-Model Imagination & Experience Replay State
  const [imaginationHorizon, setImaginationHorizon] = useState<number>(8);
  const [evaluatedBranches, setEvaluatedBranches] = useState<EvaluatedDreamerBranch[]>([]);
  const [branchSource, setBranchSource] = useState<'gemini' | 'local'>('local');
  const [isImagining, setIsImagining] = useState(false);
  const [replayBuffer, setReplayBuffer] = useState<EpisodeTransition[]>([]);

  // 6D Lucid Dream Night Arc & Sleep Bridge State (starts at 0.25 anchor per bridge.py, persisted locally)
  const [arcState, setArcState] = useState<ArcProgressionState>(() =>
    createInitialProgression(0.25)
  );
  const [bridgeHydrated, setBridgeHydrated] = useState(false);
  const [lastActFeedback, setLastActFeedback] = useState<{
    succeeded: boolean;
    message: string;
    probability: number;
  } | null>(null);

  // Night-Phase Acoustic Wave Signalling & Targeted Lucidity Reactivation (TLR) State
  const [waveConfig, setWaveConfig] = useState<NightSignalConfig>(DEFAULT_NIGHT_SIGNAL_CONFIG);
  const [isWavePlaying, setIsWavePlaying] = useState(false);
  const [isNightArmed, setIsNightArmed] = useState(false);
  const [scheduleStatus, setScheduleStatus] = useState<CueScheduleStatus | null>(null);
  const [lastCueFiredAt, setLastCueFiredAt] = useState<string | null>(null);
  const [glowPulseActive, setGlowPulseActive] = useState(false);
  const [wakeLockStatus, setWakeLockStatus] = useState<WakeLockStatus>('idle');
  const [bedsideDimMode, setBedsideDimMode] = useState(false);
  const [wbtbSsildActive, setWbtbSsildActive] = useState(false);
  const [ssildElapsedSec, setSsildElapsedSec] = useState(0);
  const [showMorningBanner, setShowMorningBanner] = useState(false);
  const [tlrFiredLastNight, setTlrFiredLastNight] = useState(false);

  const waveSynthRef = useRef<LucidWaveSynth | null>(null);
  const wakeLockRef = useRef<ScreenWakeLockController | null>(null);
  const nightArmStartRef = useRef<number | null>(null);
  const armedScheduleRef = useRef<{
    effectiveFirstCueMin: number;
    cueIntervalMin: number;
    cueCount: number;
  } | null>(null);
  const firedCueCountRef = useRef<number>(0);
  const ssildCompletedRef = useRef<boolean>(false);
  const lastBedsideTapRef = useRef<number>(0);

  const viewportRef = useRef<LucidViewportHandle | null>(null);
  const driftCountRef = useRef(0);
  const cycleCountRef = useRef(0);
  const imagineSeedRef = useRef(0);
  const replayStepRef = useRef(0);
  const agentBusyRef = useRef(false);
  const migratedJournalRef = useRef(false);
  const worldStateRef = useRef<AgentWorldStateSnapshot>({
    entities: [],
    environment: INITIAL_ENVIRONMENT,
    physics: INITIAL_PHYSICS,
    lucidityScore: 88,
  });

  // Check ?autostart=1 and load saved memory snapshots + Sleep Bridge + wave config + overnight arm state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const shouldAutostart = params.get('autostart') === '1';
    let restored: DreamSnapshot[] | null = null;
    let restoredBridge: ArcProgressionState | null = null;
    let restoredWave: NightSignalConfig | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          restored = parsed;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    try {
      const rawBridge = window.localStorage.getItem(BRIDGE_STORAGE_KEY);
      if (rawBridge) {
        const parsedBridge = hydrateProgressionState(JSON.parse(rawBridge));
        if (parsedBridge) {
          // Keep initial 3D viewport strictly blank on page reload (do not auto-resume an active 3D dream)
          restoredBridge = { ...parsedBridge, activeDream: null };
        }
      }
    } catch {
      // ignore corrupted bridge storage
    }
    try {
      const rawWave = window.localStorage.getItem(WAVE_CONFIG_STORAGE_KEY);
      if (rawWave) {
        const parsedWave = JSON.parse(rawWave) as Partial<NightSignalConfig>;
        if (parsedWave && typeof parsedWave === 'object') {
          restoredWave = {
            ...DEFAULT_NIGHT_SIGNAL_CONFIG,
            ...parsedWave,
            volume:
              typeof parsedWave.volume === 'number'
                ? clampVolume(parsedWave.volume)
                : DEFAULT_NIGHT_SIGNAL_CONFIG.volume,
          };
        }
      }
    } catch {
      // ignore corrupted wave config
    }

    // Check if an overnight REM schedule completed while asleep or is still running
    let completedOvernight = false;
    let resumeArm: {
      armedAtMs: number;
      firedCount: number;
      effectiveFirstCueMin: number;
      cueIntervalMin: number;
      cueCount: number;
    } | null = null;
    try {
      const rawArm = window.localStorage.getItem(NIGHT_ARM_STORAGE_KEY);
      if (rawArm) {
        const parsedArm = JSON.parse(rawArm) as {
          armedAtMs?: number;
          firedCount?: number;
          effectiveFirstCueMin?: number;
          cueIntervalMin?: number;
          cueCount?: number;
        };
        if (typeof parsedArm.armedAtMs === 'number') {
          const cfg = restoredWave ?? DEFAULT_NIGHT_SIGNAL_CONFIG;
          const effFirst =
            typeof parsedArm.effectiveFirstCueMin === 'number'
              ? parsedArm.effectiveFirstCueMin
              : computeEffectiveFirstCueMin(cfg);
          const interval =
            typeof parsedArm.cueIntervalMin === 'number'
              ? parsedArm.cueIntervalMin
              : cfg.cueIntervalMin;
          const count =
            typeof parsedArm.cueCount === 'number' ? parsedArm.cueCount : cfg.cueCount;
          const elapsedSec = Math.max(0, (Date.now() - parsedArm.armedAtMs) / 1000);
          const status = evaluateCueSchedule(elapsedSec, effFirst, interval, count);
          if (status.completed) {
            completedOvernight = true;
            window.localStorage.removeItem(NIGHT_ARM_STORAGE_KEY);
          } else {
            resumeArm = {
              armedAtMs: parsedArm.armedAtMs,
              firedCount:
                typeof parsedArm.firedCount === 'number' ? parsedArm.firedCount : status.cuesFired,
              effectiveFirstCueMin: effFirst,
              cueIntervalMin: interval,
              cueCount: count,
            };
          }
        }
      }
    } catch {
      // ignore corrupted arm state
    }

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      if (active) setReducedMotion(Boolean(mq?.matches));
    };
    syncMotion();
    mq?.addEventListener?.('change', syncMotion);

    void loadVaultBundle().then((bundle) => {
      if (!active) return;
      setLedger(bundle.ledger);
      setLifeOs(hydrateLifeOsState(bundle.lifeOs));
      setPrivacy(bundle.privacy);
      setVaultHydrated(true);
    });

    queueMicrotask(() => {
      if (!active) return;
      if (shouldAutostart) setDismissedBlankHint(true);
      if (restored) setSnapshots(restored);
      if (restoredBridge) setArcState(restoredBridge);
      if (restoredWave) setWaveConfig(restoredWave);
      if (completedOvernight) {
        setShowMorningBanner(true);
        setTlrFiredLastNight(true);
      } else if (resumeArm) {
        nightArmStartRef.current = resumeArm.armedAtMs;
        armedScheduleRef.current = {
          effectiveFirstCueMin: resumeArm.effectiveFirstCueMin,
          cueIntervalMin: resumeArm.cueIntervalMin,
          cueCount: resumeArm.cueCount,
        };
        firedCueCountRef.current = resumeArm.firedCount;
        setIsNightArmed(true);
      }
      setBridgeHydrated(true);
    });
    return () => {
      active = false;
      mq?.removeEventListener?.('change', syncMotion);
    };
  }, []);

  // One-time migration: bring any legacy Sleep Bridge morning journals into NeuroVault ledger when ledger is empty
  useEffect(() => {
    if (!bridgeHydrated || !vaultHydrated || migratedJournalRef.current) return;
    migratedJournalRef.current = true;
    if (ledger.length > 0 || arcState.bridge.journal.length === 0) return;

    let migrated: NeuroLedgerEntry[] = [];
    const chronological = [...arcState.bridge.journal].reverse();
    for (const j of chronological) {
      const level = j.lucidityLevel ?? (j.lucid ? 'full' : 'none');
      const skipped = Boolean(j.skipped);
      const tags: string[] = ['dream:real_journal'];
      if (level === 'semi') tags.push('dream:semi_lucid');
      const recallScore = skipped
        ? 0
        : Math.min(1, Math.round((0.35 + Math.min(0.4, j.text.length / 260) + (j.anomalies.length + j.places.length) * 0.08) * 100) / 100);
      migrated = appendLedgerEntry(migrated, {
        timestamp_utc: j.ts,
        speaker_role: 'human',
        source: 'lucid_world_migration',
        title: skipped ? 'Skipped Morning Recall' : j.text.slice(0, 64),
        content: j.text,
        tags,
        metadata: {
          lucid: j.lucid,
          lucidity_level: level,
          journaled: !skipped,
          recall_score: recallScore,
          anomalies: j.anomalies,
          places: j.places,
          figures: j.figures,
          themes: j.themes,
          emotion: j.emotion,
          acts: j.acts,
        },
      }).chain;
    }
    if (migrated.length > 0) {
      setLedger(migrated);
    }
  }, [bridgeHydrated, vaultHydrated, ledger.length, arcState.bridge.journal]);

  // Persist NeuroVault ledger, LifeOS state, and Privacy settings to IndexedDB (+ localStorage fallback)
  useEffect(() => {
    if (!vaultHydrated || typeof window === 'undefined') return;
    void saveVaultBundle({ ledger, lifeOs, privacy });
  }, [ledger, lifeOs, privacy, vaultHydrated]);

  // Persist Sleep Bridge state (seeds, intention, journal, anchor, 6D vocab) across sessions
  useEffect(() => {
    if (!bridgeHydrated || typeof window === 'undefined') return;
    try {
      const toPersist: ArcProgressionState = { ...arcState, activeDream: null };
      window.localStorage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(toPersist));
    } catch {
      // ignore storage quota errors
    }
  }, [arcState, bridgeHydrated]);

  // Persist Wave / TLR auto-tuned settings across sessions
  useEffect(() => {
    if (!bridgeHydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(WAVE_CONFIG_STORAGE_KEY, JSON.stringify(waveConfig));
    } catch {
      // ignore storage quota errors
    }
  }, [waveConfig, bridgeHydrated]);

  const appendToLedger = useCallback((input: NewLedgerEntryInput) => {
    setLedger((prev) => appendLedgerEntry(prev, input).chain);
  }, []);

  // Keyboard shortcut H to toggle dock visibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        if (!activeDrawer) {
          setDockCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDrawer]);

  const appendEvent = useCallback(
    (kind: DreamEventEntry['kind'], text: string) => {
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
          kind,
          text,
        },
        ...prev.slice(0, 39),
      ]);
    },
    []
  );

  // Dynamic Simulation: Spontaneous dream events when Spontaneous Drift is enabled
  useEffect(() => {
    if (!environment.spontaneousDrift) return;
    const timer = window.setInterval(() => {
      setEntities((current) => {
        if (current.length >= 24) return current;
        const spec = SPONTANEOUS_EVENTS[driftCountRef.current % SPONTANEOUS_EVENTS.length];
        driftCountRef.current += 1;
        const cam = viewportRef.current?.getCameraSnapshot() ?? {
          position: { x: 0, y: 2.35, z: 11 },
          forward: { x: 0, y: 0, z: -1 },
          target: { x: 0, y: 2, z: 0 },
        };
        const pos = findSpawnPosition(
          current,
          cam.position,
          cam.forward,
          environment.terrain,
          spec.kind
        );
        const created = createEntityRecord({
          id: `drift-${Date.now()}`,
          kind: spec.kind,
          name: spec.name,
          position: pos,
          finish: spec.finish,
          note: spec.logText,
        });
        appendEvent('drift', spec.logText);
        return [...current, created];
      });
    }, 18000);
    return () => window.clearInterval(timer);
  }, [environment.spontaneousDrift, environment.terrain, appendEvent]);

  const handleConjureEntity = useCallback(
    (kind: EntityKind) => {
      const catalogItem = CREATION_CATALOG.find((c) => c.kind === kind);
      const label = catalogItem?.label ?? 'Dream Form';
      const finish = catalogItem?.defaultFinish ?? 'alabaster';
      const cam = viewportRef.current?.getCameraSnapshot() ?? {
        position: { x: 0, y: 2.35, z: 11 },
        forward: { x: 0, y: 0, z: -1 },
        target: { x: 0, y: 2, z: 0 },
      };

      setEntities((prev) => {
        const pos = findSpawnPosition(
          prev,
          cam.position,
          cam.forward,
          environment.terrain,
          kind
        );
        const entity = createEntityRecord({
          id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind,
          name: label,
          position: pos,
          finish,
          note: catalogItem?.description,
        });
        return [...prev, entity];
      });
      setDismissedBlankHint(true);
      appendEvent('creation', `Manifested ${label} onto the lucid canvas.`);
    },
    [environment.terrain, appendEvent]
  );

  const handleApplyBiome = useCallback(
    (biomeId: string) => {
      const blueprint = BIOME_BLUEPRINTS.find((b) => b.id === biomeId);
      if (!blueprint) return;
      const nextEntities = blueprint.build();
      setEnvironment(blueprint.environment);
      setEntities(nextEntities);
      setSelectedEntityId(null);
      setDismissedBlankHint(true);
      viewportRef.current?.resetCamera();
      appendEvent(
        'creation',
        `Constructed ${blueprint.label} realm with ${nextEntities.length} creations.`
      );
    },
    [appendEvent]
  );

  const handleManifestBlueprint = useCallback(
    (blueprint: LocalDreamBlueprint) => {
      const nextEnv: DreamEnvironment = {
        atmosphere: blueprint.atmosphere,
        terrain: blueprint.terrain,
        weather: blueprint.weather,
        waterLevel: blueprint.terrain === 'ocean' ? 0.0 : -0.6,
        spontaneousDrift: true,
      };
      setEnvironment(nextEnv);
      setPhysics(
        sanitizePhysics({
          gravity: blueprint.gravity,
          timeScale: blueprint.timeScale,
          spatialWarp: blueprint.spatialWarp,
        })
      );

      const created: DreamEntity[] = blueprint.entities.map((ent, idx) =>
        createEntityRecord({
          id: `arch-${Date.now()}-${idx}`,
          kind: ent.kind,
          name: ent.name,
          position: {
            x: ent.x,
            y:
              ent.kind === 'planet'
                ? 15
                : groundHeightAt(ent.x, ent.z, nextEnv.terrain),
            z: ent.z,
          },
          scale: Math.max(0.6, Math.min(1.8, ent.scale || 1)),
          finish: ent.finish,
          note: ent.note,
        })
      );

      setEntities((prev) => [...prev, ...created]);
      setDismissedBlankHint(true);
      appendEvent(
        'creation',
        `Mind Lab manifested: ${blueprint.interpretation}`
      );
    },
    [appendEvent]
  );

  const handleProjectSvgToWorld = useCallback(
    (svgMarkup: string, title: string) => {
      const cam = viewportRef.current?.getCameraSnapshot() ?? {
        position: { x: 0, y: 2.35, z: 11 },
        forward: { x: 0, y: 0, z: -1 },
        target: { x: 0, y: 2, z: 0 },
      };
      setEntities((prev) => {
        const pos = findSpawnPosition(
          prev,
          cam.position,
          cam.forward,
          environment.terrain,
          'canvas_frame'
        );
        const frame = createEntityRecord({
          id: `svg-${Date.now()}`,
          kind: 'canvas_frame',
          name: title || 'Layered Projection',
          position: pos,
          finish: 'gold',
          svgData: svgMarkup,
          note: `Editable layered SVG artwork: ${title}`,
        });
        return [...prev, frame];
      });
      setDismissedBlankHint(true);
      appendEvent('creation', `Projected editable SVG "${title}" into 3D space.`);
    },
    [environment.terrain, appendEvent]
  );

  const handleSelectEntity = useCallback((id: string | null) => {
    setSelectedEntityId(id);
    if (id) {
      setActiveTab('inspect');
    }
  }, []);

  const handleUpdateSelectedEntity = useCallback(
    (
      id: string,
      patch: Partial<Pick<DreamEntity, 'finish' | 'scale' | 'rotationY'>>
    ) => {
      setEntities((prev) =>
        prev.map((ent) => (ent.id === id ? { ...ent, ...patch } : ent))
      );
    },
    []
  );

  const handleDuplicateEntity = useCallback(
    (entity: DreamEntity) => {
      const clone = createEntityRecord({
        id: `clone-${Date.now()}`,
        kind: entity.kind,
        name: `${entity.name} II`,
        position: {
          x: entity.position.x + 4.2,
          y: groundHeightAt(
            entity.position.x + 4.2,
            entity.position.z + 1.5,
            environment.terrain
          ),
          z: entity.position.z + 1.5,
        },
        finish: entity.finish,
        scale: entity.scale,
        rotationY: entity.rotationY,
        svgData: entity.svgData,
        note: entity.note,
      });
      setEntities((prev) => [...prev, clone]);
      setSelectedEntityId(clone.id);
      appendEvent('creation', `Cloned ${entity.name} on the lucid canvas.`);
    },
    [environment.terrain, appendEvent]
  );

  const handleRemoveEntity = useCallback(
    (id: string) => {
      setEntities((prev) => prev.filter((e) => e.id !== id));
      setSelectedEntityId((curr) => (curr === id ? null : curr));
      appendEvent('creation', 'Dissolved a creation back into the blank canvas.');
    },
    [appendEvent]
  );

  const handleResetBlankCanvas = useCallback(() => {
    setEntities([]);
    setPhysics(INITIAL_PHYSICS);
    setEnvironment(INITIAL_ENVIRONMENT);
    setExplorationMode('walk');
    setSelectedEntityId(null);
    viewportRef.current?.resetCamera();
    appendEvent('creation', 'Returned Lucid World to an infinite blank canvas.');
  }, [appendEvent]);

  const handleUpdatePhysics = useCallback(
    (patch: Partial<DreamPhysics>) => {
      setPhysics((prev) => sanitizePhysics({ ...prev, ...patch }));
    },
    []
  );

  const handleUpdateEnvironment = useCallback(
    (patch: Partial<DreamEnvironment>) => {
      setEnvironment((prev) => ({ ...prev, ...patch }));
      if (patch.atmosphere || patch.terrain) {
        setDismissedBlankHint(true);
      }
    },
    []
  );

  const handleSaveSnapshot = useCallback(
    (title: string, summary: string) => {
      const cam = viewportRef.current?.getCameraSnapshot() ?? {
        position: { x: 0, y: 2.35, z: 11 },
        forward: { x: 0, y: 0, z: -1 },
        target: { x: 0, y: 2, z: 0 },
      };
      const snap: DreamSnapshot = {
        id: `snap-${Date.now()}`,
        title,
        summary,
        savedAt: Date.now(),
        entities,
        physics,
        environment,
        lucidityScore,
        cameraPosition: cam.position,
        cameraTarget: cam.target,
      };
      setSnapshots((prev) => {
        const next = [snap, ...prev];
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
      appendEvent('creation', `Preserved dream memory "${title}".`);
    },
    [entities, physics, environment, lucidityScore, appendEvent]
  );

  const handleLoadSnapshot = useCallback(
    (snap: DreamSnapshot) => {
      setEntities(snap.entities);
      setPhysics(sanitizePhysics(snap.physics));
      setEnvironment(snap.environment);
      setLucidityScore(snap.lucidityScore);
      setSelectedEntityId(null);
      setDismissedBlankHint(true);
      viewportRef.current?.teleportTo(snap.cameraPosition, snap.cameraTarget);
      appendEvent('creation', `Revisited saved dream realm "${snap.title}".`);
    },
    [appendEvent]
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  const handleConfirmRealityCheck = useCallback(() => {
    setRealityChecksCompleted((c) => c + 1);
    setLucidityScore((s) => Math.min(100, s + 6));
    appendEvent(
      'reality_check',
      'Confirmed conscious lucid awareness and reality distinction.'
    );
  }, [appendEvent]);

  const handleTeleportToEntity = useCallback((entity: DreamEntity) => {
    const dest: Vec3 = {
      x: entity.position.x,
      y: Math.max(2.35, entity.position.y + 2.6),
      z: entity.position.z + 9.5,
    };
    viewportRef.current?.teleportTo(dest, {
      x: entity.position.x,
      y: entity.position.y + 2.0,
      z: entity.position.z,
    });
  }, []);

  // --- Night-Phase Wave Signalling, Wake Lock, Bedside Mode & WBTB + SSILD ---
  const getWaveSynth = useCallback(() => {
    if (!waveSynthRef.current) {
      waveSynthRef.current = new LucidWaveSynth();
    }
    return waveSynthRef.current;
  }, []);

  const getWakeLock = useCallback(() => {
    if (!wakeLockRef.current) {
      wakeLockRef.current = new ScreenWakeLockController((status) => {
        setWakeLockStatus(status);
      });
    }
    return wakeLockRef.current;
  }, []);

  useEffect(() => {
    return () => {
      void wakeLockRef.current?.release();
      wakeLockRef.current = null;
      waveSynthRef.current?.dispose();
      waveSynthRef.current = null;
    };
  }, []);

  const triggerTlrSignalPulse = useCallback(
    (reasonLabel: string) => {
      const synth = getWaveSynth();
      synth.playTlrCue(waveConfig.volume, {
        intentionText: arcState.bridge.intention,
        whisperIntention: waveConfig.whisperIntention,
      });
      const nowStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastCueFiredAt(nowStr);
      if (waveConfig.gentleGlowPulse) {
        setGlowPulseActive(true);
        window.setTimeout(() => setGlowPulseActive(false), 2600);
      }
      appendEvent('reality_check', `Signalling wave fired (${reasonLabel}).`);
    },
    [
      getWaveSynth,
      waveConfig.volume,
      waveConfig.whisperIntention,
      waveConfig.gentleGlowPulse,
      arcState.bridge.intention,
      appendEvent,
    ]
  );

  const handleUpdateWaveConfig = useCallback(
    (patch: Partial<NightSignalConfig>) => {
      setWaveConfig((prev) => {
        const next: NightSignalConfig = {
          ...prev,
          ...patch,
          volume: patch.volume !== undefined ? clampVolume(patch.volume) : prev.volume,
        };
        if (isWavePlaying) {
          getWaveSynth().updateWave(next.baseHz, next.beatHz, next.volume);
        }
        return next;
      });
    },
    [isWavePlaying, getWaveSynth]
  );

  const handleSelectWavePreset = useCallback(
    (presetId: WavePresetId) => {
      const preset = WAVE_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      handleUpdateWaveConfig({
        presetId: preset.id,
        baseHz: preset.baseHz,
        beatHz: preset.beatHz,
      });
    },
    [handleUpdateWaveConfig]
  );

  const handleToggleWave = useCallback(() => {
    const synth = getWaveSynth();
    if (isWavePlaying) {
      synth.stopWave();
      setIsWavePlaying(false);
    } else {
      const started = synth.startWave(waveConfig.baseHz, waveConfig.beatHz, waveConfig.volume);
      setIsWavePlaying(started);
      if (started) {
        appendEvent(
          'physics',
          `Started ${waveConfig.beatHz} Hz stereo signalling wave (L ${waveConfig.baseHz} Hz / R ${waveConfig.baseHz + waveConfig.beatHz} Hz).`
        );
      }
    }
  }, [getWaveSynth, isWavePlaying, waveConfig.baseHz, waveConfig.beatHz, waveConfig.volume, appendEvent]);

  const handleTestTlrCue = useCallback(() => {
    triggerTlrSignalPulse('TLR 40 Hz Reality Cue');
  }, [triggerTlrSignalPulse]);

  const totalSsildSec = useMemo(
    () => SSILD_PHASES.reduce((sum, p) => sum + p.durationSec, 0) * 4,
    []
  );

  const armNightSchedulerWithConfig = useCallback(
    (cfg: NightSignalConfig, reasonNote?: string) => {
      const synth = getWaveSynth();
      synth.startNightKeepAlive();
      void getWakeLock().acquire();
      const nowMs = Date.now();
      const effFirstMin = computeEffectiveFirstCueMin(cfg);
      nightArmStartRef.current = nowMs;
      armedScheduleRef.current = {
        effectiveFirstCueMin: effFirstMin,
        cueIntervalMin: cfg.cueIntervalMin,
        cueCount: cfg.cueCount,
      };
      firedCueCountRef.current = 0;
      setIsNightArmed(true);
      setScheduleStatus(
        evaluateCueSchedule(0, effFirstMin, cfg.cueIntervalMin, cfg.cueCount)
      );
      try {
        window.localStorage.setItem(
          NIGHT_ARM_STORAGE_KEY,
          JSON.stringify({
            armedAtMs: nowMs,
            firedCount: 0,
            effectiveFirstCueMin: effFirstMin,
            cueIntervalMin: cfg.cueIntervalMin,
            cueCount: cfg.cueCount,
          })
        );
      } catch {
        // ignore storage quota errors
      }
      appendEvent(
        'reality_check',
        reasonNote ??
          `Armed Night REM signal scheduler (${cfg.cueCount} TLR cues starting in ${effFirstMin}m incl. sleep-onset offset).`
      );
    },
    [getWaveSynth, getWakeLock, appendEvent]
  );

  const disarmNightScheduler = useCallback(
    (reason?: string) => {
      setIsNightArmed(false);
      nightArmStartRef.current = null;
      armedScheduleRef.current = null;
      firedCueCountRef.current = 0;
      setScheduleStatus(null);
      waveSynthRef.current?.stopNightKeepAlive();
      void wakeLockRef.current?.release();
      try {
        window.localStorage.removeItem(NIGHT_ARM_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      if (reason) {
        appendEvent('reality_check', reason);
      }
    },
    [appendEvent]
  );

  const handleToggleNightArm = useCallback(() => {
    if (isNightArmed) {
      disarmNightScheduler('Disarmed Night REM-window wave scheduler.');
      return;
    }
    armNightSchedulerWithConfig(waveConfig);
  }, [isNightArmed, disarmNightScheduler, armNightSchedulerWithConfig, waveConfig]);

  const handleEnterBedsideMode = useCallback(() => {
    if (!isNightArmed) {
      armNightSchedulerWithConfig(waveConfig);
    } else {
      void getWakeLock().acquire();
    }
    setActiveDrawer(null);
    setBedsideDimMode(true);
  }, [isNightArmed, armNightSchedulerWithConfig, waveConfig, getWakeLock]);

  const handleStartWbtbSsild = useCallback(() => {
    getWaveSynth();
    void getWakeLock().acquire();
    setActiveDrawer(null);
    setBedsideDimMode(false);
    ssildCompletedRef.current = false;
    setSsildElapsedSec(0);
    setWbtbSsildActive(true);
    appendEvent('reality_check', 'Started WBTB + SSILD 4-cycle sensory loop.');
  }, [getWaveSynth, getWakeLock, appendEvent]);

  const handleCancelWbtbSsild = useCallback(() => {
    setWbtbSsildActive(false);
    if (!isNightArmed) {
      void wakeLockRef.current?.release();
    }
  }, [isNightArmed]);

  const completeWbtbSsildAndArm = useCallback(() => {
    if (ssildCompletedRef.current) return;
    ssildCompletedRef.current = true;
    setWbtbSsildActive(false);
    // Arm a one-off +30m WBTB schedule WITHOUT overwriting the user's saved default bedtime waveConfig
    const wbtbScheduleCfg: NightSignalConfig = {
      ...waveConfig,
      firstCueDelayMin: 30,
      sleepOnsetDelayMin: 0,
    };
    armNightSchedulerWithConfig(
      wbtbScheduleCfg,
      'WBTB + SSILD complete — armed TLR REM cue for +30 min in Bedside Dim Mode.'
    );
    setBedsideDimMode(true);
  }, [waveConfig, armNightSchedulerWithConfig]);

  // Live 1-second pure counter for WBTB + SSILD 4-cycle x 3-sense guided routine (StrictMode-safe)
  useEffect(() => {
    if (!wbtbSsildActive) return;
    const timer = window.setInterval(() => {
      setSsildElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [wbtbSsildActive]);

  useEffect(() => {
    if (wbtbSsildActive && ssildElapsedSec >= totalSsildSec) {
      completeWbtbSsildAndArm();
    }
  }, [wbtbSsildActive, ssildElapsedSec, totalSsildSec, completeWbtbSsildAndArm]);

  // Live 1-second wall-clock tick for Night REM-window TLR signal scheduler
  useEffect(() => {
    if (!isNightArmed) return;
    const timer = window.setInterval(() => {
      if (!nightArmStartRef.current) return;
      const sched = armedScheduleRef.current ?? {
        effectiveFirstCueMin: computeEffectiveFirstCueMin(waveConfig),
        cueIntervalMin: waveConfig.cueIntervalMin,
        cueCount: waveConfig.cueCount,
      };
      const elapsedSec = (Date.now() - nightArmStartRef.current) / 1000;
      const status = evaluateCueSchedule(
        elapsedSec,
        sched.effectiveFirstCueMin,
        sched.cueIntervalMin,
        sched.cueCount
      );
      setScheduleStatus(status);

      if (status.cuesFired > firedCueCountRef.current) {
        firedCueCountRef.current = status.cuesFired;
        setTlrFiredLastNight(true);
        triggerTlrSignalPulse(`Night REM Cue ${status.cuesFired}/${status.totalCues}`);
        try {
          window.localStorage.setItem(
            NIGHT_ARM_STORAGE_KEY,
            JSON.stringify({
              armedAtMs: nightArmStartRef.current,
              firedCount: status.cuesFired,
              effectiveFirstCueMin: sched.effectiveFirstCueMin,
              cueIntervalMin: sched.cueIntervalMin,
              cueCount: sched.cueCount,
            })
          );
        } catch {
          // ignore storage errors
        }
      }
      if (status.completed) {
        setTlrFiredLastNight(true);
        setShowMorningBanner(true);
        setBedsideDimMode(false);
        disarmNightScheduler('Overnight REM cue schedule completed — ready for morning capture.');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    isNightArmed,
    waveConfig,
    triggerTlrSignalPulse,
    disarmNightScheduler,
  ]);

  // Sync instability low-pass audio filter when wave playback is active
  const currentDreamInstability =
    arcState.activeDream &&
    (arcState.activeDream.phase === 'dream_walk' || arcState.activeDream.phase === 'lucid')
      ? arcState.activeDream.instability
      : 0;

  useEffect(() => {
    if (isWavePlaying && waveSynthRef.current) {
      waveSynthRef.current.setInstabilityFilter(currentDreamInstability);
    }
  }, [isWavePlaying, currentDreamInstability]);

  // --- 6D Lucid Dream Night Arc Handlers (Live 3D Ring Projection) ---
  const logRehearsalOutcomeToLedger = useCallback(
    (dream: DreamWorld5D) => {
      const outcomeLabel =
        dream.phase === 'woke_chosen'
          ? 'Chosen Waking (Lucid Mastery)'
          : dream.phase === 'collapsed'
            ? 'Lucid World Collapsed'
            : 'Unlucid Rehearsal Loop';
      appendToLedger({
        speaker_role: 'human',
        source: 'lucid_world_rehearsal',
        title: `Rehearsal Night #${dream.nightNumber}: ${dream.theme}`,
        content: `${outcomeLabel} after ${dream.stepsTaken} steps in "${dream.theme}" (self: ${dream.imaginedSelf.form}, acts completed: ${dream.completedActs.length}/7, instability: ${dream.instability.toFixed(2)}).`,
        tags: ['dream:rehearsal'],
        metadata: {
          lucid: dream.lucidAtStep !== null,
          lucidity_level: dream.lucidAtStep !== null ? 'full' : 'none',
          acts: dream.completedActs,
          themes: [dream.theme],
        },
      });
    },
    [appendToLedger]
  );

  const applyProjected5DRing = useCallback(
    (dream: DreamWorld5D) => {
      const proj = projectDreamRingTo3D(dream);
      setEntities(proj.entities);
      setEnvironment(proj.environment);
      setPhysics(proj.physics);
      setSelectedEntityId(null);
      setDismissedBlankHint(true);
      setBlindFeedback(null);
      setLucidityScore(
        dream.phase === 'lucid' ? Math.min(100, 86 + dream.completedActs.length * 2) : 42
      );
      viewportRef.current?.teleportTo(proj.cameraPosition, proj.cameraTarget);

      // Evening conditioning: if walking into an anomaly and pairing is enabled, fire the TLR chime!
      const currPlace = dream.places[dream.currentPlaceIndex];
      if (
        waveConfig.pairWithRehearsalAnomalies &&
        dream.phase === 'dream_walk' &&
        currPlace?.isAnomaly
      ) {
        triggerTlrSignalPulse(`Rehearsal anomaly: ${currPlace.name}`);
      }
    },
    [waveConfig.pairWithRehearsalAnomalies, triggerTlrSignalPulse]
  );

  const applyBlankWakeReset = useCallback(() => {
    const blank = getBlankResetProjection();
    setEntities(blank.entities);
    setEnvironment(blank.environment);
    setPhysics(blank.physics);
    setExplorationMode('walk');
    setSelectedEntityId(null);
    setBlindFeedback(null);
    setLucidityScore(88);
    viewportRef.current?.teleportTo(blank.cameraPosition, blank.cameraTarget);
  }, []);

  const handleChangeArcAnchor = useCallback((anchor: number) => {
    setArcState((prev) => ({ ...prev, anchor: Math.max(0, Math.min(1, anchor)) }));
  }, []);

  const handleEnterSleepNight = useCallback(() => {
    setLastActFeedback(null);
    const nextNightNo = arcState.nightNumber + 1;
    const { vocab, dream } = generateNightDream(arcState.vocab, nextNightNo);
    setArcState((prev) => ({
      ...prev,
      nightNumber: nextNightNo,
      vocab,
      activeDream: dream,
    }));
    applyProjected5DRing(dream);
    appendEvent(
      'creation',
      `Entered Sleep (Night #${nextNightNo}): 6D Generator projected ${dream.places.length}-place 5D ring ("${dream.theme}").`
    );
  }, [arcState.nightNumber, arcState.vocab, applyProjected5DRing, appendEvent]);

  const handleStepArcRing = useCallback(() => {
    const currentDream = arcState.activeDream;
    if (!currentDream || currentDream.phase !== 'dream_walk') return;
    const nextDream = stepDreamRingWalk(currentDream, arcState.anchor);
    if (nextDream.phase === 'woke_unlucid') {
      const committed = commitNightToMemoryBridge({
        ...arcState,
        activeDream: nextDream,
      });
      setArcState(committed);
      logRehearsalOutcomeToLedger(nextDream);
      applyBlankWakeReset();
      appendEvent(
        'reality_check',
        `Night #${nextDream.nightNumber} ended unlucid after ${nextDream.stepsTaken} steps. Returned to blank anchor.`
      );
      return;
    }

    setArcState((prev) => ({ ...prev, activeDream: nextDream }));
    applyProjected5DRing(nextDream);

    if (nextDream.phase === 'lucid') {
      setRealityChecksCompleted((c) => c + 1);
      appendEvent(
        'reality_check',
        `Realisation at step ${nextDream.lucidAtStep}! "I am dreaming. This self is imagined. My real body is asleep."`
      );
    }
  }, [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent, logRehearsalOutcomeToLedger]);

  const handleAutoWalkToLucid = useCallback(() => {
    const currentDream = arcState.activeDream;
    if (!currentDream || currentDream.phase !== 'dream_walk') return;

    let stepped = currentDream;
    let guard = 0;
    while (stepped.phase === 'dream_walk' && guard < 80) {
      stepped = stepDreamRingWalk(stepped, arcState.anchor);
      guard += 1;
    }

    if (stepped.phase === 'woke_unlucid') {
      const committed = commitNightToMemoryBridge({
        ...arcState,
        activeDream: stepped,
      });
      setArcState(committed);
      logRehearsalOutcomeToLedger(stepped);
      applyBlankWakeReset();
      appendEvent(
        'reality_check',
        `Walked ${stepped.stepsTaken} steps with anchor ${arcState.anchor.toFixed(2)} — woke unlucid.`
      );
      return;
    }

    setArcState((prev) => ({ ...prev, activeDream: stepped }));
    applyProjected5DRing(stepped);
    if (stepped.phase === 'lucid') {
      setRealityChecksCompleted((c) => c + 1);
      appendEvent(
        'reality_check',
        `Anomaly leak triggered lucidity at step ${stepped.lucidAtStep}. 7 Mastery Acts unlocked.`
      );
    }
  }, [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent, logRehearsalOutcomeToLedger]);

  const handleAttemptMasteryAct = useCallback(
    (actId: MasteryActId) => {
      const outcome = attemptMasteryAct(arcState, actId);
      setArcState(outcome.nextState);
      setLastActFeedback({
        succeeded: outcome.succeeded,
        message: outcome.message,
        probability: outcome.probability,
      });

      const updatedDream = outcome.nextState.activeDream;
      if (!updatedDream) return;

      if (updatedDream.phase === 'woke_chosen' || updatedDream.phase === 'collapsed') {
        logRehearsalOutcomeToLedger(updatedDream);
        applyBlankWakeReset();
        appendEvent('reality_check', outcome.message);
      } else {
        if (actId === 'fly_to_exit' && outcome.succeeded) {
          setExplorationMode('fly');
        }
        applyProjected5DRing(updatedDream);
        appendEvent('physics', outcome.message);
      }
    },
    [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent, logRehearsalOutcomeToLedger]
  );

  const handleGroundStability = useCallback(() => {
    const { nextState, message } = groundDreamStability(arcState);
    setArcState(nextState);
    setLastActFeedback({
      succeeded: true,
      message,
      probability: 1,
    });
    appendEvent('reality_check', message);
  }, [arcState, appendEvent]);

  const handleSimulateArcNights = useCallback(
    (count: number) => {
      setLastActFeedback(null);
      const next = simulateMultipleNights(arcState, count);
      setArcState(next);
      appendEvent(
        'creation',
        `Simulated +${count} night(s) across 6D Generator (now Night #${next.nightNumber}, ${next.vocab.totalInventions} inventions, skill ${Math.round(next.skill * 100)}%).`
      );
    },
    [arcState, appendEvent]
  );

  const handleProjectCurrentDreamTo3D = useCallback(() => {
    if (!arcState.activeDream) return;
    applyProjected5DRing(arcState.activeDream);
    setActiveDrawer(null);
  }, [arcState.activeDream, applyProjected5DRing]);

  const handleAddPersonalSeed = useCallback(
    (kind: VocabKind, text: string, emotion: string | null) => {
      setArcState((prev) => addPersonalSeed(prev, kind, text, emotion));
      appendEvent(
        'creation',
        `Seeded personal ${kind} "${text.trim()}" into 6D generator at weight 3.0 (never pruned).`
      );
    },
    [appendEvent]
  );

  const handleSetSleepIntention = useCallback(
    (intention: string) => {
      setArcState((prev) => setSleepIntention(prev, intention));
      if (intention.trim()) {
        appendEvent('reality_check', `Sleep intention set: "${intention.trim()}"`);
      }
    },
    [appendEvent]
  );

  const handleResolveRehearsalAnomaly = useCallback(
    (didRealityCheck: boolean) => {
      const updated = resolveRehearsalAnomalyCheck(arcState, didRealityCheck);
      setArcState(updated);
      const nextDream = updated.activeDream;
      if (!nextDream) return;

      if (nextDream.phase === 'woke_unlucid') {
        logRehearsalOutcomeToLedger(nextDream);
        applyBlankWakeReset();
        appendEvent(
          'reality_check',
          'Rehearsal loop ended unlucid. Watch for that anomaly tonight in real sleep.'
        );
        return;
      }

      applyProjected5DRing(nextDream);
      if (didRealityCheck && nextDream.phase === 'lucid') {
        setRealityChecksCompleted((c) => c + 1);
        appendEvent(
          'reality_check',
          'Reality check succeeded in evening sensory rehearsal! Mastery acts unlocked.'
        );
      }
    },
    [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent, logRehearsalOutcomeToLedger]
  );

  const handleIngestMorningJournal = useCallback(
    (input: MorningJournalInput) => {
      const { nextState, entry } = ingestMorningJournal(arcState, input);
      setArcState(nextState);

      const level = entry.lucidityLevel ?? (entry.lucid ? 'full' : 'none');
      const skipped = Boolean(entry.skipped);
      const tags: string[] = ['dream:real_journal'];
      if (level === 'semi') tags.push('dream:semi_lucid');
      const recallScore = skipped
        ? 0
        : Math.min(
            1,
            Math.round(
              (0.35 +
                Math.min(0.4, entry.text.length / 260) +
                (entry.anomalies.length + entry.places.length + entry.figures.length) * 0.08) *
                100
            ) / 100
          );

      appendToLedger({
        timestamp_utc: entry.ts,
        speaker_role: 'human',
        source: 'lucid_world_journal',
        title: skipped ? 'Skipped Morning Recall' : entry.text.slice(0, 64),
        content: entry.text,
        tags,
        metadata: {
          lucid: entry.lucid,
          lucidity_level: level,
          journaled: !skipped,
          recall_score: recallScore,
          anomalies: entry.anomalies,
          places: entry.places,
          figures: entry.figures,
          themes: entry.themes,
          emotion: entry.emotion,
          acts: entry.acts,
        },
      });

      appendEvent(
        'reality_check',
        skipped
          ? 'Logged skipped morning recall (broken 5D → 4D return channel).'
          : `Morning journal ingested (${level === 'full' ? 'Fully Lucid' : level === 'semi' ? 'Semi-Lucid' : 'Non-lucid'}): anchor ${entry.anchorBefore.toFixed(2)} → ${entry.anchorAfter.toFixed(2)}.`
      );
    },
    [arcState, appendEvent, appendToLedger]
  );

  const handleSubmitMorningCapture = useCallback(
    (sub: MorningCaptureSubmission) => {
      handleIngestMorningJournal({
        text: sub.text,
        lucid: sub.lucidityLevel === 'full',
        lucidityLevel: sub.lucidityLevel,
        skipped: sub.skipped,
        anomalies: sub.anomalies,
        places: sub.places,
        figures: sub.figures,
        themes: sub.themes,
        emotion: sub.emotion,
      });

      if (sub.tlrOutcome) {
        const { nextConfig, summary } = tuneTlrFromOutcome(waveConfig, sub.tlrOutcome);
        setWaveConfig(nextConfig);
        setTlrFiredLastNight(false);
        appendEvent('physics', summary);
      }
      setShowMorningBanner(false);
    },
    [handleIngestMorningJournal, waveConfig, appendEvent]
  );

  const handleAddDayResidue = useCallback(
    (title: string, content: string, emotion: string | null) => {
      const { chain } = appendLedgerEntry(ledger, {
        speaker_role: 'human',
        source: 'lucid_world_day_residue',
        title,
        content,
        tags: ['waking:day_residue'],
        metadata: {
          emotion,
          journaled: true,
        },
      });
      setLedger(chain);
      setArcState((prev) => syncDreamSignsToArc(prev, chain, 8));
      appendEvent('creation', `Logged day-residue memory "${title}" and updated 6D dream seeds.`);
    },
    [ledger, appendEvent]
  );

  const handleImportVaultEntries = useCallback(
    (drafts: NewLedgerEntryInput[], verifiedChain: NeuroLedgerEntry[] | null) => {
      let nextChain: NeuroLedgerEntry[];
      let addedCount = 0;
      if (verifiedChain && ledger.length === 0) {
        nextChain = verifiedChain;
        addedCount = verifiedChain.length;
      } else {
        const existingIds = new Set(ledger.map((e) => e.id));
        nextChain = ledger;
        for (const d of drafts) {
          if (d.id && existingIds.has(d.id)) continue;
          const res = appendLedgerEntry(nextChain, d);
          nextChain = res.chain;
          existingIds.add(res.entry.id);
          addedCount += 1;
        }
      }
      setLedger(nextChain);
      setArcState((prev) => syncDreamSignsToArc(prev, nextChain, 10));
      appendEvent(
        'creation',
        `Imported ${addedCount} new memory entry(s) into NeuroVault SHA-256 ledger.`
      );
    },
    [ledger, appendEvent]
  );

  const handleSyncSignsToArc = useCallback(() => {
    setArcState((prev) => syncDreamSignsToArc(prev, ledger, 10));
    appendEvent(
      'creation',
      'Synced top recurring NeuroVault dream signs into 6D rehearsal generator at weight 3.0.'
    );
  }, [ledger, appendEvent]);

  const handleResetArcProgression = useCallback(() => {
    setArcState(createInitialProgression(0.25));
    setLastActFeedback(null);
    applyBlankWakeReset();
    try {
      window.localStorage.removeItem(BRIDGE_STORAGE_KEY);
    } catch {
      // ignore storage error
    }
  }, [applyBlankWakeReset]);

  // Keep live world snapshot ref synchronized outside render for agent cycles & bridge polling
  useEffect(() => {
    worldStateRef.current = {
      entities,
      environment,
      physics,
      lucidityScore,
    };
  }, [entities, environment, physics, lucidityScore]);

  const applyIncomingAgentActions = useCallback(
    (
      actions: AgentAction[],
      sourceLabel: string,
      replayMeta?: {
        source: EpisodeTransition['source'];
        branchLabel: string;
        thought: string;
        predictedLatent?: LatentStateVector;
        criticReward?: number;
      }
    ) => {
      if (actions.length === 0) return [];
      const beforeLatent = encodeLatentState(worldStateRef.current);
      const result = applyAgentActions(worldStateRef.current, actions);
      const nextSnapshot: AgentWorldStateSnapshot = {
        entities: result.entities,
        environment: result.environment,
        physics: result.physics,
        lucidityScore: result.lucidityScore,
      };
      worldStateRef.current = nextSnapshot;
      setEntities(result.entities);
      setEnvironment(result.environment);
      setPhysics(result.physics);
      setLucidityScore(result.lucidityScore);
      setDismissedBlankHint(true);
      if (result.cameraRequest) {
        viewportRef.current?.teleportTo(
          result.cameraRequest.position,
          result.cameraRequest.target
        );
      }
      if (result.appliedSummary.length > 0) {
        appendEvent('creation', `${sourceLabel}: ${result.appliedSummary.join(' · ')}`);
      }

      if (replayMeta) {
        const nextLatent = encodeLatentState(nextSnapshot);
        const surprise = replayMeta.predictedLatent
          ? latentDistance(replayMeta.predictedLatent, nextLatent)
          : latentDistance(beforeLatent, nextLatent);
        const reward =
          typeof replayMeta.criticReward === 'number'
            ? replayMeta.criticReward
            : Math.min(100, Math.round(50 + latentDistance(beforeLatent, nextLatent) * 50));

        replayStepRef.current += 1;
        const transition: EpisodeTransition = {
          id: `tr-${Date.now()}-${replayStepRef.current}`,
          step: replayStepRef.current,
          timestamp: Date.now(),
          source: replayMeta.source,
          branchLabel: replayMeta.branchLabel,
          thought: replayMeta.thought,
          obsLatent: beforeLatent,
          actions,
          actionsSummary: result.appliedSummary,
          reward,
          surprise,
          nextObsLatent: nextLatent,
        };
        setReplayBuffer((prev) => [transition, ...prev.slice(0, 119)]);
      }

      return result.appliedSummary;
    },
    [appendEvent]
  );

  const handleSimulateLocalBranches = useCallback(() => {
    setAgentError(null);
    imagineSeedRef.current += 1;
    const candidates = generateLocalImaginationBranches(
      worldStateRef.current,
      agentIntention,
      imagineSeedRef.current
    );
    const evaluation = evaluateDreamerBranches(
      worldStateRef.current,
      candidates,
      imaginationHorizon
    );
    setBranchSource('local');
    setEvaluatedBranches(evaluation.branches);
  }, [agentIntention, imaginationHorizon]);

  const personalSeedNames = useMemo(() => {
    const names = new Set<string>();
    for (const pool of Object.values(arcState.vocab.pools)) {
      for (const entry of pool) {
        if (entry.isPersonalSeed) {
          names.add(entry.name.toLowerCase());
        }
      }
    }
    return names;
  }, [arcState.vocab.pools]);

  const getSanitizedWorldState = useCallback(
    (snapshot: AgentWorldStateSnapshot): AgentWorldStateSnapshot => ({
      ...snapshot,
      entities: sanitizeEntitiesForCloud(
        snapshot.entities,
        personalSeedNames,
        privacy.localOnlyPrivacyShield,
        privacy.flaggedNames
      ),
    }),
    [personalSeedNames, privacy.localOnlyPrivacyShield, privacy.flaggedNames]
  );

  const scrubCloudText = useCallback(
    (text: string): string => {
      const effectiveFlagged = privacy.localOnlyPrivacyShield
        ? [...new Set([...privacy.flaggedNames, ...personalSeedNames])]
        : privacy.flaggedNames;
      return redactTextForCloud(text, effectiveFlagged).redacted;
    },
    [privacy.localOnlyPrivacyShield, privacy.flaggedNames, personalSeedNames]
  );

  const handleImagineGeminiBranches = useCallback(async () => {
    if (isImagining) return;
    setIsImagining(true);
    setAgentError(null);
    try {
      const res = await fetch('/api/agent/imagine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: scrubCloudText(agentPersona),
          intention: scrubCloudText(agentIntention),
          horizonSteps: imaginationHorizon,
          worldState: getSanitizedWorldState(worldStateRef.current),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Imagination rollout failed (${res.status}).`);
      }
      setBranchSource('gemini');
      setEvaluatedBranches(Array.isArray(data.branches) ? data.branches : []);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Unable to imagine branches.');
    } finally {
      setIsImagining(false);
    }
  }, [isImagining, agentPersona, agentIntention, imaginationHorizon, getSanitizedWorldState, scrubCloudText]);

  const handleManifestBranch = useCallback(
    (branch: EvaluatedDreamerBranch) => {
      const summary = applyIncomingAgentActions(branch.actions, `Dreamer (${branch.label})`, {
        source: branchSource === 'gemini' ? 'dreamer_gemini' : 'dreamer_local',
        branchLabel: branch.label,
        thought: branch.hypothesis,
        predictedLatent: branch.predictedLatent,
        criticReward: branch.critic.totalValue,
      });
      const entry: AgentThoughtEntry = {
        id: `drm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        agentName: `Dreamer World Model (V=${branch.critic.totalValue})`,
        source: branchSource === 'gemini' ? 'gemini' : 'external',
        thought: `Manifested ${branch.label}: ${branch.hypothesis}`,
        actionsSummary: summary,
      };
      setThoughtStream((prev) => [entry, ...prev.slice(0, 29)]);
      setEvaluatedBranches([]);
      appendToLedger({
        speaker_role: 'assistant',
        source: branchSource === 'gemini' ? 'dreamer_gemini' : 'dreamer_local',
        title: `AI Rollout: ${branch.label}`,
        content: `${branch.hypothesis} (V=${branch.critic.totalValue}; actions: ${summary.join('; ') || 'none'})`,
        tags: ['dream:ai_rollout'],
      });
    },
    [applyIncomingAgentActions, branchSource, appendToLedger]
  );

  const handleRunDreamCycle = useCallback(
    async (personaInput: string, intentionInput: string, isAutonomous = false) => {
      if (agentBusyRef.current) return;
      agentBusyRef.current = true;
      setIsAgentDreaming(true);
      setAgentError(null);
      cycleCountRef.current += 1;

      try {
        const res = await fetch('/api/agent/dream-cycle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            persona: scrubCloudText(personaInput),
            intention: scrubCloudText(intentionInput),
            cycleNumber: cycleCountRef.current,
            worldState: getSanitizedWorldState(worldStateRef.current),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Dream cycle failed (${res.status}).`);
        }

        const actions: AgentAction[] = Array.isArray(data.actions) ? data.actions : [];
        const reflectionText =
          typeof data.reflection === 'string' ? data.reflection : 'Dream cycle completed.';
        const summary = applyIncomingAgentActions(actions, 'Gemini Dreamer', {
          source: 'autonomous_gemini',
          branchLabel: `Autonomous Cycle #${cycleCountRef.current}`,
          thought: reflectionText,
        });

        const entry: AgentThoughtEntry = {
          id: `gem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          agentName: personaInput.split('—')[0].trim().slice(0, 32) || 'Lucid AI',
          source: 'gemini',
          thought: reflectionText,
          actionsSummary: summary,
        };
        setThoughtStream((prev) => [entry, ...prev.slice(0, 29)]);
        if (!isAutonomous) {
          appendToLedger({
            speaker_role: 'assistant',
            source: 'gemini_dream_cycle',
            title: `AI Dream Cycle #${cycleCountRef.current}`,
            content: `${reflectionText} (actions: ${summary.join('; ') || 'none'})`,
            tags: ['dream:ai_rollout'],
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to complete AI dream cycle.';
        setAgentError(message);
        setAutonomousLoop(false);
      } finally {
        agentBusyRef.current = false;
        setIsAgentDreaming(false);
      }
    },
    [applyIncomingAgentActions, getSanitizedWorldState, scrubCloudText, appendToLedger]
  );

  // Autonomous Lucid Dream Loop: periodically perceives & expands the 3D world
  useEffect(() => {
    if (!autonomousLoop) return;
    const timer = window.setInterval(() => {
      if (!agentBusyRef.current) {
        void handleRunDreamCycle(agentPersona, agentIntention, true);
      }
    }, 12000);
    return () => window.clearInterval(timer);
  }, [autonomousLoop, agentPersona, agentIntention, handleRunDreamCycle]);

  const handleToggleAutonomousLoop = useCallback(() => {
    const next = !autonomousLoop;
    setAutonomousLoop(next);
    if (next && !agentBusyRef.current) {
      void handleRunDreamCycle(agentPersona, agentIntention, true);
    }
  }, [autonomousLoop, agentPersona, agentIntention, handleRunDreamCycle]);

  const handleStartBridge = useCallback(async () => {
    setBridgeLoading(true);
    setAgentError(null);
    try {
      const res = await fetch('/api/agent/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worldState: getSanitizedWorldState(worldStateRef.current) }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start agent bridge session.');
      }
      setBridgeSession({
        sessionId: data.sessionId,
        sessionToken: data.sessionToken,
        expiresInSeconds: data.expiresInSeconds,
      });
      appendEvent('dialogue', `Activated live External Agent Bridge (${data.sessionId}).`);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Unable to start bridge.');
    } finally {
      setBridgeLoading(false);
    }
  }, [appendEvent, getSanitizedWorldState]);

  const handleStopBridge = useCallback(() => {
    setBridgeSession(null);
    appendEvent('dialogue', 'Disconnected External Agent Bridge.');
  }, [appendEvent]);

  const handleSendTestBridgeCommand = useCallback(async () => {
    if (!bridgeSession) return;
    setAgentError(null);
    try {
      const res = await fetch('/api/agent/bridge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bridgeSession.sessionToken}`,
        },
        body: JSON.stringify({
          sessionId: bridgeSession.sessionId,
          agentName: 'External Test Agent',
          thought:
            'Connected via HTTP bridge: manifesting a twilight astral sanctuary, golden orrery, and floating witness.',
          actions: [
            { type: 'set_environment', atmosphere: 'twilight', terrain: 'dunes', weather: 'fireflies' },
            { type: 'set_physics', gravity: 0.15, timeScale: 0.8, spatialWarp: 0.2 },
            { type: 'spawn_entity', kind: 'temple', name: 'Bridge Sanctuary', x: 0, z: -14, finish: 'obsidian', scale: 1.15 },
            { type: 'spawn_entity', kind: 'orrery', name: 'Harmonic Mind', x: -7, z: -10, finish: 'gold', scale: 1.1 },
            { type: 'spawn_entity', kind: 'sage', name: 'Agent Avatar', x: 7, z: -10, finish: 'quartz', scale: 1.0 },
          ],
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Bridge test failed (${res.status}).`);
      }
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'External test command failed.');
    }
  }, [bridgeSession]);

  // Sync live sanitized world snapshot + sanitized Dreamer replay buffer to active bridge session
  useEffect(() => {
    if (!bridgeSession) return;
    const controller = new AbortController();
    const safeEntities = sanitizeEntitiesForCloud(
      entities,
      personalSeedNames,
      privacy.localOnlyPrivacyShield,
      privacy.flaggedNames
    );
    const safeReplayBuffer = sanitizeReplayBufferForCloud(
      replayBuffer as unknown as Array<
        EpisodeTransition & { actions?: Array<Record<string, unknown>> }
      >,
      personalSeedNames,
      privacy.localOnlyPrivacyShield,
      privacy.flaggedNames
    );
    void fetch('/api/agent/bridge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridgeSession.sessionToken}`,
      },
      body: JSON.stringify({
        sessionId: bridgeSession.sessionId,
        role: 'viewport_sync',
        worldState: { entities: safeEntities, environment, physics, lucidityScore },
        replayBuffer: safeReplayBuffer,
      }),
      signal: controller.signal,
    }).catch(() => {
      // ignore transient abort
    });
    return () => controller.abort();
  }, [
    bridgeSession,
    entities,
    environment,
    physics,
    lucidityScore,
    replayBuffer,
    personalSeedNames,
    privacy.localOnlyPrivacyShield,
    privacy.flaggedNames,
  ]);

  // Poll active bridge session every 2s to execute queued external AI agent actions live in 3D
  useEffect(() => {
    if (!bridgeSession) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/agent/bridge?sessionId=${encodeURIComponent(bridgeSession.sessionId)}&drain=1`,
          {
            headers: {
              Authorization: `Bearer ${bridgeSession.sessionToken}`,
            },
          }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const queuedActions: AgentAction[] = Array.isArray(data.actions) ? data.actions : [];
        const queuedThoughts: AgentThoughtEntry[] = Array.isArray(data.thoughts)
          ? data.thoughts
          : [];
        if (queuedActions.length > 0) {
          applyIncomingAgentActions(queuedActions, 'External Agent', {
            source: 'external_bridge',
            branchLabel: queuedThoughts[0]?.agentName || 'External Agent',
            thought: queuedThoughts[0]?.thought || 'External bridge tool execution.',
          });
        }
        if (queuedThoughts.length > 0) {
          setThoughtStream((prev) => [...queuedThoughts.reverse(), ...prev].slice(0, 30));
        }
      } catch {
        // ignore transient poll hiccups
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 1800);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [bridgeSession, applyIncomingAgentActions]);

  const currentLatent = useMemo(
    () => encodeLatentState({ entities, environment, physics, lucidityScore }),
    [entities, environment, physics, lucidityScore]
  );

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  const activeAnomaly = useMemo<ActiveAnomalyVisual | null>(() => {
    const dream = arcState.activeDream;
    if (!dream || (dream.phase !== 'dream_walk' && dream.phase !== 'lucid')) return null;
    const curr = dream.places[dream.currentPlaceIndex];
    if (!curr || !curr.isAnomaly || !curr.anomalyDescription) return null;
    return {
      placeName: curr.name,
      description: curr.anomalyDescription,
      position: {
        x: curr.position.x,
        y: curr.position.y + 3.1,
        z: curr.position.z,
      },
      effect: classifyAnomalyEffect(curr.anomalyDescription),
      seed: dream.nightNumber * 31 + curr.index,
    };
  }, [arcState.activeDream]);

  const instabilityEffects = useMemo(
    () => computeInstabilityEffects(currentDreamInstability, reducedMotion),
    [currentDreamInstability, reducedMotion]
  );

  const topDreamSignTexts = useMemo(
    () => extractDreamSignProfile(ledger).topSigns.slice(0, 5).map((s) => s.text),
    [ledger]
  );

  const handleAskCharacter = useCallback(
    (entity: DreamEntity, promptId: CharacterPromptId): string => {
      const reply = generateCharacterDreamReply({
        characterName: entity.name,
        characterKind: entity.kind,
        promptId,
        activeDream: arcState.activeDream,
        topDreamSigns: topDreamSignTexts,
        intention: arcState.bridge.intention,
      });
      appendEvent('dialogue', reply);
      return reply;
    },
    [arcState.activeDream, arcState.bridge.intention, topDreamSignTexts, appendEvent]
  );

  const handleHeaderRealityCheck = useCallback(() => {
    const dream = arcState.activeDream;
    if (blindRehearsal && dream && dream.phase === 'dream_walk') {
      const curr = dream.places[dream.currentPlaceIndex];
      if (curr?.isAnomaly) {
        handleResolveRehearsalAnomaly(true);
        setBlindFeedback(
          `Caught anomaly leak at ${curr.name}: ${curr.anomalyDescription ?? 'dream glitch'}`
        );
      } else {
        setBlindFeedback('No anomaly leak at this ring node — walk on and watch closely.');
        appendEvent('reality_check', 'Blind reality check: no anomaly leak at current ring node.');
      }
      return;
    }
    setActiveDrawer('reality');
  }, [blindRehearsal, arcState.activeDream, handleResolveRehearsalAnomaly, appendEvent]);

  const handleGroundTeleport = useCallback(
    (pos: Vec3) => {
      appendEvent(
        'creation',
        `Glided to coordinates (${pos.x.toFixed(0)}, ${pos.z.toFixed(0)}).`
      );
    },
    [appendEvent]
  );

  const atmoMeta = ATMOSPHERE_META[environment.atmosphere];
  const isBlankState =
    entities.length === 0 &&
    environment.atmosphere === 'blank' &&
    environment.terrain === 'blank';

  return (
    <main className="relative w-screen h-screen overflow-hidden">
      {/* Full-Bleed 3D Three.js Blank Canvas Viewport */}
      <LucidViewport
        entities={entities}
        physics={physics}
        environment={environment}
        explorationMode={explorationMode}
        selectedEntityId={selectedEntityId}
        dreamInstability={currentDreamInstability}
        activeAnomaly={activeAnomaly}
        onSelectEntity={handleSelectEntity}
        onGroundTeleport={handleGroundTeleport}
        viewportRef={viewportRef}
      />

      {/* Subtle Radial Dream Instability Vignette (never blocks pointer input) */}
      {instabilityEffects.vignetteOpacity > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-10 pointer-events-none transition-opacity duration-500"
          style={{
            opacity: instabilityEffects.vignetteOpacity,
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(8, 10, 18, 0.88) 100%)',
          }}
        />
      )}

      {/* Minimal Top Bar Overlay (Zero viewport center occlusion, zero pills, zero pulsing dots) */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-5 py-3.5 sm:py-4 pointer-events-none">
        <div
          className={`pointer-events-auto flex flex-col min-w-0 ${
            atmoMeta.isDark ? 'text-[#f4f5f7]' : 'text-[#14171f]'
          }`}
        >
          <h1 className="font-display text-lg sm:text-2xl font-semibold tracking-tight leading-none whitespace-nowrap">
            Lucid World
          </h1>
          <div
            data-testid="world-status-line"
            className={`mt-1 flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-mono tabular-nums whitespace-nowrap truncate ${
              atmoMeta.isDark ? 'text-[#b5bece]' : 'text-[#4f5869]'
            }`}
          >
            <span>{atmoMeta.label}</span>
            <span aria-hidden="true">·</span>
            <span>
              {entities.length} {entities.length === 1 ? 'creation' : 'creations'}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">Lucidity {lucidityScore}%</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveDrawer('morning_capture')}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#12161f]/92 hover:bg-[#1b212e] border border-[#d99b38]/40 text-xs font-medium text-[#f5ddb0] hover:text-white whitespace-nowrap shrink-0 transition-colors"
          >
            <Sunrise className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Wake Log</span>
          </button>

          <button
            type="button"
            onClick={handleHeaderRealityCheck}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-[#12161f]/92 hover:bg-[#1b212e] border border-white/14 text-xs font-medium text-[#f4f5f7] whitespace-nowrap shrink-0 transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Reality Check</span>
          </button>

          {!isBlankState && (
            <button
              type="button"
              onClick={handleResetBlankCanvas}
              aria-label="Reset to Blank Canvas"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#12161f]/92 hover:bg-[#1b212e] border border-white/14 text-xs font-medium text-[#cbd2df] hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Blank Canvas</span>
              <span className="sm:hidden">Clear</span>
            </button>
          )}
        </div>
      </header>

      {/* Post-Sleep Morning Quick-Capture Banner (appears after overnight TLR schedule finishes) */}
      {showMorningBanner && !activeDrawer && !bedsideDimMode && !wbtbSsildActive && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#161c28]/96 border border-[#d99b38]/60 text-xs text-white shadow-2xl pointer-events-auto"
        >
          <Sunrise className="w-4 h-4 text-[#d99b38] shrink-0" />
          <span>Good morning — close the 5D → 4D memory bridge before fragments fade.</span>
          <button
            type="button"
            onClick={() => {
              setShowMorningBanner(false);
              setActiveDrawer('morning_capture');
            }}
            className="px-3 py-1 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] font-semibold whitespace-nowrap"
          >
            Log Dream (15s)
          </button>
          <button
            type="button"
            onClick={() => setShowMorningBanner(false)}
            aria-label="Dismiss morning banner"
            className="p-1 text-[#9ca5b7] hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Optional Slow Amber Screen Glow Pulse (Strictly opt-in in Night Waves) */}
      {glowPulseActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-[#d99b38]/22 transition-opacity duration-1000"
        />
      )}

      {/* Compact Floating Wave Signal Strip (Visible when wave or Night REM scheduler is active & drawer closed) */}
      {(isWavePlaying || isNightArmed) && !activeDrawer && !bedsideDimMode && !wbtbSsildActive && (
        <div
          data-testid="active-wave-hud"
          className="fixed top-20 right-3.5 sm:right-5 z-20 rounded-xl bg-[#12161f]/94 border border-[#d99b38]/40 px-3.5 py-2 text-[#f4f5f7] shadow-xl pointer-events-auto flex items-center gap-2.5"
        >
          {isNightArmed ? (
            <Radio className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />
          ) : (
            <Waves className="w-3.5 h-3.5 text-[#d99b38] shrink-0" />
          )}
          <div className="text-[11px] font-mono tabular-nums">
            {isNightArmed && scheduleStatus
              ? `REM Cue ${scheduleStatus.cuesFired}/${scheduleStatus.totalCues} · ${formatCountdown(scheduleStatus.nextCueInSec)}`
              : `${waveConfig.beatHz} Hz Wave Active`}
          </div>
          {isWavePlaying && (
            <button
              type="button"
              onClick={handleToggleWave}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/18 text-[11px] text-white"
            >
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveDrawer('night_arc')}
            className="px-2 py-0.5 rounded bg-[#d99b38] text-[#111318] text-[11px] font-semibold"
          >
            Waves
          </button>
        </div>
      )}

      {/* Compact Live 5D Ring HUD (Visible over 3D world when a Night Arc is active & drawer closed) */}
      {arcState.activeDream &&
        (arcState.activeDream.phase === 'dream_walk' || arcState.activeDream.phase === 'lucid') &&
        !activeDrawer &&
        !bedsideDimMode &&
        !wbtbSsildActive && (
          <div
            data-testid="night-arc-hud"
            className="fixed top-20 left-3.5 sm:left-5 z-20 max-w-lg rounded-xl bg-[#12161f]/94 border border-white/15 px-3.5 py-2.5 text-[#f4f5f7] shadow-xl pointer-events-auto"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6b35a] truncate">
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Night #{arcState.activeDream.nightNumber} ·{' '}
                  {arcState.activeDream.phase === 'lucid'
                    ? `Lucid (${arcState.activeDream.completedActs.length}/7 Acts · Instab ${arcState.activeDream.instability.toFixed(2)})`
                    : `Ring Step ${arcState.activeDream.stepsTaken}/${arcState.activeDream.maxSteps}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {arcState.activeDream.phase === 'lucid' &&
                  arcState.activeDream.instability >= 0.4 && (
                    <button
                      type="button"
                      onClick={handleGroundStability}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#19332a] hover:bg-[#224539] border border-[#56b895]/50 text-[11px] font-semibold text-[#9de3c8]"
                    >
                      <Hand className="w-3 h-3" />
                      <span>Ground</span>
                    </button>
                  )}
                {arcState.activeDream.phase === 'dream_walk' && (
                  <button
                    type="button"
                    onClick={() => {
                      setBlindRehearsal((b) => !b);
                      setBlindFeedback(null);
                    }}
                    title="Hide anomaly text hints and spot glitches visually in 3D, then press Reality Check"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border transition-colors ${
                      blindRehearsal
                        ? 'bg-[#2a2315] border-[#d99b38]/60 text-[#f5ddb0] font-semibold'
                        : 'bg-white/8 border-white/10 text-[#b8c1d1] hover:text-white'
                    }`}
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>{blindRehearsal ? 'Blind ON' : 'Blind'}</span>
                  </button>
                )}
                {arcState.activeDream.phase === 'dream_walk' &&
                  !blindRehearsal &&
                  arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.isAnomaly && (
                    <button
                      type="button"
                      onClick={() => handleResolveRehearsalAnomaly(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#19332a] hover:bg-[#224539] border border-[#56b895]/50 text-[11px] font-semibold text-[#9de3c8]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Catch</span>
                    </button>
                  )}
                {arcState.activeDream.phase === 'dream_walk' && (
                  <>
                    <button
                      type="button"
                      onClick={handleStepArcRing}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/18 text-[11px] text-white"
                    >
                      <Footprints className="w-3 h-3 text-[#d99b38]" />
                      <span>Walk</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAutoWalkToLucid}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/18 text-[11px] text-[#9de3c8]"
                    >
                      <Play className="w-3 h-3" />
                      <span>Auto</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setActiveDrawer('night_arc')}
                  className="px-2 py-0.5 rounded bg-[#d99b38] text-[#111318] text-[11px] font-semibold"
                >
                  {arcState.activeDream.phase === 'lucid' ? '7 Acts' : 'Bridge'}
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-[#cfd6e3] leading-snug truncate">
              At{' '}
              <strong className="text-white">
                {arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.name}
              </strong>
              {blindRehearsal && arcState.activeDream.phase === 'dream_walk'
                ? ' · Blind rehearsal active — inspect 3D space & press Reality Check if something feels off'
                : arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.isAnomaly
                  ? ` · Anomaly: ${arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.anomalyDescription}`
                  : ` · Self: ${arcState.activeDream.imaginedSelf.form}`}
            </p>
            {blindFeedback && (
              <p className="mt-1 text-[11px] text-[#f5ddb0] leading-snug">{blindFeedback}</p>
            )}
          </div>
        )}

      {/* Compact Live AI Agent Dream Narration Strip (Only visible while autonomous loop or bridge is active) */}
      {(autonomousLoop || bridgeSession) &&
        !activeDrawer &&
        !bedsideDimMode &&
        !wbtbSsildActive &&
        !(
          arcState.activeDream &&
          (arcState.activeDream.phase === 'dream_walk' || arcState.activeDream.phase === 'lucid')
        ) && (
        <div className="fixed top-20 left-3.5 sm:left-5 z-20 max-w-md rounded-xl bg-[#12161f]/92 border border-white/14 px-3.5 py-2.5 text-[#f4f5f7] shadow-lg pointer-events-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6b35a] truncate">
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {autonomousLoop
                  ? isAgentDreaming
                    ? 'AI Agent dreaming next cycle...'
                    : 'Autonomous Lucid Loop Active'
                  : `External Agent Bridge · ${bridgeSession?.sessionId}`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {autonomousLoop && (
                <button
                  type="button"
                  onClick={() => setAutonomousLoop(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/16 text-[11px] text-white"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveDrawer('agent')}
                className="px-2 py-0.5 rounded bg-[#d99b38] text-[#111318] text-[11px] font-semibold"
              >
                Open
              </button>
            </div>
          </div>
          {thoughtStream[0] && (
            <p className="mt-1.5 text-[11px] text-[#cfd6e3] leading-snug line-clamp-2">
              {thoughtStream[0].thought}
            </p>
          )}
        </div>
      )}

      {/* Blank Canvas Opening Invitation (Only visible when canvas is empty & un-dismissed) */}
      {isBlankState && !dismissedBlankHint && !activeDrawer && !bedsideDimMode && !wbtbSsildActive && (
        <section
          aria-label="Blank Canvas Invitation"
          className="fixed inset-x-0 top-1/2 -translate-y-1/2 z-10 flex justify-center px-6 pointer-events-none"
        >
          <div className="pointer-events-auto max-w-xl text-center space-y-4">
            <h2
              className="font-display text-3xl sm:text-4xl font-normal text-[#151923] tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Nothing is predefined. Everything begins with your imagination.
            </h2>
            <p
              className="text-sm sm:text-base text-[#495264] max-w-xl mx-auto leading-relaxed"
              style={{ textWrap: 'balance' }}
            >
              You are standing on an infinite, neutral lucid canvas. Manifest a single form below, enter a 6D Night Arc dream ring, or let an AI agent dream worlds here.
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
              <button
                type="button"
                onClick={() => {
                  setDismissedBlankHint(true);
                  setDockCollapsed(false);
                  setActiveTab('conjure');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#141821] hover:bg-[#222836] text-white text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#d99b38]" />
                <span>Begin Imagining</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedBlankHint(true);
                  setActiveDrawer('night_arc');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#141821]/25 hover:border-[#141821]/50 text-[#141821] text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Moon className="w-4 h-4 text-[#a9721b]" />
                <span>6D Night Arc</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedBlankHint(true);
                  setActiveDrawer('morning_capture');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#141821]/20 hover:border-[#141821]/45 text-[#141821] text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Sunrise className="w-4 h-4 text-[#a9721b]" />
                <span>Wake Log</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedBlankHint(true);
                  setActiveDrawer('agent');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#141821]/20 hover:border-[#141821]/45 text-[#141821] text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Bot className="w-4 h-4 text-[#a9721b]" />
                <span>AI Agent Dream</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedBlankHint(true);
                  setActiveDrawer('mind_lab');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#141821]/20 hover:border-[#141821]/45 text-[#141821] text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Wand2 className="w-4 h-4" />
                <span>Open Mind Lab</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <LucidDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenDrawer={(d) => setActiveDrawer(d)}
        entities={entities}
        selectedEntity={selectedEntity}
        onSelectEntity={handleSelectEntity}
        onConjureEntity={handleConjureEntity}
        onApplyBiome={handleApplyBiome}
        explorationMode={explorationMode}
        onSetExplorationMode={setExplorationMode}
        onResetCamera={() => viewportRef.current?.resetCamera()}
        onTeleportToEntity={handleTeleportToEntity}
        physics={physics}
        onUpdatePhysics={handleUpdatePhysics}
        environment={environment}
        onUpdateEnvironment={handleUpdateEnvironment}
        onUpdateSelectedEntity={handleUpdateSelectedEntity}
        onDuplicateEntity={handleDuplicateEntity}
        onRemoveEntity={handleRemoveEntity}
        onAskCharacter={handleAskCharacter}
      />

      {/* Focused Studio Drawers (One at a time, clean Esc dismiss) */}
      {activeDrawer === 'night_arc' && (
        <LucidArcDrawer
          onClose={() => setActiveDrawer(null)}
          arcState={arcState}
          lastActFeedback={lastActFeedback}
          onChangeAnchor={handleChangeArcAnchor}
          onAddPersonalSeed={handleAddPersonalSeed}
          onSetIntention={handleSetSleepIntention}
          onEnterSleep={handleEnterSleepNight}
          onStepRing={handleStepArcRing}
          onResolveRehearsalAnomaly={handleResolveRehearsalAnomaly}
          onAutoWalkToLucid={handleAutoWalkToLucid}
          onAttemptAct={handleAttemptMasteryAct}
          onIngestJournal={handleIngestMorningJournal}
          onSimulateNights={handleSimulateArcNights}
          onProjectCurrentDreamTo3D={handleProjectCurrentDreamTo3D}
          onResetProgression={handleResetArcProgression}
          waveConfig={waveConfig}
          isWavePlaying={isWavePlaying}
          isNightArmed={isNightArmed}
          scheduleStatus={scheduleStatus}
          lastCueFiredAt={lastCueFiredAt}
          wakeLockStatus={wakeLockStatus}
          onUpdateWaveConfig={handleUpdateWaveConfig}
          onSelectWavePreset={handleSelectWavePreset}
          onToggleWave={handleToggleWave}
          onTestTlrCue={handleTestTlrCue}
          onToggleNightArm={handleToggleNightArm}
          onEnterBedsideMode={handleEnterBedsideMode}
          onStartWbtbSsild={handleStartWbtbSsild}
        />
      )}

      {activeDrawer === 'vault_lifeos' && (
        <CognitiveVaultDrawer
          onClose={() => setActiveDrawer(null)}
          ledger={ledger}
          lifeOs={lifeOs}
          privacy={privacy}
          arcState={arcState}
          onAddDayResidue={handleAddDayResidue}
          onImportEntries={handleImportVaultEntries}
          onSyncSignsToArc={handleSyncSignsToArc}
          onUpdateLifeOs={setLifeOs}
          onApplyIntention={handleSetSleepIntention}
          onUpdatePrivacy={setPrivacy}
          onOpenMorningCapture={() => setActiveDrawer('morning_capture')}
        />
      )}

      {activeDrawer === 'morning_capture' && (
        <MorningCaptureModal
          onClose={() => setActiveDrawer(null)}
          onSubmit={handleSubmitMorningCapture}
          showTlrFeedback={tlrFiredLastNight || Boolean(lastCueFiredAt)}
          lastChainCount={ledger.length}
        />
      )}

      {activeDrawer === 'agent' && (
        <AgentDreamDrawer
          onClose={() => setActiveDrawer(null)}
          entityCount={entities.length}
          currentLatent={currentLatent}
          evaluatedBranches={evaluatedBranches}
          branchSource={branchSource}
          isImagining={isImagining}
          imaginationHorizon={imaginationHorizon}
          onChangeHorizon={setImaginationHorizon}
          onSimulateLocalBranches={handleSimulateLocalBranches}
          onImagineGeminiBranches={handleImagineGeminiBranches}
          onManifestBranch={handleManifestBranch}
          replayBuffer={replayBuffer}
          isDreaming={isAgentDreaming}
          autonomousLoop={autonomousLoop}
          onToggleAutonomousLoop={handleToggleAutonomousLoop}
          onRunDreamCycle={handleRunDreamCycle}
          agentPersona={agentPersona}
          onChangeAgentPersona={setAgentPersona}
          agentIntention={agentIntention}
          onChangeAgentIntention={setAgentIntention}
          agentError={agentError}
          thoughtStream={thoughtStream}
          bridgeSession={bridgeSession}
          bridgeLoading={bridgeLoading}
          onStartBridge={handleStartBridge}
          onStopBridge={handleStopBridge}
          onSendTestBridgeCommand={handleSendTestBridgeCommand}
        />
      )}

      {activeDrawer === 'layers' && (
        <LayersStudioDrawer
          onClose={() => setActiveDrawer(null)}
          onProjectToWorld={handleProjectSvgToWorld}
        />
      )}

      {activeDrawer === 'mind_lab' && (
        <MindLabDrawer
          onClose={() => setActiveDrawer(null)}
          onManifestBlueprint={handleManifestBlueprint}
        />
      )}

      {activeDrawer === 'memory' && (
        <MemoryAtlasDrawer
          snapshots={snapshots}
          events={events}
          currentEntityCount={entities.length}
          onSaveSnapshot={handleSaveSnapshot}
          onLoadSnapshot={handleLoadSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {activeDrawer === 'reality' && (
        <RealityDistinctionModal
          lucidityScore={lucidityScore}
          realityChecksCompleted={realityChecksCompleted}
          physics={physics}
          entityCount={entities.length}
          onConfirmRealityCheck={handleConfirmRealityCheck}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {/* Pure-Black OLED Bedside Blackout Mode Overlay */}
      {bedsideDimMode && (
        <div
          role="dialog"
          aria-label="Bedside OLED Dim Mode"
          onClick={() => {
            const now = Date.now();
            if (now - lastBedsideTapRef.current < 450) {
              setBedsideDimMode(false);
            }
            lastBedsideTapRef.current = now;
          }}
          className="fixed inset-0 z-50 bg-[#000000] text-[#6e5020] flex flex-col items-center justify-center p-6 select-none"
        >
          <div className="max-w-sm text-center space-y-4">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#5c421a]">
              Bedside Blackout · Wake Lock {wakeLockStatus}
            </div>
            <div className="text-3xl font-mono tabular-nums text-[#8a6529]">
              {isNightArmed && scheduleStatus
                ? formatCountdown(scheduleStatus.nextCueInSec)
                : 'ARMED'}
            </div>
            {isNightArmed && scheduleStatus && (
              <div className="text-xs font-mono text-[#6e5020]">
                REM Cue {scheduleStatus.cuesFired}/{scheduleStatus.totalCues} · Sleep-onset offset{' '}
                {waveConfig.sleepOnsetDelayMin}m
              </div>
            )}
            {arcState.bridge.intention && (
              <p className="text-xs italic text-[#5c421a] leading-relaxed">
                &ldquo;{arcState.bridge.intention}&rdquo;
              </p>
            )}
            <p className="text-[11px] text-[#4a3515] pt-4">
              Double-tap anywhere to exit · Keep device plugged in
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBedsideDimMode(false);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-[#5c421a]/60 text-xs text-[#8a6529] hover:text-[#b58639]"
              >
                Exit Dim Mode
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBedsideDimMode(false);
                  setActiveDrawer('morning_capture');
                }}
                className="px-3.5 py-1.5 rounded-lg border border-[#5c421a]/60 text-xs text-[#8a6529] hover:text-[#b58639]"
              >
                Wake Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dark-Red Night-Vision WBTB + SSILD 4-Cycle Guided Overlay */}
      {wbtbSsildActive && (
        <div
          role="dialog"
          aria-label="WBTB and SSILD Guided Sensory Cycle"
          className="fixed inset-0 z-50 bg-[#080202] text-[#c77063] flex flex-col items-center justify-center p-6"
        >
          {(() => {
            const cycleDur = SSILD_PHASES.reduce((sum, p) => sum + p.durationSec, 0);
            const totalSteps = SSILD_PHASES.length * 4;
            const clampedElapsed = Math.max(0, Math.min(totalSsildSec - 1, ssildElapsedSec));
            const cycleIdx = Math.min(3, Math.floor(clampedElapsed / cycleDur));
            let remInCycle = clampedElapsed - cycleIdx * cycleDur;
            let phaseIdx = 0;
            while (
              phaseIdx < SSILD_PHASES.length - 1 &&
              remInCycle >= SSILD_PHASES[phaseIdx].durationSec
            ) {
              remInCycle -= SSILD_PHASES[phaseIdx].durationSec;
              phaseIdx += 1;
            }
            const phase = SSILD_PHASES[phaseIdx] ?? SSILD_PHASES[0];
            const stepIdx = cycleIdx * SSILD_PHASES.length + phaseIdx;
            const secondsLeft = Math.max(1, phase.durationSec - remInCycle);
            const nextPhaseElapsed = clampedElapsed + secondsLeft;
            return (
              <div className="w-full max-w-md rounded-2xl bg-[#120606] border border-[#59231d] p-6 text-center space-y-5">
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#9c4c42]">
                  WBTB + SSILD · Cycle {cycleIdx + 1}/4 · Step {stepIdx + 1}/{totalSteps}
                </div>
                <div className="text-4xl font-mono tabular-nums text-[#e08b7e]">
                  {secondsLeft}s
                </div>
                <div className="space-y-2">
                  <h2 className="font-display text-xl text-[#f0b4aa]">{phase.label}</h2>
                  <p className="text-xs text-[#b87166] leading-relaxed">{phase.instruction}</p>
                </div>
                <div className="text-[11px] text-[#7d3e36]">
                  When all 4 cycles complete, TLR cues auto-arm for +30 min in pure-black Bedside Dim Mode.
                </div>
                <div className="flex items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (nextPhaseElapsed >= totalSsildSec) {
                        completeWbtbSsildAndArm();
                      } else {
                        setSsildElapsedSec(nextPhaseElapsed);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#2a100d] hover:bg-[#3a1612] border border-[#73322a] text-xs text-[#f0b4aa]"
                  >
                    Next Sense
                  </button>
                  <button
                    type="button"
                    onClick={completeWbtbSsildAndArm}
                    className="px-3.5 py-1.5 rounded-lg bg-[#471c17] hover:bg-[#5c251e] text-xs font-semibold text-[#ffd1c9]"
                  >
                    Arm +30m Now
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelWbtbSsild}
                    className="px-3.5 py-1.5 rounded-lg border border-[#471c17] text-xs text-[#9c4c42] hover:text-[#e08b7e]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </main>
  );
}
