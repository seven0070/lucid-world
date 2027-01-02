'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  FileText,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ArcProgressionState } from '@/lib/lucid-arc-engine';
import {
  exportLedgerAsJsonl,
  exportLedgerAsObsidianMarkdown,
  extractDreamSignProfile,
  parseImportedMemories,
  redactTextForCloud,
  verifyLedgerChain,
  type NeuroLedgerEntry,
  type NewLedgerEntryInput,
  type PrivacySettings,
} from '@/lib/neuro-ledger';
import {
  buildNightlyIntention,
  computeLucidityHillClimb,
  exportLifeOsPulseState,
  parseTelosMarkdown,
  type LifeOsGoal,
  type LifeOsState,
  type WakingVerificationItem,
} from '@/lib/lifeos-intent';

interface CognitiveVaultDrawerProps {
  onClose: () => void;
  ledger: NeuroLedgerEntry[];
  lifeOs: LifeOsState;
  privacy: PrivacySettings;
  arcState: ArcProgressionState;
  onAddDayResidue: (title: string, content: string, emotion: string | null) => void;
  onImportEntries: (drafts: NewLedgerEntryInput[], verifiedChain: NeuroLedgerEntry[] | null) => void;
  onSyncSignsToArc: () => void;
  onUpdateLifeOs: (next: LifeOsState) => void;
  onApplyIntention: (phrase: string) => void;
  onUpdatePrivacy: (next: PrivacySettings) => void;
  onOpenMorningCapture: () => void;
}

