'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Cpu,
  Download,
  GitBranch,
  Pause,
  Play,
  Plug,
  Send,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import {
  generateAgentSnippets,
  LUCID_AGENT_TOOLS,
  type AgentThoughtEntry,
} from '@/lib/agent-protocol';
import {
  formatReplayAsJsonl,
  type EpisodeTransition,
  type EvaluatedDreamerBranch,
  type LatentStateVector,
} from '@/lib/dreamer-world-model';

export interface AgentBridgeSessionInfo {
  sessionId: string;
  sessionToken: string;
  expiresInSeconds: number;
}

interface AgentDreamDrawerProps {
  onClose: () => void;
  entityCount: number;
  currentLatent: LatentStateVector;
  evaluatedBranches: EvaluatedDreamerBranch[];
  branchSource: 'gemini' | 'local';
  isImagining: boolean;
  imaginationHorizon: number;
  onChangeHorizon: (h: number) => void;
  onSimulateLocalBranches: () => void;
  onImagineGeminiBranches: () => Promise<void>;
  onManifestBranch: (branch: EvaluatedDreamerBranch) => void;
  replayBuffer: EpisodeTransition[];
  isDreaming: boolean;
  autonomousLoop: boolean;
  onToggleAutonomousLoop: () => void;
  onRunDreamCycle: (persona: string, intention: string) => Promise<void>;
  agentPersona: string;
  onChangeAgentPersona: (persona: string) => void;
  agentIntention: string;
  onChangeAgentIntention: (intention: string) => void;
  agentError: string | null;
  thoughtStream: AgentThoughtEntry[];
  bridgeSession: AgentBridgeSessionInfo | null;
  bridgeLoading: boolean;
  onStartBridge: () => Promise<void>;
  onStopBridge: () => void;
  onSendTestBridgeCommand: () => Promise<void>;
}

const PERSONA_PRESETS = [
  {
    id: 'architect',
    label: 'World Architect',
    persona:
      'Lucid World Architect — sculpts serene temples, arches, landscapes, and atmospheric sanctuaries from blank space.',
    seed: 'Begin on the blank canvas and build a mythic twilight sanctuary with floating geometry and a wise guide.',
  },
  {
    id: 'physicist',
    label: 'Surreal Physicist',
    persona:
      'Lucid Physics Explorer — experiments with inverted gravity, zero-G orbits, time dilation, and non-Euclidean warp.',
    seed: 'Experiment with zero-gravity cosmos, orbital geometry, and gentle spatial distortion.',
  },
  {
    id: 'wanderer',
    label: 'Mythic Dreamer',
    persona:
      'Poetic Lucid Consciousness — conjures forests, pelagic horizons, wandering characters, and unexpected dream symbols.',
    seed: 'Imagine a calm misty grove by the sea where a spirit stag and dream wanderer cross paths.',
  },
];

const LATENT_LABELS: Array<{ key: keyof LatentStateVector; label: string }> = [
  { key: 'density', label: 'Density' },
  { key: 'verticality', label: 'Verticality' },
  { key: 'symmetry', label: 'Symmetry' },
  { key: 'life', label: 'Life' },
  { key: 'gravityShift', label: 'Gravity Shift' },
  { key: 'timeShift', label: 'Time Shift' },
  { key: 'spatialWarp', label: 'Spatial Warp' },
  { key: 'moodDepth', label: 'Mood Depth' },
];

