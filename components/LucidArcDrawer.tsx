'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  Compass,
  Download,
  Eye,
  FastForward,
  Footprints,
  GitBranch,
  Heart,
  Info,
  Layers,
  Moon,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Sunrise,
  Waves,
  X,
} from 'lucide-react';
import NightWavePanel from './NightWavePanel';
import type {
  CueScheduleStatus,
  NightSignalConfig,
  WavePresetId,
} from '@/lib/lucid-wave-engine';
import type { WakeLockStatus } from '@/lib/wake-lock';
import {
  computeActSuccessProbability,
  findSeedEmotion,
  formatJournalAsJsonl,
  getBridgeReport,
  MASTERY_ACTS,
  MAX_WEIGHT,
  renderSensoryScene,
  type ArcProgressionState,
  type MasteryActId,
  type MorningJournalInput,
  type VocabKind,
} from '@/lib/lucid-arc-engine';

interface LucidArcDrawerProps {
  onClose: () => void;
  arcState: ArcProgressionState;
  lastActFeedback: { succeeded: boolean; message: string; probability: number } | null;
  onChangeAnchor: (anchor: number) => void;
  onAddPersonalSeed: (kind: VocabKind, text: string, emotion: string | null) => void;
  onSetIntention: (intention: string) => void;
  onEnterSleep: () => void;
  onStepRing: () => void;
  onResolveRehearsalAnomaly: (didRealityCheck: boolean) => void;
  onAutoWalkToLucid: () => void;
  onAttemptAct: (actId: MasteryActId) => void;
  onIngestJournal: (input: MorningJournalInput) => void;
  onSimulateNights: (count: number) => void;
  onProjectCurrentDreamTo3D: () => void;
  onResetProgression: () => void;
  waveConfig: NightSignalConfig;
  isWavePlaying: boolean;
  isNightArmed: boolean;
  scheduleStatus: CueScheduleStatus | null;
  lastCueFiredAt: string | null;
  wakeLockStatus?: WakeLockStatus;
  onUpdateWaveConfig: (patch: Partial<NightSignalConfig>) => void;
  onSelectWavePreset: (presetId: WavePresetId) => void;
  onToggleWave: () => void;
  onTestTlrCue: () => void;
  onToggleNightArm: () => void;
  onEnterBedsideMode?: () => void;
  onStartWbtbSsild?: () => void;
}

type ArcTab = 'evening' | 'waves' | 'journal' | 'vocab' | 'report';

const VOCAB_KIND_LABELS: Record<VocabKind, string> = {
  place: 'Place',
  figure: 'Figure',
  anomaly: 'Anomaly',
  theme: 'Theme',
  physics: 'Physics',
  self: 'Imagined Self',
};

