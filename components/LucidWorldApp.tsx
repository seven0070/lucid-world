'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Eye, Footprints, Moon, Pause, Play, Radio, RotateCcw, Sparkles, Wand2, Waves } from 'lucide-react';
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
  DEFAULT_NIGHT_SIGNAL_CONFIG,
  evaluateCueSchedule,
  formatCountdown,
  WAVE_PRESETS,
  type CueScheduleStatus,
  type NightSignalConfig,
  type WavePresetId,
} from '@/lib/lucid-wave-engine';
import { LucidWaveSynth } from '@/lib/web-audio-waves';
import dynamic from 'next/dynamic';
import type { LucidViewportHandle } from './LucidViewport';
import LucidDock from './LucidDock';
import LucidArcDrawer from './LucidArcDrawer';
import AgentDreamDrawer, { type AgentBridgeSessionInfo } from './AgentDreamDrawer';
import MindLabDrawer from './MindLabDrawer';
import MemoryAtlasDrawer from './MemoryAtlasDrawer';
import RealityDistinctionModal from './RealityDistinctionModal';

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

  const waveSynthRef = useRef<LucidWaveSynth | null>(null);
  const nightArmStartRef = useRef<number | null>(null);
  const firedCueCountRef = useRef<number>(0);

  const viewportRef = useRef<LucidViewportHandle | null>(null);
  const driftCountRef = useRef(0);
  const cycleCountRef = useRef(0);
  const imagineSeedRef = useRef(0);
  const replayStepRef = useRef(0);
  const agentBusyRef = useRef(false);
  const worldStateRef = useRef<AgentWorldStateSnapshot>({
    entities: [],
    environment: INITIAL_ENVIRONMENT,
    physics: INITIAL_PHYSICS,
    lucidityScore: 88,
  });

  // Check ?autostart=1 and load saved memory snapshots + Sleep Bridge state from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const shouldAutostart = params.get('autostart') === '1';
    let restored: DreamSnapshot[] | null = null;
    let restoredBridge: ArcProgressionState | null = null;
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
    queueMicrotask(() => {
      if (!active) return;
      if (shouldAutostart) setDismissedBlankHint(true);
      if (restored) setSnapshots(restored);
      if (restoredBridge) setArcState(restoredBridge);
      setBridgeHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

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

  // --- Night-Phase Wave Signalling & TLR Chime Controls ---
  const getWaveSynth = useCallback(() => {
    if (!waveSynthRef.current) {
      waveSynthRef.current = new LucidWaveSynth();
    }
    return waveSynthRef.current;
  }, []);

  useEffect(() => {
    return () => {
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

  const handleToggleNightArm = useCallback(() => {
    if (isNightArmed) {
      setIsNightArmed(false);
      nightArmStartRef.current = null;
      firedCueCountRef.current = 0;
      setScheduleStatus(null);
      appendEvent('reality_check', 'Disarmed Night REM-window wave scheduler.');
      return;
    }
    // Ensure AudioContext is unlocked on user click
    getWaveSynth();
    nightArmStartRef.current = Date.now();
    firedCueCountRef.current = 0;
    setIsNightArmed(true);
    setScheduleStatus(
      evaluateCueSchedule(
        0,
        waveConfig.firstCueDelayMin,
        waveConfig.cueIntervalMin,
        waveConfig.cueCount
      )
    );
    appendEvent(
      'reality_check',
      `Armed Night REM signal scheduler (${waveConfig.cueCount} TLR cues starting in ${waveConfig.firstCueDelayMin}m).`
    );
  }, [
    isNightArmed,
    getWaveSynth,
    waveConfig.firstCueDelayMin,
    waveConfig.cueIntervalMin,
    waveConfig.cueCount,
    appendEvent,
  ]);

  // Live 1-second tick for Night REM-window TLR signal scheduler
  useEffect(() => {
    if (!isNightArmed) return;
    const timer = window.setInterval(() => {
      if (!nightArmStartRef.current) return;
      const elapsedSec = (Date.now() - nightArmStartRef.current) / 1000;
      const status = evaluateCueSchedule(
        elapsedSec,
        waveConfig.firstCueDelayMin,
        waveConfig.cueIntervalMin,
        waveConfig.cueCount
      );
      setScheduleStatus(status);

      if (status.cuesFired > firedCueCountRef.current) {
        firedCueCountRef.current = status.cuesFired;
        triggerTlrSignalPulse(`Night REM Cue ${status.cuesFired}/${status.totalCues}`);
      }
      if (status.completed) {
        setIsNightArmed(false);
        nightArmStartRef.current = null;
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    isNightArmed,
    waveConfig.firstCueDelayMin,
    waveConfig.cueIntervalMin,
    waveConfig.cueCount,
    triggerTlrSignalPulse,
  ]);

  // --- 6D Lucid Dream Night Arc Handlers (Live 3D Ring Projection) ---
  const applyProjected5DRing = useCallback(
    (dream: DreamWorld5D) => {
      const proj = projectDreamRingTo3D(dream);
      setEntities(proj.entities);
      setEnvironment(proj.environment);
      setPhysics(proj.physics);
      setSelectedEntityId(null);
      setDismissedBlankHint(true);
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
  }, [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent]);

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
  }, [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent]);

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
    [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent]
  );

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
    [arcState, applyProjected5DRing, applyBlankWakeReset, appendEvent]
  );

  const handleIngestMorningJournal = useCallback(
    (input: MorningJournalInput) => {
      const { nextState, entry } = ingestMorningJournal(arcState, input);
      setArcState(nextState);
      appendEvent(
        'reality_check',
        `Morning journal ingested (${entry.lucid ? 'Lucid' : 'Non-lucid'}): anchor ${entry.anchorBefore.toFixed(2)} → ${entry.anchorAfter.toFixed(2)}.`
      );
    },
    [arcState, appendEvent]
  );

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

  const handleImagineGeminiBranches = useCallback(async () => {
    if (isImagining) return;
    setIsImagining(true);
    setAgentError(null);
    try {
      const res = await fetch('/api/agent/imagine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: agentPersona,
          intention: agentIntention,
          horizonSteps: imaginationHorizon,
          worldState: worldStateRef.current,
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
  }, [isImagining, agentPersona, agentIntention, imaginationHorizon]);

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
    },
    [applyIncomingAgentActions, branchSource]
  );

  const handleRunDreamCycle = useCallback(
    async (personaInput: string, intentionInput: string) => {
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
            persona: personaInput,
            intention: intentionInput,
            cycleNumber: cycleCountRef.current,
            worldState: worldStateRef.current,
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
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to complete AI dream cycle.';
        setAgentError(message);
        setAutonomousLoop(false);
      } finally {
        agentBusyRef.current = false;
        setIsAgentDreaming(false);
      }
    },
    [applyIncomingAgentActions]
  );

  // Autonomous Lucid Dream Loop: periodically perceives & expands the 3D world
  useEffect(() => {
    if (!autonomousLoop) return;
    const timer = window.setInterval(() => {
      if (!agentBusyRef.current) {
        void handleRunDreamCycle(agentPersona, agentIntention);
      }
    }, 12000);
    return () => window.clearInterval(timer);
  }, [autonomousLoop, agentPersona, agentIntention, handleRunDreamCycle]);

  const handleToggleAutonomousLoop = useCallback(() => {
    setAutonomousLoop((prev) => {
      const next = !prev;
      if (next && !agentBusyRef.current) {
        void handleRunDreamCycle(agentPersona, agentIntention);
      }
      return next;
    });
  }, [agentPersona, agentIntention, handleRunDreamCycle]);

  const handleStartBridge = useCallback(async () => {
    setBridgeLoading(true);
    setAgentError(null);
    try {
      const res = await fetch('/api/agent/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worldState: worldStateRef.current }),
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
  }, [appendEvent]);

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

  // Sync live world snapshot + Dreamer replay buffer to active bridge session
  useEffect(() => {
    if (!bridgeSession) return;
    const controller = new AbortController();
    void fetch('/api/agent/bridge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridgeSession.sessionToken}`,
      },
      body: JSON.stringify({
        sessionId: bridgeSession.sessionId,
        role: 'viewport_sync',
        worldState: { entities, environment, physics, lucidityScore },
        replayBuffer,
      }),
      signal: controller.signal,
    }).catch(() => {
      // ignore transient abort
    });
    return () => controller.abort();
  }, [bridgeSession, entities, environment, physics, lucidityScore, replayBuffer]);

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
        onSelectEntity={handleSelectEntity}
        onGroundTeleport={(pos) =>
          appendEvent(
            'creation',
            `Glided to coordinates (${pos.x.toFixed(0)}, ${pos.z.toFixed(0)}).`
          )
        }
        viewportRef={viewportRef}
      />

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
            onClick={() => setActiveDrawer('reality')}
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

      {/* Optional Slow Amber Screen Glow Pulse (Strictly opt-in in Night Waves) */}
      {glowPulseActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-[#d99b38]/22 transition-opacity duration-1000"
        />
      )}

      {/* Compact Floating Wave Signal Strip (Visible when wave or Night REM scheduler is active & drawer closed) */}
      {(isWavePlaying || isNightArmed) && !activeDrawer && (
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
        !activeDrawer && (
          <div
            data-testid="night-arc-hud"
            className="fixed top-20 left-3.5 sm:left-5 z-20 max-w-md rounded-xl bg-[#12161f]/94 border border-white/15 px-3.5 py-2.5 text-[#f4f5f7] shadow-xl pointer-events-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6b35a] truncate">
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Night #{arcState.activeDream.nightNumber} ·{' '}
                  {arcState.activeDream.phase === 'lucid'
                    ? `Lucid (${arcState.activeDream.completedActs.length}/7 Acts)`
                    : `Ring Step ${arcState.activeDream.stepsTaken}/${arcState.activeDream.maxSteps}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {arcState.activeDream.phase === 'dream_walk' &&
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
              {arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.isAnomaly
                ? ` · Anomaly: ${arcState.activeDream.places[arcState.activeDream.currentPlaceIndex]?.anomalyDescription}`
                : ` · Self: ${arcState.activeDream.imaginedSelf.form}`}
            </p>
          </div>
        )}

      {/* Compact Live AI Agent Dream Narration Strip (Only visible while autonomous loop or bridge is active) */}
      {(autonomousLoop || bridgeSession) &&
        !activeDrawer &&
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
      {isBlankState && !dismissedBlankHint && !activeDrawer && (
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
          onUpdateWaveConfig={handleUpdateWaveConfig}
          onSelectWavePreset={handleSelectWavePreset}
          onToggleWave={handleToggleWave}
          onTestTlrCue={handleTestTlrCue}
          onToggleNightArm={handleToggleNightArm}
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
    </main>
  );
}