export default function AgentDreamDrawer({
  onClose,
  entityCount,
  currentLatent,
  evaluatedBranches,
  branchSource,
  isImagining,
  imaginationHorizon,
  onChangeHorizon,
  onSimulateLocalBranches,
  onImagineGeminiBranches,
  onManifestBranch,
  replayBuffer,
  isDreaming,
  autonomousLoop,
  onToggleAutonomousLoop,
  onRunDreamCycle,
  agentPersona,
  onChangeAgentPersona,
  agentIntention,
  onChangeAgentIntention,
  agentError,
  thoughtStream,
  bridgeSession,
  bridgeLoading,
  onStartBridge,
  onStopBridge,
  onSendTestBridgeCommand,
}: AgentDreamDrawerProps) {
  const [activeTab, setActiveTab] = useState<'world_model' | 'dreamer' | 'bridge'>('world_model');
  const [codeTab, setCodeTab] = useState<'curl' | 'python' | 'typescript' | 'schema'>('curl');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const snippets = useMemo(() => {
    if (!bridgeSession) return null;
    return generateAgentSnippets(origin, bridgeSession.sessionId, bridgeSession.sessionToken);
  }, [origin, bridgeSession]);

  const schemaJson = useMemo(() => JSON.stringify({ tools: LUCID_AGENT_TOOLS }, null, 2), []);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // clipboard blocked in restricted iframe
    }
  };

  const handleDownloadReplay = () => {
    if (replayBuffer.length === 0) return;
    const jsonl = formatReplayAsJsonl(replayBuffer);
    const blob = new Blob([jsonl], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lucid-dreamer-replay-${Date.now()}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTriggerCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    await onRunDreamCycle(agentPersona, agentIntention);
  };

  const handleTestCommand = async () => {
    setSendingTest(true);
    try {
      await onSendTestBridgeCommand();
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="AI Agent Lucid Dream Integration Layer"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/58 p-4"
    >
      <div className="w-full max-w-5xl max-h-[89vh] flex flex-col rounded-2xl bg-[#12161f] text-[#f4f5f7] border border-white/14 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              AI Agent Dream Integration Layer
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Dreamer-style latent world-model imagination, autonomous Gemini dreaming, and live external agent API bridge
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Agent Layer"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center justify-between gap-3 px-6 py-2.5 bg-[#0e121a] border-b border-white/10 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Agent Integration Mode">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'world_model'}
              onClick={() => setActiveTab('world_model')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'world_model'
                  ? 'bg-[#d99b38] text-[#111318] font-semibold'
                  : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Dreamer World Model</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dreamer'}
              onClick={() => setActiveTab('dreamer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'dreamer'
                  ? 'bg-[#d99b38] text-[#111318] font-semibold'
                  : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Autonomous AI Dreamer</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bridge'}
              onClick={() => setActiveTab('bridge')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'bridge'
                  ? 'bg-[#d99b38] text-[#111318] font-semibold'
                  : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
              }`}
            >
              <Plug className="w-3.5 h-3.5" />
              <span>Connect Your Own Agent (API Bridge)</span>
            </button>
          </div>

          <span className="text-[11px] font-mono text-[#8e97ab]">
            {entityCount} {entityCount === 1 ? 'creation' : 'creations'} · {replayBuffer.length} replay steps
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto lucid-scroll p-6 space-y-5">
          {activeTab === 'world_model' && (
            <>
              {/* Step 1: Live 8D Latent State Representation */}
              <div className="rounded-xl bg-[#161b26] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#e6b35a]">
                      Step 1 · Compact Latent World State (s_t)
                    </h3>
                    <p className="text-[11px] text-[#98a2b5] mt-0.5">
                      Real-time 8D state representation encoded from the live 3D scene for latent imagination and RL replay
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#8f99ad]">
                    Horizon H = {imaginationHorizon} steps
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {LATENT_LABELS.map((dim) => {
                    const val = currentLatent[dim.key];
                    return (
                      <div key={dim.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#b8c1d1]">{dim.label}</span>
                          <span className="font-mono tabular-nums text-[#e6b35a]">
                            {val.toFixed(2)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#d99b38]"
                            style={{ width: `${Math.max(4, Math.round(val * 100))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Latent Imagination Rollouts ("Dream Before Acting") */}
              <div className="rounded-xl bg-[#161b26] border border-white/10 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#e6b35a]">
                      Step 2 · Latent Imagination Rollouts (Dream Before Acting)
                    </h3>
                    <p className="text-[11px] text-[#98a2b5] mt-0.5">
                      Simulate 3 competing future dream trajectories inside the physics world model, score each with the Critic, then manifest the best future into 3D space
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-3 items-end">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#b8c1d1]">
                      Dream Seed / Rollout Goal
                    </span>
                    <input
                      type="text"
                      value={agentIntention}
                      onChange={(e) => onChangeAgentIntention(e.target.value)}
                      placeholder="e.g. A floating cosmic sanctuary with inverted gravity and a spirit guide..."
                      className="w-full rounded-lg bg-[#0d1018] border border-white/14 px-3 py-2 text-xs text-white placeholder-[#6d7688] focus:outline-none focus:border-[#d99b38]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="flex items-center justify-between text-xs text-[#b8c1d1]">
                      <span>Imagination Horizon</span>
                      <span className="font-mono tabular-nums text-[#e6b35a]">H={imaginationHorizon}</span>
                    </span>
                    <input
                      type="range"
                      min={3}
                      max={18}
                      step={1}
                      value={imaginationHorizon}
                      onChange={(e) => onChangeHorizon(parseInt(e.target.value, 10))}
                      className="w-full accent-[#d99b38] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={onSimulateLocalBranches}
                    disabled={isImagining}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] disabled:opacity-60 text-[#111318] text-xs font-semibold transition-colors"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Simulate 3 Local Futures</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onImagineGeminiBranches()}
                    disabled={isImagining}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1e2534] hover:bg-[#273044] border border-white/14 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>{isImagining ? 'Imagining 3 Futures...' : 'Imagine 3 Futures (Gemini)'}</span>
                  </button>
                </div>

                {agentError && (
                  <div className="rounded-lg bg-[#311a1e] border border-[#c95b68]/40 px-3.5 py-2.5 text-xs text-[#f8c1c7]">
                    {agentError}
                  </div>
                )}

                {evaluatedBranches.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-1">
                    {evaluatedBranches.map((branch) => (
                      <div
                        key={branch.id}
                        className={`rounded-xl p-3.5 flex flex-col justify-between gap-3 border ${
                          branch.isWinner
                            ? 'bg-[#1c2231] border-[#d99b38]/75'
                            : 'bg-[#10141e] border-white/10'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-white">
                                {branch.label}
                              </div>
                              <div className="text-[11px] font-mono text-[#8f99ad] mt-0.5">
                                {branch.isWinner ? 'Critic Winner · ' : ''}
                                {branchSource === 'gemini' ? 'Gemini Actor' : 'Local Actor'} · H={branch.horizonSteps}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-mono font-semibold text-[#e6b35a] tabular-nums">
                                V={branch.critic.totalValue}
                              </div>
                              <div className="text-[10px] text-[#8f99ad]">Critic</div>
                            </div>
                          </div>

                          <p className="text-[11px] text-[#c7cfde] leading-relaxed">
                            {branch.hypothesis}
                          </p>

                          {/* Critic Breakdown */}
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] font-mono text-[#9ca5b7] pt-1 border-t border-white/8">
                            <span>Novelty: {Math.round(branch.critic.novelty * 100)}%</span>
                            <span>Harmony: {Math.round(branch.critic.harmony * 100)}%</span>
                            <span>Physics: {Math.round(branch.critic.physicsCuriosity * 100)}%</span>
                            <span>Coherence: {Math.round(branch.critic.coherence * 100)}%</span>
                          </div>

                          {/* Predicted World Outcome */}
                          <div className="text-[11px] text-[#8f99ad] font-mono">
                            → {branch.predictedAtmosphere}/{branch.predictedTerrain} · {branch.predictedEntityCount} forms · avg alt {branch.predictedAvgAltitude}m
                          </div>

                          <ul className="space-y-0.5 text-[11px] text-[#aeb7c7]">
                            {branch.appliedSummary.slice(0, 4).map((line, i) => (
                              <li key={`${branch.id}-sum-${i}`} className="truncate">
                                • {line}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() => onManifestBranch(branch)}
                          className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                            branch.isWinner
                              ? 'bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318]'
                              : 'bg-white/10 hover:bg-white/18 text-white'
                          }`}
                        >
                          {branch.isWinner ? 'Manifest Winning Future' : 'Manifest This Future'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 3: Episodic Experience Replay Buffer */}
              <div className="rounded-xl bg-[#161b26] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#e6b35a]">
                      Step 3 · Episodic Experience Replay Buffer (s_t, a_t, r_t, s_t+1)
                    </h3>
                    <p className="text-[11px] text-[#98a2b5] mt-0.5">
                      Every manifested dream step is recorded with latent states, Critic reward, and prediction surprise — export as JSONL or stream via <code className="font-mono text-[#e3c387]">GET /api/agent/bridge?replay=1</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadReplay}
                    disabled={replayBuffer.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 disabled:opacity-45 text-xs font-medium text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>Export Replay JSONL</span>
                  </button>
                </div>

                {replayBuffer.length === 0 ? (
                  <p className="text-xs text-[#8f99ad]">
                    No transitions recorded yet. Simulate 3 futures above and manifest one (or send an external agent command) to populate the Dreamer experience replay buffer.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto lucid-scroll pr-1">
                    {replayBuffer.slice(0, 12).map((tr) => (
                      <div
                        key={tr.id}
                        className="rounded-lg bg-[#0e121a] border border-white/8 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            Step #{tr.step} · {tr.branchLabel}
                          </div>
                          <div className="text-[11px] text-[#9ca5b7] truncate">
                            {tr.actionsSummary.join(' · ') || tr.thought}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                          <span className="text-[#e6b35a]">r={tr.reward}</span>
                          <span className="text-[#8fc7b0]">surprise={tr.surprise.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'dreamer' && (
            <>
              {/* Persona Presets */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#b8c1d1]">Dreaming Agent Persona</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PERSONA_PRESETS.map((preset) => {
                    const selected = agentPersona === preset.persona;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChangeAgentPersona(preset.persona);
                          if (!agentIntention.trim()) {
                            onChangeAgentIntention(preset.seed);
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'bg-[#1f2636] border-[#d99b38]/60 text-white'
                            : 'bg-[#171c27] border-white/10 text-[#cbd2df] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold">{preset.label}</div>
                        <p className="text-[11px] text-[#95a0b4] mt-1 leading-relaxed line-clamp-2">
                          {preset.persona}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Dream Seed & Controls */}
              <form onSubmit={handleTriggerCycle} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#b8c1d1]">
                      Agent Identity / System Persona
                    </span>
                    <input
                      type="text"
                      value={agentPersona}
                      onChange={(e) => onChangeAgentPersona(e.target.value)}
                      placeholder="Describe how your AI agent thinks while dreaming..."
                      className="w-full rounded-lg bg-[#0d1018] border border-white/14 px-3 py-2 text-xs text-white placeholder-[#6d7688] focus:outline-none focus:border-[#d99b38]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#b8c1d1]">
                      Dream Seed / World-Building Intention
                    </span>
                    <input
                      type="text"
                      value={agentIntention}
                      onChange={(e) => onChangeAgentIntention(e.target.value)}
                      placeholder="e.g. Build a floating lunar observatory with inverted gravity..."
                      className="w-full rounded-lg bg-[#0d1018] border border-white/14 px-3 py-2 text-xs text-white placeholder-[#6d7688] focus:outline-none focus:border-[#d99b38]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="submit"
                      disabled={isDreaming}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] disabled:opacity-60 text-[#111318] text-xs font-semibold transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isDreaming ? 'Agent Dreaming...' : 'Step 1 Dream Cycle'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleAutonomousLoop}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                        autonomousLoop
                          ? 'bg-[#2a3833] border-[#56b895]/50 text-[#a5edd3]'
                          : 'bg-[#1a202d] border-white/12 text-[#d6dce8] hover:text-white hover:bg-[#232b3c]'
                      }`}
                    >
                      {autonomousLoop ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause Autonomous Lucid Loop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-[#d99b38]" />
                          <span>Start Autonomous Lucid Loop</span>
                        </>
                      )}
                    </button>
                  </div>

                  <span className="text-[11px] text-[#8f99ad]">
                    Perceives live 3D scene → calls spatial tools → narrates lucid dream
                  </span>
                </div>
              </form>

              {agentError && (
                <div className="rounded-xl bg-[#311a1e] border border-[#c95b68]/40 px-4 py-3 text-xs text-[#f8c1c7]">
                  {agentError}
                </div>
              )}

              {/* Dream Consciousness Stream */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b7c0d1]">
                    Agent Dream Consciousness &amp; Tool Stream
                  </h3>
                  <span className="text-[11px] font-mono text-[#8e97ab]">
                    {thoughtStream.length} {thoughtStream.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>

                {thoughtStream.length === 0 ? (
                  <div className="rounded-xl bg-[#0e121a] border border-white/8 p-4 text-xs text-[#8f99ad] leading-relaxed">
                    No dream cycles yet. Click <strong className="text-white">Step 1 Dream Cycle</strong> to watch the Gemini agent perceive the blank canvas and manifest its first creations, or switch to <strong className="text-white">Dreamer World Model</strong> to simulate 3 imagined futures before acting.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto lucid-scroll pr-1">
                    {thoughtStream.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-[#161b26] border border-white/10 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#e6b35a]">
                            {entry.agentName} · {entry.source === 'gemini' ? 'Autonomous Dreamer' : 'External Bridge'}
                          </span>
                          <span className="font-mono text-[#7f899c]">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-xs text-[#e3e8f0] leading-relaxed">{entry.thought}</p>
                        {entry.actionsSummary.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {entry.actionsSummary.map((act, idx) => (
                              <span
                                key={`${entry.id}-${idx}`}
                                className="px-2 py-0.5 rounded bg-white/8 text-[11px] font-mono text-[#aeb7c7]"
                              >
                                {act}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'bridge' && (
            <>
              {/* External Agent Live Bridge */}
              <div className="rounded-xl bg-[#171c27] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white">
                    Live External Agent Bridge (HTTP / JSON Tool Protocol + RL Replay)
                  </h3>
                  <p className="text-xs text-[#9ca5b7] leading-relaxed max-w-xl">
                    Give your own AI agent (Python, Dreamer/RL script, TypeScript, LangGraph, CrewAI, or MCP wrapper) live eyes and hands inside this browser tab. Perceive the 3D scene and 8D latent vector via <code className="font-mono text-[#e3c387]">GET</code>, pull replay transitions via <code className="font-mono text-[#e3c387]">&amp;replay=1</code>, and act via <code className="font-mono text-[#e3c387]">POST</code>.
                  </p>
                </div>

                {bridgeSession ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleTestCommand}
                      disabled={sendingTest}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] disabled:opacity-60 text-[#111318] text-xs font-semibold whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingTest ? 'Sending...' : 'Test External Action'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onStopBridge}
                      className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-[#d6dce8] whitespace-nowrap"
                    >
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onStartBridge}
                    disabled={bridgeLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] disabled:opacity-60 text-[#111318] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Plug className="w-3.5 h-3.5" />
                    <span>{bridgeLoading ? 'Opening Session...' : 'Activate Live Agent Bridge'}</span>
                  </button>
                )}
              </div>

              {bridgeSession && snippets ? (
                <div className="space-y-4">
                  {/* Ephemeral Session Credentials */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#0e121a] border border-white/10 p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#8f99ad]">Live Session ID</div>
                        <div className="text-xs font-mono text-white truncate mt-0.5">
                          {bridgeSession.sessionId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('sessionId', bridgeSession.sessionId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/14 text-xs text-[#d6dce8] shrink-0"
                      >
                        {copiedKey === 'sessionId' ? <Check className="w-3.5 h-3.5 text-[#7de0b7]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'sessionId' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div className="rounded-xl bg-[#0e121a] border border-white/10 p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#8f99ad]">Ephemeral Session Bearer Token (in-memory only)</div>
                        <div className="text-xs font-mono text-[#e6b35a] truncate mt-0.5">
                          {bridgeSession.sessionToken}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('token', bridgeSession.sessionToken)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/14 text-xs text-[#d6dce8] shrink-0"
                      >
                        {copiedKey === 'token' ? <Check className="w-3.5 h-3.5 text-[#7de0b7]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'token' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Code Integration Tabs */}
                  <div className="rounded-xl bg-[#0c0f16] border border-white/12 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#141822]">
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'curl', label: 'cURL' },
                            { id: 'python', label: 'Python' },
                            { id: 'typescript', label: 'TypeScript' },
                            { id: 'schema', label: 'Tool Schema JSON' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setCodeTab(t.id)}
                            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                              codeTab === t.id
                                ? 'bg-white/14 text-white'
                                : 'text-[#9ca5b7] hover:text-white'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'snippet',
                            codeTab === 'schema' ? schemaJson : snippets[codeTab]
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/8 hover:bg-white/15 text-xs text-[#e1e6f0]"
                      >
                        {copiedKey === 'snippet' ? (
                          <Check className="w-3.5 h-3.5 text-[#7de0b7]" />
                        ) : (
                          <Terminal className="w-3.5 h-3.5 text-[#d99b38]" />
                        )}
                        <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy Snippet'}</span>
                      </button>
                    </div>

                    <pre className="p-4 text-[11px] font-mono text-[#d4dce8] overflow-x-auto max-h-64 lucid-scroll leading-relaxed select-text">
                      {codeTab === 'schema' ? schemaJson : snippets[codeTab]}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#0e121a] border border-white/8 p-4 space-y-2">
                  <div className="text-xs font-semibold text-white">Supported Agent Spatial Tools</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {LUCID_AGENT_TOOLS.map((tool) => (
                      <div
                        key={tool.name}
                        className="rounded-lg bg-[#161b26] border border-white/8 p-2.5"
                      >
                        <div className="text-xs font-mono text-[#e6b35a]">{tool.name}()</div>
                        <p className="text-[11px] text-[#98a2b5] mt-0.5 leading-snug">
                          {tool.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