const PHASE_LABELS: Record<string, string> = {
  awake: 'Evening Prep (Awake)',
  sleep: 'Entering Rehearsal',
  dream_walk: 'Sensory Rehearsal (Ring Walk)',
  lucid: 'Lucid — Mastery Unlocked',
  woke_chosen: 'Chosen Waking (Carry Into Sleep)',
  woke_unlucid: 'Loop Completed Unlucid',
  collapsed: 'World Collapsed (Instability ≥ 1.0)',
};

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export default function LucidArcDrawer({
  onClose,
  arcState,
  lastActFeedback,
  onChangeAnchor,
  onAddPersonalSeed,
  onSetIntention,
  onEnterSleep,
  onStepRing,
  onResolveRehearsalAnomaly,
  onAutoWalkToLucid,
  onAttemptAct,
  onIngestJournal,
  onSimulateNights,
  onProjectCurrentDreamTo3D,
  onResetProgression,
  waveConfig,
  isWavePlaying,
  isNightArmed,
  scheduleStatus,
  lastCueFiredAt,
  wakeLockStatus = 'idle',
  onUpdateWaveConfig,
  onSelectWavePreset,
  onToggleWave,
  onTestTlrCue,
  onToggleNightArm,
  onEnterBedsideMode,
  onStartWbtbSsild,
}: LucidArcDrawerProps) {
  const [tab, setTab] = useState<ArcTab>('evening');
  const [vocabFilter, setVocabFilter] = useState<VocabKind | 'all'>('all');

  // Evening Seed & Intention form state
  const [seedKind, setSeedKind] = useState<VocabKind>('place');
  const [seedText, setSeedText] = useState('');
  const [seedEmotion, setSeedEmotion] = useState('');
  const [intentionDraft, setIntentionDraft] = useState(arcState.bridge.intention ?? '');

  // Morning Journal form state
  const [journalText, setJournalText] = useState('');
  const [journalLucid, setJournalLucid] = useState(false);
  const [journalAnomalies, setJournalAnomalies] = useState('');
  const [journalPlaces, setJournalPlaces] = useState('');
  const [journalFigures, setJournalFigures] = useState('');
  const [journalThemes, setJournalThemes] = useState('');
  const [journalEmotion, setJournalEmotion] = useState('');
  const [journalActs, setJournalActs] = useState('');
  const [journalFeedback, setJournalFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dream = arcState.activeDream;
  const isDreamWalking = dream?.phase === 'dream_walk';
  const isLucid = dream?.phase === 'lucid';
  const currentPlace = dream ? dream.places[dream.currentPlaceIndex] : null;

  const liveSensoryCard = useMemo(() => {
    if (!dream || !currentPlace) return null;
    const placeEmotion =
      findSeedEmotion(arcState.vocab, 'place', currentPlace.name) ??
      findSeedEmotion(arcState.vocab, 'theme', dream.theme);
    return renderSensoryScene(
      currentPlace.name,
      dream.physicsRule,
      currentPlace.isAnomaly ? currentPlace.anomalyDescription : null,
      placeEmotion
    );
  }, [dream, currentPlace, arcState.vocab]);

  const liveActProb = useMemo(() => {
    if (!dream) {
      return computeActSuccessProbability(arcState.skill, 0.35, arcState.anchor, 0);
    }
    return computeActSuccessProbability(
      arcState.skill,
      dream.resistanceScore,
      arcState.anchor,
      dream.instability
    );
  }, [arcState.skill, arcState.anchor, dream]);

  const bridgeReport = useMemo(() => getBridgeReport(arcState), [arcState]);

  const visibleVocabEntries = useMemo(() => {
    const kinds: VocabKind[] =
      vocabFilter === 'all'
        ? ['place', 'figure', 'anomaly', 'theme', 'physics', 'self']
        : [vocabFilter];
    return kinds
      .flatMap((k) => arcState.vocab.pools[k])
      .sort(
        (a, b) =>
          (b.isPersonalSeed ? 1 : 0) - (a.isPersonalSeed ? 1 : 0) ||
          b.bornDream - a.bornDream ||
          b.weight - a.weight
      )
      .slice(0, 40);
  }, [arcState.vocab, vocabFilter]);

  const handleSubmitSeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seedText.trim()) return;
    onAddPersonalSeed(seedKind, seedText, seedEmotion.trim() || null);
    setSeedText('');
    setSeedEmotion('');
  };

  const handleSaveIntention = (e: React.FormEvent) => {
    e.preventDefault();
    onSetIntention(intentionDraft);
  };

  const handleSubmitJournal = (e: React.FormEvent) => {
    e.preventDefault();
    const anomalies = splitCsv(journalAnomalies);
    const places = splitCsv(journalPlaces);
    const figures = splitCsv(journalFigures);
    const themes = splitCsv(journalThemes);
    const acts = splitCsv(journalActs);
    if (!journalText.trim() && anomalies.length === 0 && places.length === 0) return;

    const before = arcState.anchor;
    onIngestJournal({
      text: journalText.trim() || 'Morning dream report logged.',
      lucid: journalLucid,
      anomalies,
      places,
      figures,
      themes,
      emotion: journalEmotion.trim() || null,
      acts,
    });

    const expectedAfter = journalLucid
      ? Math.min(0.95, Math.round((before + 0.08) * 1000) / 1000)
      : anomalies.length > 0
        ? Math.max(0.05, Math.round((before - 0.02) * 1000) / 1000)
        : before;

    setJournalFeedback(
      `Journal ingested into 6D generator · Anchor ${before.toFixed(2)} → ${expectedAfter.toFixed(2)}`
    );
    setJournalText('');
    setJournalAnomalies('');
    setJournalPlaces('');
    setJournalFigures('');
    setJournalThemes('');
    setJournalEmotion('');
    setJournalActs('');
  };

  const handleDownloadJournalJsonl = () => {
    const content = formatJournalAsJsonl(arcState.bridge.journal);
    const blob = new Blob([content || ''], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'journal.jsonl';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="The Bridge & 6D Lucid Dream Night Arc"
      className="fixed inset-0 z-40 flex items-center justify-end bg-black/50 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-[#12161f] border border-white/15 text-[#f4f5f7] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-[#d99b38] shrink-0" />
              <h2 className="font-display text-lg font-semibold text-white truncate">
                6D Night Arc &amp; Sleep Bridge
              </h2>
            </div>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Evening Sensory Rehearsal ↔ Real REM Sleep ↔ Morning Journal Feedback
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 6D Night Arc"
            className="p-1.5 rounded-lg text-[#a3acb9] hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-white/10 bg-[#0d1119] overflow-x-auto lucid-scroll">
          {(
            [
              { id: 'evening', label: 'Evening', icon: Compass },
              {
                id: 'waves',
                label: isWavePlaying || isNightArmed ? 'Night Waves (On)' : 'Night Waves',
                icon: Waves,
              },
              {
                id: 'journal',
                label: `Morning (${arcState.bridge.reports})`,
                icon: Sunrise,
              },
              {
                id: 'vocab',
                label: `6D Vocab (${bridgeReport.vocabulary})`,
                icon: GitBranch,
              },
              { id: 'report', label: 'Report', icon: BarChart3 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#d99b38] text-[#111318] font-semibold'
                    : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto lucid-scroll p-5 space-y-5">
          {tab === 'evening' && (
            <>
              {/* EVENING: Personal Seeds + Sleep Intention */}
              <section className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Heart className="w-4 h-4 text-[#d99b38]" />
                    <h3 className="text-xs font-semibold text-white">
                      Evening · Personal Seeds &amp; Sleep Intention
                    </h3>
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-[#b8c1d1]">
                    <span>Anchor {arcState.anchor.toFixed(2)}</span>
                    <span>·</span>
                    <span>Seeds {arcState.bridge.seeds.length}</span>
                    <span>·</span>
                    <span>Skill {Math.round(arcState.skill * 100)}%</span>
                  </div>
                </div>

                {/* Seed Form */}
                <form onSubmit={handleSubmitSeed} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    aria-label="Seed category"
                    value={seedKind}
                    onChange={(e) => setSeedKind(e.target.value as VocabKind)}
                    className="sm:col-span-3 rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d99b38]"
                  >
                    {(Object.keys(VOCAB_KIND_LABELS) as VocabKind[]).map((k) => (
                      <option key={k} value={k}>
                        {VOCAB_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                    placeholder="Real place, person, or dream sign (e.g. my childhood street)"
                    className="sm:col-span-5 rounded-lg bg-[#0f131c] border border-white/12 px-3 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                  />
                  <input
                    type="text"
                    value={seedEmotion}
                    onChange={(e) => setSeedEmotion(e.target.value)}
                    placeholder="Emotion (optional)"
                    className="sm:col-span-2 rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#252e42] hover:bg-[#313c54] border border-white/12 px-2.5 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>Seed</span>
                  </button>
                </form>

                {arcState.bridge.seeds.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[#cfd6e3]">
                    <span className="text-[#8f99ad]">Active life seeds (w≥3.0):</span>
                    {arcState.bridge.seeds.slice(0, 6).map((s) => (
                      <span
                        key={s.id}
                        className="px-2 py-0.5 rounded bg-[#212838] border border-[#d99b38]/30 text-[#f3dfb6]"
                      >
                        {s.kind}: {s.text}
                        {s.emotion ? ` (${s.emotion})` : ''}
                      </span>
                    ))}
                  </div>
                )}

                {/* Intention Form */}
                <form onSubmit={handleSaveIntention} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={intentionDraft}
                    onChange={(e) => setIntentionDraft(e.target.value)}
                    placeholder="Sleep intention line (e.g. when I see a door, I check my hands)"
                    className="flex-1 rounded-lg bg-[#0f131c] border border-white/12 px-3 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-medium text-white whitespace-nowrap"
                  >
                    Set Intention
                  </button>
                </form>

                {arcState.bridge.intention && (
                  <div className="rounded-lg bg-[#1d2332] border border-[#d99b38]/35 px-3 py-2 text-xs text-[#f6dc9f]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#d99b38] mr-2">
                      Carried into sleep
                    </span>
                    <span>&ldquo;{arcState.bridge.intention}&rdquo;</span>
                  </div>
                )}

                {/* Enter Rehearsal CTA */}
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/8">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={onEnterSleep}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold transition-colors"
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>
                        {dream
                          ? `Enter Rehearsal — Night #${arcState.nightNumber + 1}`
                          : 'Enter Sensory Rehearsal (3D)'}
                      </span>
                    </button>

                    {isDreamWalking && (
                      <>
                        <button
                          type="button"
                          onClick={onStepRing}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#232b3d] hover:bg-[#2d364c] border border-white/12 text-xs font-medium text-white"
                        >
                          <Footprints className="w-3.5 h-3.5 text-[#d99b38]" />
                          <span>Walk On</span>
                        </button>
                        <button
                          type="button"
                          onClick={onAutoWalkToLucid}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#232b3d] hover:bg-[#2d364c] border border-white/12 text-xs font-medium text-white"
                        >
                          <Play className="w-3.5 h-3.5 text-[#88dfc0]" />
                          <span>Auto-Walk</span>
                        </button>
                      </>
                    )}
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] text-[#9ca5b7]">
                    <span>Anchor</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={arcState.anchor}
                      onChange={(e) => onChangeAnchor(parseFloat(e.target.value))}
                      className="w-20 accent-[#d99b38] cursor-pointer"
                    />
                  </label>
                </div>
              </section>

              {/* SENSORY FIRST-PERSON REHEARSAL CUE CARD */}
              {dream && liveSensoryCard && (
                <section
                  data-testid="sensory-scene-card"
                  className="rounded-xl bg-[#151a26] border border-white/12 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-[11px] font-mono text-[#d99b38]">
                        Night #{dream.nightNumber} · Step {dream.stepsTaken}/{dream.maxSteps} ·{' '}
                        {PHASE_LABELS[dream.phase]}
                      </div>
                      <h3 className="text-sm font-semibold text-white mt-0.5">
                        You are in: {liveSensoryCard.place}
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#a3acb9]">
                      Self: <strong className="text-white">{dream.imaginedSelf.form}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">sight</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.sight}</span>
                    </div>
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">sound</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.sound}</span>
                    </div>
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">touch</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.touch}</span>
                    </div>
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">balance</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.balance}</span>
                    </div>
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">feeling</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.feeling}</span>
                    </div>
                    <div className="rounded-lg bg-[#0f131c] border border-white/8 px-3 py-2">
                      <span className="text-[#8f99ad] block text-[10px] uppercase">physics</span>
                      <span className="text-[#e6ebf5] font-sans">{liveSensoryCard.physics}</span>
                    </div>
                  </div>

                  {/* Dreamer-Steered Reality Check Prompt when at an Anomaly */}
                  {liveSensoryCard.anomaly && isDreamWalking && (
                    <div className="rounded-lg bg-[#2a2012] border border-[#d99b38]/60 p-3 space-y-2.5">
                      <div className="flex items-start gap-2 text-xs text-[#fde1a3]">
                        <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-white">
                            Anomaly leak here: {liveSensoryCard.anomaly}
                          </div>
                          <p className="text-[11px] text-[#e7cf9a] mt-0.5">
                            The generator leaks here. In evening rehearsal, you choose whether to catch it.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onResolveRehearsalAnomaly(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reality Check — Catch Anomaly</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveRehearsalAnomaly(false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-[#d6dce8]"
                        >
                          <span>Walk Past (Miss Sign)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {isLucid && (
                    <div className="rounded-lg bg-[#172c25] border border-[#56b895]/45 px-3.5 py-2.5 text-xs text-[#b7f0da]">
                      <div className="font-semibold text-white">
                        REALISATION (Step {dream.lucidAtStep}): This is my dream.
                      </div>
                      <p className="mt-0.5 text-[#a7e6ce]">
                        Awareness + control — mastery is yours to take. Direct the 6D generator below.
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* 7 MASTERY ACTS */}
              {dream && (
                <section className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#d99b38]" />
                      <h3 className="text-xs font-semibold text-white">
                        7 Mastery Acts ({dream.completedActs.length}/7)
                      </h3>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                      <span className="text-[#9de3c8]">p = {Math.round(liveActProb * 100)}%</span>
                      <span className="text-[#d99b38]">
                        Res {dream.resistanceScore.toFixed(2)}
                      </span>
                      <span
                        className={
                          dream.instability >= 0.7 ? 'text-[#f87171]' : 'text-[#93c5fd]'
                        }
                      >
                        Instab {dream.instability.toFixed(2)}/1.0
                      </span>
                    </div>
                  </div>

                  {lastActFeedback && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs border ${
                        lastActFeedback.succeeded
                          ? 'bg-[#172b24] border-[#56b895]/40 text-[#b7f0da]'
                          : 'bg-[#311a20] border-[#ef4444]/40 text-[#fecaca]'
                      }`}
                    >
                      {lastActFeedback.message}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MASTERY_ACTS.map((act, idx) => {
                      const done = dream.completedActs.includes(act.id);
                      const isWake = act.id === 'choose_wake';
                      return (
                        <button
                          key={act.id}
                          type="button"
                          disabled={!isLucid}
                          onClick={() => onAttemptAct(act.id)}
                          className={`flex flex-col items-start gap-1 rounded-lg px-3 py-2 border text-left transition-colors ${
                            !isLucid
                              ? 'bg-[#131722] border-white/6 text-[#687285] cursor-not-allowed'
                              : done
                                ? 'bg-[#1a2c26] border-[#56b895]/45 text-white hover:bg-[#203830]'
                                : isWake
                                  ? 'bg-[#2a2315] border-[#d99b38]/60 text-white hover:bg-[#352c1b]'
                                  : 'bg-[#1d2433] border-white/12 text-white hover:border-[#d99b38]/60 hover:bg-[#232b3d]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold flex items-center gap-1.5">
                              {isWake ? (
                                <Sun className="w-3.5 h-3.5 text-[#d99b38]" />
                              ) : (
                                <span className="font-mono text-[10px] text-[#d99b38]">
                                  0{idx + 1}
                                </span>
                              )}
                              <span>{act.label}</span>
                            </span>
                            {done && <Check className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />}
                          </div>
                          <span className="text-[11px] text-[#9ca5b7] leading-snug">
                            {act.shortDesc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4D Ring Loop Map + Nested Layers */}
              {dream && (
                <section className="rounded-xl bg-[#141924] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Layers className="w-3.5 h-3.5 text-[#d99b38]" />
                      <span>4D Ring Loop ({dream.places.length} Places) · Figure: {dream.figure}</span>
                    </div>
                    <span className="text-[11px] text-[#9ca5b7] truncate max-w-[220px]">
                      Theme: {dream.theme}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {dream.places.map((place) => {
                      const isCurrent = place.index === dream.currentPlaceIndex;
                      const showExit = place.isExit && (isLucid || dream.phase === 'woke_chosen');
                      return (
                        <div
                          key={`${dream.nightNumber}-p-${place.index}`}
                          className={`rounded-lg px-2.5 py-2 border text-left ${
                            isCurrent
                              ? 'bg-[#2a2315] border-[#d99b38] text-white'
                              : place.visited
                                ? 'bg-[#1c2333] border-white/14 text-[#dce2ed]'
                                : 'bg-[#131823] border-white/8 text-[#9ca5b7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold truncate">
                              {place.index + 1}. {place.name}
                            </span>
                            {isCurrent && <Eye className="w-3 h-3 text-[#d99b38] shrink-0" />}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px]">
                            <span className="truncate text-[#8f99ad]">
                              {showExit
                                ? 'Hidden Exit Revealed'
                                : place.isAnomaly
                                  ? 'Anomaly Leak'
                                  : place.isInvented
                                    ? 'Seed / Invented'
                                    : 'Ring Node'}
                            </span>
                            {place.isAnomaly && (
                              <AlertTriangle className="w-3 h-3 text-[#f59e0b] shrink-0" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'waves' && (
            <NightWavePanel
              config={waveConfig}
              intention={arcState.bridge.intention}
              isWavePlaying={isWavePlaying}
              isNightArmed={isNightArmed}
              scheduleStatus={scheduleStatus}
              lastCueFiredAt={lastCueFiredAt}
              wakeLockStatus={wakeLockStatus}
              onUpdateConfig={onUpdateWaveConfig}
              onSelectPreset={onSelectWavePreset}
              onToggleWave={onToggleWave}
              onTestTlrCue={onTestTlrCue}
              onToggleNightArm={onToggleNightArm}
              onEnterBedsideMode={onEnterBedsideMode}
              onStartWbtbSsild={onStartWbtbSsild}
            />
          )}

          {tab === 'journal' && (
            <>
              {/* MORNING: Dream Journal Ingestion */}
              <section className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Sunrise className="w-4 h-4 text-[#d99b38]" />
                    <h3 className="text-xs font-semibold text-white">
                      Morning · Ingest Real Dream Report
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#9ca5b7]">
                    Real signs → 6D generator (w=3.0)
                  </span>
                </div>

                <form onSubmit={handleSubmitJournal} className="space-y-3">
                  <textarea
                    rows={3}
                    value={journalText}
                    onChange={(e) => setJournalText(e.target.value)}
                    placeholder="Write what happened in your real dream before it fades..."
                    className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                  />

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setJournalLucid(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        journalLucid
                          ? 'bg-[#193028] border-[#56b895] text-[#a7f3d0] font-semibold'
                          : 'bg-[#121723] border-white/10 text-[#9ca5b7] hover:text-white'
                      }`}
                    >
                      I Became Lucid (+0.08 Anchor)
                    </button>
                    <button
                      type="button"
                      onClick={() => setJournalLucid(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        !journalLucid
                          ? 'bg-[#2a2117] border-[#d99b38] text-[#fde1a3] font-semibold'
                          : 'bg-[#121723] border-white/10 text-[#9ca5b7] hover:text-white'
                      }`}
                    >
                      Non-Lucid (−0.02 if Anomalies Missed)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">
                        Real dream signs / anomalies (comma-separated)
                      </span>
                      <input
                        type="text"
                        value={journalAnomalies}
                        onChange={(e) => setJournalAnomalies(e.target.value)}
                        placeholder="clock melted, door looped back"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">
                        Real places from the dream
                      </span>
                      <input
                        type="text"
                        value={journalPlaces}
                        onChange={(e) => setJournalPlaces(e.target.value)}
                        placeholder="old school, rooftop garden"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">Real figures / people</span>
                      <input
                        type="text"
                        value={journalFigures}
                        onChange={(e) => setJournalFigures(e.target.value)}
                        placeholder="my grandmother, old friend"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">Dominant emotion</span>
                      <input
                        type="text"
                        value={journalEmotion}
                        onChange={(e) => setJournalEmotion(e.target.value)}
                        placeholder="nostalgia, wonder, urgency"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">Themes (optional)</span>
                      <input
                        type="text"
                        value={journalThemes}
                        onChange={(e) => setJournalThemes(e.target.value)}
                        placeholder="searching for an exit"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9ca5b7]">
                        Lucid acts performed (if lucid)
                      </span>
                      <input
                        type="text"
                        value={journalActs}
                        onChange={(e) => setJournalActs(e.target.value)}
                        placeholder="stabilise, fly, summon door"
                        className="w-full rounded-lg bg-[#0f131c] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#6f798c] focus:outline-none focus:border-[#d99b38]"
                      />
                    </label>
                  </div>

                  {journalFeedback && (
                    <div className="rounded-lg bg-[#172b24] border border-[#56b895]/40 px-3 py-2 text-xs text-[#b7f0da]">
                      {journalFeedback}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Ingest Morning Report Into Generator</span>
                    </button>

                    {arcState.bridge.journal.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadJournalJsonl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-[#e3e8f2]"
                      >
                        <Download className="w-3.5 h-3.5 text-[#d99b38]" />
                        <span>Export journal.jsonl</span>
                      </button>
                    )}
                  </div>
                </form>
              </section>

              {/* Morning Journal Log */}
              <section className="rounded-xl bg-[#141924] border border-white/10 p-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-white">
                  Ingested Morning Reports ({arcState.bridge.journal.length})
                </h3>
                {arcState.bridge.journal.length === 0 ? (
                  <p className="text-xs text-[#9ca5b7]">
                    No morning reports logged yet. After real sleep, record your dream above so tonight&apos;s signs weave directly into tomorrow evening&apos;s rehearsal.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto lucid-scroll pr-1">
                    {arcState.bridge.journal.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg bg-[#1a202e] border border-white/8 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-semibold ${
                              entry.lucid ? 'text-[#6ee7b7]' : 'text-[#f6d390]'
                            }`}
                          >
                            {entry.lucid ? 'Lucid Real Dream' : 'Non-Lucid Real Dream'}
                            {entry.emotion ? ` · ${entry.emotion}` : ''}
                          </span>
                          <span className="font-mono text-[#9ca5b7]">
                            Anchor {entry.anchorBefore.toFixed(2)} → {entry.anchorAfter.toFixed(2)}
                          </span>
                        </div>
                        <p className="text-xs text-[#dde3ef] leading-relaxed">{entry.text}</p>
                        {(entry.anomalies.length > 0 ||
                          entry.places.length > 0 ||
                          entry.figures.length > 0) && (
                          <div className="text-[10px] font-mono text-[#d99b38]">
                            {[
                              entry.anomalies.length
                                ? `Anomalies: ${entry.anomalies.join(', ')}`
                                : null,
                              entry.places.length ? `Places: ${entry.places.join(', ')}` : null,
                              entry.figures.length ? `Figures: ${entry.figures.join(', ')}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'vocab' && (
            <>
              {/* Across-Nights Simulator */}
              <section className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    Across-Nights 6D Generator Evolution (No Pruning)
                  </h3>
                  <p className="text-[11px] text-[#9ca5b7] mt-0.5">
                    Personal seeds enter at weight 3.0; nightly inventions add lineage; lucid elements gain weight (cap {MAX_WEIGHT.toFixed(1)}).
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onSimulateNights(1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232b3d] hover:bg-[#2d364c] border border-white/12 text-xs font-medium text-white"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>+1 Night</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateNights(10)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232b3d] hover:bg-[#2d364c] border border-white/12 text-xs font-medium text-white"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>+10 Nights</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateNights(50)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>+50 Nights</span>
                  </button>
                  {dream && (
                    <button
                      type="button"
                      onClick={onProjectCurrentDreamTo3D}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-medium text-white"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#9de3c8]" />
                      <span>Project Night #{dream.nightNumber} in 3D</span>
                    </button>
                  )}
                </div>

                {/* Milestones */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    {
                      label: 'First Lucid',
                      value: arcState.milestones.firstLucidNight
                        ? `Night #${arcState.milestones.firstLucidNight}`
                        : 'Pending',
                    },
                    {
                      label: 'Whole-Invented',
                      value: arcState.milestones.firstWholeInventedNight
                        ? `Night #${arcState.milestones.firstWholeInventedNight}`
                        : 'Pending',
                    },
                    {
                      label: 'Full Mastery (7/7)',
                      value: arcState.milestones.firstFullMasteryNight
                        ? `Night #${arcState.milestones.firstFullMasteryNight}`
                        : 'Pending',
                    },
                    {
                      label: 'Whole Arc (+Self)',
                      value: arcState.milestones.firstWholeArcNight
                        ? `Night #${arcState.milestones.firstWholeArcNight}`
                        : 'Pending',
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-lg bg-[#121621] border border-white/8 px-3 py-2"
                    >
                      <div className="text-[10px] text-[#8f99ad]">{m.label}</div>
                      <div className="text-xs font-mono font-semibold text-[#e6b35a] mt-0.5">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Vocabulary Pool Filter & Lineage List */}
              <section className="rounded-xl bg-[#141924] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-semibold text-white">
                    Non-Pruning Vocabulary ({bridgeReport.vocabulary} total ·{' '}
                    {arcState.bridge.seeds.length} personal seeds)
                  </h3>
                  <button
                    type="button"
                    onClick={onResetProgression}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/14 text-[11px] text-[#cbd2df]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Bridge</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setVocabFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                      vocabFilter === 'all'
                        ? 'bg-[#d99b38] text-[#111318] font-semibold'
                        : 'bg-white/8 text-[#cbd2df]'
                    }`}
                  >
                    All ({bridgeReport.vocabulary})
                  </button>
                  {(Object.keys(VOCAB_KIND_LABELS) as VocabKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setVocabFilter(k)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                        vocabFilter === k
                          ? 'bg-[#d99b38] text-[#111318] font-semibold'
                          : 'bg-white/8 text-[#cbd2df]'
                      }`}
                    >
                      {VOCAB_KIND_LABELS[k]} ({arcState.vocab.pools[k].length})
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto lucid-scroll pr-1">
                  {visibleVocabEntries.map((entry) => (
                    <div
                      key={`${entry.kind}-${entry.name}`}
                      className={`rounded-lg px-3 py-2 flex items-start justify-between gap-3 border ${
                        entry.isPersonalSeed
                          ? 'bg-[#231f16] border-[#d99b38]/40'
                          : 'bg-[#1a202e] border-white/8'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">
                          {entry.name}
                        </div>
                        <div className="text-[10px] text-[#9aa4b8] mt-0.5 truncate">
                          {entry.kind.toUpperCase()} ·{' '}
                          {entry.isPersonalSeed
                            ? `Personal Memory Seed${entry.emotion ? ` · ${entry.emotion}` : ''}`
                            : entry.isOriginal
                              ? 'Original Seed'
                              : `Born Night #${entry.bornDream} from ${entry.parents.join(' × ')}`}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                        <div className="text-[#d99b38]">w={entry.weight.toFixed(2)}</div>
                        <div className="text-[10px] text-[#8f99ad]">{entry.uses} uses</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === 'report' && (
            <>
              {/* Bridge Feedback Report */}
              <section
                data-testid="bridge-report-panel"
                className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#d99b38]" />
                    <h3 className="text-xs font-semibold text-white">
                      Bridge Feedback Report (Persisted Locally)
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#9de3c8]">
                    Auto-saved across sessions
                  </span>
                </div>

                <div className="rounded-lg bg-[#121621] border border-white/8 px-3 py-2 text-xs">
                  <span className="text-[#8f99ad] mr-2">Intention:</span>
                  <span className="text-white">
                    {bridgeReport.intention || 'Not set yet — add one in Evening & Rehearsal'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { label: 'Anchor', value: bridgeReport.anchor.toFixed(3) },
                    { label: 'Control Skill', value: bridgeReport.skill.toFixed(3) },
                    { label: 'Nights Rehearsed', value: String(bridgeReport.nightsRehearsed) },
                    { label: 'Morning Reports', value: String(bridgeReport.reports) },
                    { label: 'Real Lucid Reports', value: String(bridgeReport.lucidReports) },
                    { label: 'Personal Seeds', value: String(bridgeReport.personalSeeds) },
                    { label: 'Caught Anomalies', value: String(bridgeReport.caughtAnomalies) },
                    { label: 'Missed Anomalies', value: String(bridgeReport.missedAnomalies) },
                    { label: 'Total Vocabulary', value: String(bridgeReport.vocabulary) },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg bg-[#121621] border border-white/8 px-3 py-2"
                    >
                      <div className="text-[10px] text-[#8f99ad]">{stat.label}</div>
                      <div className="text-sm font-mono font-semibold text-[#e6b35a] mt-0.5 tabular-nums">
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Memory Bridge */}
              {arcState.memories.length > 0 && (
                <section className="rounded-xl bg-[#141924] border border-white/10 p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-white">
                    Rehearsal Memory Bridge ({arcState.memories.length})
                  </h3>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto lucid-scroll pr-1">
                    {arcState.memories.slice(0, 12).map((mem) => (
                      <div
                        key={`mem-${mem.nightNumber}`}
                        className="rounded-lg bg-[#1a202e] border border-white/8 px-3 py-2 text-[11px] text-[#cfd6e3]"
                      >
                        <span className="font-semibold text-white mr-1.5">
                          Night #{mem.nightNumber}
                        </span>
                        <span>{mem.summary}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Honest Labels & The Hard Gap */}
              <section className="rounded-xl bg-[#141924] border border-[#d99b38]/35 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#e6b35a]">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>Honest Labels — Software Rehearsal ↔ Real Sleep</span>
                </div>
                <p className="text-xs text-[#cfd6e3] leading-relaxed">
                  <strong>EVENING:</strong> Seed real places, people, and emotions at high weight, set one sleep intention, and walk the first-person sensory rehearsal in 3D.
                </p>
                <p className="text-xs text-[#cfd6e3] leading-relaxed">
                  <strong>NIGHT (The Hard Gap):</strong> Your real sleep — REM and conscious awareness — is crossed by <em>you</em>, not by code. Simulated ≠ real.
                </p>
                <p className="text-xs text-[#9ca5b7] leading-relaxed">
                  <strong>MORNING:</strong> Ingest your real dream journal before it fades so real anomalies become generator leaks and your anchor tracks real lucidity (+0.08 lucid, −0.02 missed anomaly).
                </p>
                <div className="flex items-center gap-2 pt-1 text-[11px] text-[#9ca5b7]">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#d99b38] shrink-0" />
                  <span>
                    p = clamp(skill − 0.45·resistance + 0.10·anchor − 0.20·instability, 0.05, 0.97)
                  </span>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