type VaultTab = 'lifeos' | 'neurovault' | 'privacy';
type LedgerFilter = 'all' | 'human_dreams' | 'day_residue' | 'ai_rollouts';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CognitiveVaultDrawer({
  onClose,
  ledger,
  lifeOs,
  privacy,
  arcState,
  onAddDayResidue,
  onImportEntries,
  onSyncSignsToArc,
  onUpdateLifeOs,
  onApplyIntention,
  onUpdatePrivacy,
  onOpenMorningCapture,
}: CognitiveVaultDrawerProps) {
  const [tab, setTab] = useState<VaultTab>('lifeos');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  // Day residue form
  const [residueTitle, setResidueTitle] = useState('');
  const [residueBody, setResidueBody] = useState('');
  const [residueEmotion, setResidueEmotion] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // LifeOS goal & verification forms
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalQuestion, setNewGoalQuestion] = useState('');
  const [newInsight, setNewInsight] = useState('');
  const [newHypothesis, setNewHypothesis] = useState('');

  // Privacy test input
  const [flaggedDraft, setFlaggedDraft] = useState(privacy.flaggedNames.join(', '));
  const [previewSample, setPreviewSample] = useState(
    'Met alice@example.com at 555-867-5309 near Childhood House.'
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const chainReport = useMemo(() => verifyLedgerChain(ledger), [ledger]);
  const signProfile = useMemo(() => extractDreamSignProfile(ledger), [ledger]);
  const hillClimb = useMemo(
    () => computeLucidityHillClimb(ledger, lifeOs, arcState),
    [ledger, lifeOs, arcState]
  );
  const distilledIntention = useMemo(
    () => buildNightlyIntention(lifeOs, signProfile),
    [lifeOs, signProfile]
  );

  const filteredLedger = useMemo(() => {
    const reversed = [...ledger].reverse();
    if (ledgerFilter === 'human_dreams') {
      return reversed.filter((e) => e.speaker_role === 'human' && e.tags.includes('dream:real_journal'));
    }
    if (ledgerFilter === 'day_residue') {
      return reversed.filter((e) => e.speaker_role === 'human' && e.tags.includes('waking:day_residue'));
    }
    if (ledgerFilter === 'ai_rollouts') {
      return reversed.filter((e) => e.speaker_role === 'assistant' || e.tags.includes('dream:ai_rollout'));
    }
    return reversed;
  }, [ledger, ledgerFilter]);

  const redactedPreview = useMemo(
    () => redactTextForCloud(previewSample, privacy.flaggedNames),
    [previewSample, privacy.flaggedNames]
  );

  const handleImportTelosFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseTelosMarkdown(text);
    onUpdateLifeOs({
      ...lifeOs,
      principalName: parsed.principalName ?? lifeOs.principalName,
      mission: parsed.mission || lifeOs.mission,
      goals: parsed.goals && parsed.goals.length > 0 ? parsed.goals : lifeOs.goals,
      rawTelosMarkdown: text,
      updatedAt: new Date().toISOString(),
    });
    setStatusBanner(
      `Imported TELOS.md (${parsed.goals?.length ?? 0} goals parsed for ${parsed.principalName ?? lifeOs.principalName}).`
    );
    e.target.value = '';
  };

  const handleImportMemoryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedMemories(file.name, text);
    if (parsed.drafts.length === 0) {
      setStatusBanner(`No readable entries found in ${file.name}.`);
    } else {
      onImportEntries(parsed.drafts, parsed.verifiedImportedChain);
      setStatusBanner(
        parsed.verifyReport
          ? parsed.verifyReport.ok
            ? `Imported verified NeuroVault chain (${parsed.drafts.length} entries, SHA-256 intact).`
            : `Imported ${parsed.drafts.length} entries & re-hashed into local chain (source hash check flagged ${parsed.verifyReport.issues.length} issue(s)).`
          : `Imported ${parsed.drafts.length} memory note(s) into NeuroVault ledger.`
      );
    }
    e.target.value = '';
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    const goal: LifeOsGoal = {
      id: `goal-${Date.now()}`,
      title: newGoalTitle.trim(),
      domain: 'lucidity',
      currentState: 'Active focus',
      idealState: `${lifeOs.targetLucidPer14Days}+ lucid dreams / 14d`,
      dreamQuestion: newGoalQuestion.trim() || newGoalTitle.trim().toLowerCase(),
      active: true,
    };
    onUpdateLifeOs({
      ...lifeOs,
      goals: [goal, ...lifeOs.goals.map((g) => ({ ...g, active: false }))],
      updatedAt: new Date().toISOString(),
    });
    setNewGoalTitle('');
    setNewGoalQuestion('');
  };

  const handleAddVerification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInsight.trim()) return;
    const item: WakingVerificationItem = {
      id: `ver-${Date.now()}`,
      ledgerEntryId: ledger[ledger.length - 1]?.id ?? null,
      createdAt: new Date().toISOString(),
      dreamInsight: newInsight.trim(),
      wakingHypothesis: newHypothesis.trim() || 'Test empirically while awake.',
      status: 'untested',
      evidenceNote: '',
    };
    onUpdateLifeOs({
      ...lifeOs,
      verifications: [item, ...lifeOs.verifications],
      updatedAt: new Date().toISOString(),
    });
    setNewInsight('');
    setNewHypothesis('');
  };

  const handleCycleVerification = (id: string, status: WakingVerificationItem['status']) => {
    onUpdateLifeOs({
      ...lifeOs,
      verifications: lifeOs.verifications.map((v) => (v.id === id ? { ...v, status } : v)),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSubmitDayResidue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!residueBody.trim()) return;
    onAddDayResidue(
      residueTitle.trim() || residueBody.trim().slice(0, 48),
      residueBody.trim(),
      residueEmotion.trim() || null
    );
    setResidueTitle('');
    setResidueBody('');
    setResidueEmotion('');
    setStatusBanner('Appended waking day-residue note to NeuroVault SHA-256 chain.');
  };

  return (
    <div
      role="dialog"
      aria-label="NeuroVault Memory Ledger and LifeOS Intent Studio"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/62 p-4"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-[#12161f] text-[#f4f5f7] border border-white/14 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              NeuroVault &amp; LifeOS Cognitive Loop
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Browser-native SHA-256 memory ledger · TELOS sleep intent · 4D↔5D classical-channel carry tracking
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMorningCapture}
              className="px-3 py-1.5 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold whitespace-nowrap"
            >
              15s Wake Log
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Vault and LifeOS"
              className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Cognitive Loop Views"
          className="flex items-center gap-1.5 px-6 py-2.5 bg-[#0e121a] border-b border-white/10 overflow-x-auto"
        >
          {(
            [
              { id: 'lifeos', label: 'LifeOS & Hill-Climb', icon: Compass },
              { id: 'neurovault', label: `NeuroVault Ledger (${ledger.length})`, icon: FileText },
              { id: 'privacy', label: 'Privacy & Interop', icon: Lock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#d99b38] text-[#111318] font-semibold'
                    : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {statusBanner && (
          <div className="px-6 py-2 bg-[#172822] border-b border-[#56b895]/30 text-xs text-[#9de3c8] flex items-center justify-between gap-2">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[#9de3c8]/70 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto lucid-scroll p-6 space-y-5">
          {/* TAB 1: LIFEOS & HILL-CLIMB */}
          {tab === 'lifeos' && (
            <div className="space-y-5">
              {/* Top KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#171c28] border border-white/10 p-3.5">
                  <div className="text-[11px] text-[#9ca5b7]">14-Day Lucidity Hill-Climb</div>
                  <div className="text-lg font-mono font-semibold text-white mt-1">
                    {hillClimb.fullLucid14d} full · {hillClimb.semiLucid14d} semi
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#d99b38]"
                      style={{ width: `${hillClimb.progressPct}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[#8f99ad] mt-1">
                    {hillClimb.progressPct}% of {hillClimb.targetLucidPer14Days}/14d ideal
                  </div>
                </div>

                <div className="rounded-xl bg-[#171c28] border border-white/10 p-3.5">
                  <div className="text-[11px] text-[#9ca5b7]">Morning Recall Streak</div>
                  <div className="text-lg font-mono font-semibold text-[#9de3c8] mt-1">
                    {hillClimb.recallStreakDays} {hillClimb.recallStreakDays === 1 ? 'day' : 'days'}
                  </div>
                  <div className="text-[10px] text-[#8f99ad] mt-1">
                    Anchor {arcState.anchor.toFixed(2)} · Catch rate {hillClimb.catchRatePct}%
                  </div>
                </div>

                <div className="rounded-xl bg-[#171c28] border border-white/10 p-3.5">
                  <div className="text-[11px] text-[#9ca5b7]">4D↔5D Classical Carry Δ</div>
                  <div className="text-lg font-mono font-semibold text-[#e6b35a] mt-1">
                    {hillClimb.carryPrediction.carryDelta !== null
                      ? `${hillClimb.carryPrediction.carryDelta >= 0 ? '+' : ''}${Math.round(hillClimb.carryPrediction.carryDelta * 100)}%`
                      : 'Needs 1+1'}
                  </div>
                  <div className="text-[10px] text-[#8f99ad] mt-1">
                    {hillClimb.carryPrediction.journaledMornings} journaled vs {hillClimb.carryPrediction.skippedMornings} skipped
                  </div>
                </div>

                <div className="rounded-xl bg-[#171c28] border border-white/10 p-3.5">
                  <div className="text-[11px] text-[#9ca5b7]">Round-Trip Doorway</div>
                  <div className="text-xs font-mono mt-1.5 space-y-1">
                    <div className={hillClimb.carryPrediction.entryChannelOpen ? 'text-[#9de3c8]' : 'text-[#fbbf24]'}>
                      Entry Anchor: {hillClimb.carryPrediction.entryChannelOpen ? 'OPEN' : 'UNSET'}
                    </div>
                    <div className={hillClimb.carryPrediction.returnChannelOpen ? 'text-[#9de3c8]' : 'text-[#fbbf24]'}>
                      Return Journal: {hillClimb.carryPrediction.returnChannelOpen ? 'OPEN' : 'UNSET'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Next Action & Nightly MILD Distiller */}
              <div className="rounded-xl bg-[#171e2b] border border-[#d99b38]/35 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-xs font-semibold text-[#e6b35a]">
                      Distilled Tonight&apos;s MILD / TLR Sleep Intention (Entry Channel)
                    </div>
                    <p className="text-sm text-white mt-1">&ldquo;{distilledIntention}&rdquo;</p>
                    <p className="text-xs text-[#9ca5b7] mt-1">
                      Next step: {hillClimb.recommendedNextAction}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyIntention(distilledIntention);
                      setStatusBanner('Applied distilled MILD intention to tonight’s sleep anchor & TLR whisper cue.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Apply to Tonight&apos;s Sleep</span>
                  </button>
                </div>
              </div>

              {/* TELOS Import & Active Goals */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        LifeOS TELOS Goals ({lifeOs.principalName})
                      </h3>
                      <p className="text-xs text-[#9ca5b7] mt-0.5">{lifeOs.mission}</p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#d99b38]" />
                      <span>Import TELOS.md</span>
                      <input
                        type="file"
                        accept=".md,.txt"
                        onChange={handleImportTelosFile}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    {lifeOs.goals.map((g) => (
                      <div
                        key={g.id}
                        className={`rounded-lg p-3 border text-xs flex items-start justify-between gap-3 ${
                          g.active
                            ? 'bg-[#252014] border-[#d99b38]/50'
                            : 'bg-[#11151f] border-white/8'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-white">{g.title}</div>
                          <div className="text-[#9ca5b7] mt-0.5">
                            Dream incubation: {g.dreamQuestion}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLifeOs({
                              ...lifeOs,
                              goals: lifeOs.goals.map((item) => ({
                                ...item,
                                active: item.id === g.id,
                              })),
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-medium shrink-0 ${
                            g.active
                              ? 'bg-[#d99b38] text-[#111318] font-semibold'
                              : 'bg-white/10 text-[#cbd2df] hover:text-white'
                          }`}
                        >
                          {g.active ? 'Primary' : 'Focus'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-white/10">
                    <input
                      type="text"
                      value={newGoalTitle}
                      onChange={(e) => setNewGoalTitle(e.target.value)}
                      placeholder="New waking goal..."
                      className="sm:col-span-5 rounded-lg bg-[#0d1018] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder-[#7c869a]"
                    />
                    <input
                      type="text"
                      value={newGoalQuestion}
                      onChange={(e) => setNewGoalQuestion(e.target.value)}
                      placeholder="What to explore while lucid..."
                      className="sm:col-span-5 rounded-lg bg-[#0d1018] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder-[#7c869a]"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-medium text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </form>
                </div>

                {/* Waking Verification Gate */}
                <div className="lg:col-span-5 rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Waking Verification Gate</h3>
                    <p className="text-xs text-[#9ca5b7] mt-0.5">
                      Log dream insights as hypotheses until verified empirically while awake.
                    </p>
                  </div>

                  <form onSubmit={handleAddVerification} className="space-y-2">
                    <input
                      type="text"
                      value={newInsight}
                      onChange={(e) => setNewInsight(e.target.value)}
                      placeholder="Dream insight or creative idea..."
                      className="w-full rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newHypothesis}
                        onChange={(e) => setNewHypothesis(e.target.value)}
                        placeholder="Waking test..."
                        className="flex-1 rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-medium text-white"
                      >
                        Log
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 max-h-52 overflow-y-auto lucid-scroll">
                    {lifeOs.verifications.length === 0 ? (
                      <p className="text-xs text-[#8f99ad]">
                        No dream hypotheses queued yet.
                      </p>
                    ) : (
                      lifeOs.verifications.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-lg bg-[#11151f] border border-white/8 p-2.5 text-xs space-y-1.5"
                        >
                          <div className="font-medium text-white">{v.dreamInsight}</div>
                          <div className="text-[#9ca5b7]">{v.wakingHypothesis}</div>
                          <div className="flex items-center gap-1.5">
                            {(['untested', 'verified', 'refuted'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleCycleVerification(v.id, st)}
                                className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                  v.status === st
                                    ? st === 'verified'
                                      ? 'bg-[#19332a] text-[#9de3c8] border border-[#56b895]/50'
                                      : st === 'refuted'
                                        ? 'bg-[#3b2025] text-[#fecaca] border border-[#f87171]/40'
                                        : 'bg-[#2a2315] text-[#e6b35a] border border-[#d99b38]/40'
                                    : 'bg-white/6 text-[#8f99ad]'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: NEUROVAULT LEDGER */}
          {tab === 'neurovault' && (
            <div className="space-y-4">
              {/* Integrity & Sync Bar */}
              <div className="rounded-xl bg-[#171c28] border border-white/10 p-4 flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <ShieldCheck
                      className={`w-4 h-4 ${chainReport.ok ? 'text-[#6ee7b7]' : 'text-[#f87171]'}`}
                    />
                    <span className={chainReport.ok ? 'text-[#9de3c8]' : 'text-[#fecaca]'}>
                      {chainReport.ok
                        ? `SHA-256 Chain Verified · ${chainReport.length} entries`
                        : `Chain Integrity Warning · ${chainReport.issues.length} issue(s)`}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#8f99ad]">
                    Merkle: {chainReport.merkleRoot.slice(0, 18)}… · Top Signs: {signProfile.topSigns.length}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      onSyncSignsToArc();
                      setStatusBanner(
                        `Synced top ${Math.min(10, signProfile.topSigns.length)} personal dream signs into 6D rehearsal generator at weight 3.0.`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sync Signs → 6D Seeds</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>Import .md/.jsonl</span>
                    <input
                      type="file"
                      accept=".md,.txt,.jsonl,.json"
                      onChange={handleImportMemoryFile}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `neurovault-lucid-${Date.now()}.jsonl`,
                        exportLedgerAsJsonl(ledger),
                        'application/x-ndjson'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSONL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `neurovault-obsidian-${Date.now()}.md`,
                        exportLedgerAsObsidianMarkdown(ledger),
                        'text/markdown'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Obsidian MD</span>
                  </button>
                </div>
              </div>

              {/* Add Waking Day-Residue Note */}
              <form
                onSubmit={handleSubmitDayResidue}
                className="rounded-xl bg-[#151a25] border border-white/10 p-4 space-y-2.5"
              >
                <div className="text-xs font-semibold text-white">
                  Add Waking Day-Residue Note (feeds tonight&apos;s personal dream seeds)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={residueTitle}
                    onChange={(e) => setResidueTitle(e.target.value)}
                    placeholder="Short title (e.g., Sunset Bridge Walk)"
                    className="sm:col-span-4 rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a]"
                  />
                  <input
                    type="text"
                    value={residueEmotion}
                    onChange={(e) => setResidueEmotion(e.target.value)}
                    placeholder="Emotion (optional)"
                    className="sm:col-span-3 rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-5 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#9de3c8]" />
                    <span>Append Hash-Chained Day Note</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={residueBody}
                  onChange={(e) => setResidueBody(e.target.value)}
                  placeholder="A memorable place, conversation, or sensory detail from today..."
                  className="w-full rounded-lg bg-[#0d1018] border border-white/12 px-3 py-2 text-xs text-white placeholder-[#7c869a]"
                />
              </form>

              {/* Filter Strip + Ledger Entries */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All Entries' },
                    { id: 'human_dreams', label: 'Human Real Dreams' },
                    { id: 'day_residue', label: 'Waking Day Residue' },
                    { id: 'ai_rollouts', label: 'AI Simulations' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLedgerFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-xs transition-colors ${
                      ledgerFilter === f.id
                        ? 'bg-[#d99b38] text-[#111318] font-semibold'
                        : 'bg-white/8 text-[#b8c1d1] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto lucid-scroll">
                {filteredLedger.length === 0 ? (
                  <p className="text-xs text-[#8f99ad] p-3">
                    No entries in this view yet. Log a morning dream or append a waking day-residue note above.
                  </p>
                ) : (
                  filteredLedger.slice(0, 50).map((e) => (
                    <div
                      key={e.id}
                      className="rounded-xl bg-[#161b26] border border-white/8 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-white">{e.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                            e.speaker_role === 'human'
                              ? 'bg-[#19332a] text-[#9de3c8]'
                              : 'bg-[#2a2315] text-[#e6b35a]'
                          }`}
                        >
                          {e.speaker_role} · {e.tags[0] ?? 'note'}
                        </span>
                      </div>
                      <p className="text-[#b8c1d1] leading-relaxed">{e.content}</p>
                      <div className="text-[10px] font-mono text-[#7c869a]">
                        {e.timestamp_utc.slice(0, 19).replace('T', ' ')} UTC · sha256:{e.entry_hash.slice(0, 14)}…
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PRIVACY & INTEROP */}
          {tab === 'privacy' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Local-Only Privacy Shield</h3>
                    <p className="text-xs text-[#9ca5b7] mt-0.5">
                      When ON (default), personal-seed entities are anonymized before any Gemini or `/api/agent/bridge` call. PII scrubbing always runs even if OFF.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePrivacy({
                        ...privacy,
                        localOnlyPrivacyShield: !privacy.localOnlyPrivacyShield,
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                      privacy.localOnlyPrivacyShield
                        ? 'bg-[#19332a] border border-[#56b895]/50 text-[#9de3c8]'
                        : 'bg-[#3b2025] border border-[#f87171]/40 text-[#fecaca]'
                    }`}
                  >
                    {privacy.localOnlyPrivacyShield ? 'Shield ON' : 'Shield OFF'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="privacy-flagged-input" className="text-xs text-[#cbd2df] block">
                    Private Names / Words to Always Redact (comma-separated)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="privacy-flagged-input"
                      type="text"
                      value={flaggedDraft}
                      onChange={(e) => setFlaggedDraft(e.target.value)}
                      placeholder="e.g., Sanath, HomeStreet, CompanyName"
                      className="flex-1 rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const list = flaggedDraft
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        onUpdatePrivacy({ ...privacy, flaggedNames: list });
                        setStatusBanner(`Saved ${list.length} custom private redaction term(s).`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#d99b38] text-[#111318] text-xs font-semibold"
                    >
                      Save Terms
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-[#0e121a] border border-white/8 p-3 space-y-1.5 text-xs">
                  <div className="text-[#9ca5b7]">Live Redaction Gate Preview</div>
                  <input
                    type="text"
                    value={previewSample}
                    onChange={(e) => setPreviewSample(e.target.value)}
                    className="w-full rounded bg-[#141926] border border-white/10 px-2.5 py-1 text-xs text-white"
                  />
                  <div className="font-mono text-[#9de3c8] break-all">
                    Output → {redactedPreview.redacted}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#171c28] border border-white/10 p-4 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold text-white">LifeOS Pulse &amp; Portable Skill Export</h3>
                  <p className="text-xs text-[#9ca5b7] mt-0.5">
                    Export `LIFEOS_STATE.json` for Pulse or drop `skills/lucid-bridge/SKILL.md` into your LifeOS harness.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const pulse = exportLifeOsPulseState(lifeOs, arcState, ledger);
                    triggerDownload(
                      'LIFEOS_STATE.json',
                      JSON.stringify(pulse, null, 2),
                      'application/json'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export LIFEOS_STATE.json</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
