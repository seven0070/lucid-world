'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  Clock,
  Headphones,
  Info,
  Moon,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  computeBinauralPair,
  computeEffectiveFirstCueMin,
  computeUltradianRemWindows,
  formatCountdown,
  sampleBinauralEnvelope,
  WAVE_PRESETS,
  type CueScheduleStatus,
  type NightSignalConfig,
  type WavePresetId,
} from '@/lib/lucid-wave-engine';
import type { WakeLockStatus } from '@/lib/wake-lock';

interface NightWavePanelProps {
  config: NightSignalConfig;
  intention: string | null;
  isWavePlaying: boolean;
  isNightArmed: boolean;
  scheduleStatus: CueScheduleStatus | null;
  lastCueFiredAt: string | null;
  wakeLockStatus?: WakeLockStatus;
  onUpdateConfig: (patch: Partial<NightSignalConfig>) => void;
  onSelectPreset: (presetId: WavePresetId) => void;
  onToggleWave: () => void;
  onTestTlrCue: () => void;
  onToggleNightArm: () => void;
  onEnterBedsideMode?: () => void;
  onStartWbtbSsild?: () => void;
}

export default function NightWavePanel({
  config,
  intention,
  isWavePlaying,
  isNightArmed,
  scheduleStatus,
  lastCueFiredAt,
  wakeLockStatus = 'idle',
  onUpdateConfig,
  onSelectPreset,
  onToggleWave,
  onTestTlrCue,
  onToggleNightArm,
  onEnterBedsideMode,
  onStartWbtbSsild,
}: NightWavePanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pair = useMemo(
    () => computeBinauralPair(config.baseHz, config.beatHz),
    [config.baseHz, config.beatHz]
  );
  const remWindows = useMemo(() => computeUltradianRemWindows(7.5), []);

  // Live 2D stereo carrier + beat envelope oscilloscope
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let phaseT = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle background grid
      ctx.fillStyle = '#0c1018';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const activeSpeed = isWavePlaying || isNightArmed ? 0.032 : 0.008;
      phaseT += activeSpeed;

      // Left carrier wave (cool silver-blue)
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const t = phaseT + (x / w) * 2.2;
        const s = sampleBinauralEnvelope(t, pair.leftHz, pair.beatHz);
        const y = h / 2 - s.left * (h * 0.34);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Combined beat envelope (warm lucid amber)
      ctx.strokeStyle = isWavePlaying || isNightArmed ? '#d99b38' : 'rgba(217, 155, 56, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const t = phaseT + (x / w) * 2.2;
        const s = sampleBinauralEnvelope(t, pair.leftHz, pair.beatHz);
        const y = h / 2 - s.combined * (h * 0.38);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      frameId = window.requestAnimationFrame(draw);
    };

    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [pair.leftHz, pair.beatHz, isWavePlaying, isNightArmed]);

  return (
    <div className="space-y-4">
      {/* Live Stereo Wave Synthesizer & Oscilloscope */}
      <section
        data-testid="night-waves-panel"
        className="rounded-xl bg-[#171c28] border border-white/10 p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Waves className="w-4 h-4 text-[#d99b38]" />
            <h3 className="text-xs font-semibold text-white">
              Stereo Binaural &amp; Targeted Lucidity Reactivation (TLR) Waves
            </h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[#e6b35a]">
            L {pair.leftHz} Hz · R {pair.rightHz} Hz → Δ {pair.beatHz} Hz
          </span>
        </div>

        {/* Oscilloscope Canvas */}
        <div className="rounded-lg overflow-hidden border border-white/10">
          <canvas
            ref={canvasRef}
            width={560}
            height={88}
            className="w-full h-[88px] block"
            aria-label="Live binaural wave oscilloscope"
          />
        </div>

        {/* Wave Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {WAVE_PRESETS.map((preset) => {
            const active = config.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`rounded-lg px-3 py-2 border text-left transition-colors ${
                  active
                    ? 'bg-[#2a2315] border-[#d99b38] text-white'
                    : 'bg-[#121621] border-white/8 text-[#cbd2df] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{preset.label}</span>
                  <span className="text-[10px] font-mono text-[#d99b38]">
                    {preset.beatHz} Hz
                  </span>
                </div>
                <p className="text-[11px] text-[#9ca5b7] mt-0.5 leading-snug">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Frequency & Safe Volume Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <label className="space-y-1">
            <span className="flex justify-between text-[11px] text-[#b8c1d1]">
              <span>Carrier (Left)</span>
              <span className="font-mono text-[#d99b38]">{pair.leftHz} Hz</span>
            </span>
            <input
              type="range"
              min={120}
              max={320}
              step={5}
              value={config.baseHz}
              onChange={(e) => onUpdateConfig({ baseHz: parseFloat(e.target.value) })}
              className="w-full accent-[#d99b38] cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between text-[11px] text-[#b8c1d1]">
              <span>Beat Signal (Δ)</span>
              <span className="font-mono text-[#d99b38]">{pair.beatHz} Hz</span>
            </span>
            <input
              type="range"
              min={2}
              max={45}
              step={1}
              value={config.beatHz}
              onChange={(e) => onUpdateConfig({ beatHz: parseFloat(e.target.value) })}
              className="w-full accent-[#d99b38] cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between text-[11px] text-[#b8c1d1]">
              <span className="inline-flex items-center gap-1">
                <Volume2 className="w-3 h-3" /> Safe Gain
              </span>
              <span className="font-mono text-[#9de3c8]">
                {Math.round(config.volume * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.02}
              max={0.35}
              step={0.01}
              value={config.volume}
              onChange={(e) => onUpdateConfig({ volume: parseFloat(e.target.value) })}
              className="w-full accent-[#d99b38] cursor-pointer"
            />
          </label>
        </div>

        {/* Live Audio Actions */}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <button
            type="button"
            onClick={onToggleWave}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              isWavePlaying
                ? 'bg-[#3b2025] hover:bg-[#4e2830] border border-[#f87171]/40 text-[#fecaca]'
                : 'bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318]'
            }`}
          >
            {isWavePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Stop Binaural Wave</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play {pair.beatHz} Hz Wave</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onTestTlrCue}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#232b3d] hover:bg-[#2d364c] border border-white/12 text-xs font-medium text-white"
          >
            <Bell className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Fire TLR Reality Cue</span>
          </button>

          <span className="inline-flex items-center gap-1 text-[11px] text-[#9ca5b7]">
            <Headphones className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Stereo headphones recommended</span>
          </span>
        </div>
      </section>

      {/* Night REM-Window TLR Signal Scheduler */}
      <section className="rounded-xl bg-[#141924] border border-white/10 p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#d99b38]" />
            <h3 className="text-xs font-semibold text-white">
              Night REM-Window Signal Scheduler (Ultradian 90m Cycles)
            </h3>
          </div>
          {isNightArmed && scheduleStatus && (
            <span className="text-[11px] font-mono text-[#6ee7b7]">
              Armed · {scheduleStatus.cuesFired}/{scheduleStatus.totalCues} fired · Next:{' '}
              {formatCountdown(scheduleStatus.nextCueInSec)}
            </span>
          )}
        </div>

        {/* Ultradian 7.5h REM Timeline */}
        <div className="grid grid-cols-5 gap-1.5">
          {remWindows.map((win) => (
            <button
              key={win.cycle}
              type="button"
              onClick={() => onUpdateConfig({ firstCueDelayMin: win.startMin })}
              className={`rounded-lg px-2 py-2 border text-left transition-colors ${
                Math.abs(config.firstCueDelayMin - win.startMin) < 15
                  ? 'bg-[#2a2315] border-[#d99b38] text-white'
                  : win.recommendedForCue
                    ? 'bg-[#19232c] border-[#56b895]/30 text-[#d8e3ee] hover:border-[#d99b38]/50'
                    : 'bg-[#10141e] border-white/8 text-[#8f99ad] hover:border-white/20'
              }`}
            >
              <div className="text-[10px] font-mono font-semibold text-[#e6b35a]">
                REM #{win.cycle}
              </div>
              <div className="text-[10px] mt-0.5">{(win.startMin / 60).toFixed(1)}h</div>
              <div className="text-[10px] text-[#8f99ad]">{win.durationMin}m</div>
            </button>
          ))}
        </div>

        {/* Quick Timing Presets */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-[#8f99ad] inline-flex items-center gap-1 mr-1">
            <Clock className="w-3 h-3" /> First signal:
          </span>
          {[
            { label: '15s (Demo Test)', delayMin: 0.25, intervalMin: 0.25 },
            { label: '90m (REM #1)', delayMin: 80, intervalMin: 10 },
            { label: '4.5h (REM #3 Optimal)', delayMin: 240, intervalMin: 15 },
            { label: '6.0h (REM #4 Deep)', delayMin: 320, intervalMin: 15 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onUpdateConfig({
                  firstCueDelayMin: preset.delayMin,
                  cueIntervalMin: preset.intervalMin,
                })
              }
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                Math.abs(config.firstCueDelayMin - preset.delayMin) < 0.05
                  ? 'bg-[#d99b38] text-[#111318] font-semibold'
                  : 'bg-white/8 text-[#cbd2df] hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Conditioning & Delivery Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <label className="flex items-center gap-2 rounded-lg bg-[#10141e] border border-white/8 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.pairWithRehearsalAnomalies}
              onChange={(e) =>
                onUpdateConfig({ pairWithRehearsalAnomalies: e.target.checked })
              }
              className="accent-[#d99b38]"
            />
            <span className="text-[11px] text-[#dce2ee]">
              Pair cue with Rehearsal anomalies
            </span>
          </label>

          <label className="flex items-center gap-2 rounded-lg bg-[#10141e] border border-white/8 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.whisperIntention}
              onChange={(e) => onUpdateConfig({ whisperIntention: e.target.checked })}
              className="accent-[#d99b38]"
            />
            <span className="text-[11px] text-[#dce2ee]">
              Whisper intention after chime
            </span>
          </label>

          <label className="flex items-center gap-2 rounded-lg bg-[#10141e] border border-white/8 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.gentleGlowPulse}
              onChange={(e) => onUpdateConfig({ gentleGlowPulse: e.target.checked })}
              className="accent-[#d99b38]"
            />
            <span className="text-[11px] text-[#dce2ee]">
              Slow amber glow pulse
            </span>
          </label>
        </div>

        {/* Sleep-Onset Latency Offset + Effective First Cue */}
        <div className="rounded-lg bg-[#10141e] border border-white/8 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <label className="flex-1 space-y-1">
            <span className="flex justify-between text-[11px] text-[#b8c1d1]">
              <span>Sleep-Onset Offset (time to fall asleep)</span>
              <span className="font-mono text-[#d99b38]">+{config.sleepOnsetDelayMin}m</span>
            </span>
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={config.sleepOnsetDelayMin}
              onChange={(e) => onUpdateConfig({ sleepOnsetDelayMin: parseInt(e.target.value, 10) })}
              className="w-full accent-[#d99b38] cursor-pointer"
            />
          </label>
          <div className="text-[11px] font-mono text-[#9ca5b7] sm:text-right shrink-0">
            <div>
              Effective 1st cue:{' '}
              <span className="text-white">
                {computeEffectiveFirstCueMin(config) < 1
                  ? `${Math.round(computeEffectiveFirstCueMin(config) * 60)}s`
                  : `${(computeEffectiveFirstCueMin(config) / 60).toFixed(1)}h`}
              </span>
            </div>
            <div className="text-[10px] mt-0.5">
              Wake Lock:{' '}
              <span
                className={
                  wakeLockStatus === 'active'
                    ? 'text-[#6ee7b7]'
                    : wakeLockStatus === 'unsupported' || wakeLockStatus === 'denied'
                      ? 'text-[#fbbf24]'
                      : 'text-[#8f99ad]'
                }
              >
                {wakeLockStatus === 'active'
                  ? 'Active'
                  : wakeLockStatus === 'unsupported'
                    ? 'Unavailable (keep screen awake)'
                    : wakeLockStatus === 'denied'
                      ? 'Denied (check power settings)'
                      : 'Auto on Arm'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2.5 flex-wrap pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onToggleNightArm}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                isNightArmed
                  ? 'bg-[#3b2025] hover:bg-[#4e2830] border border-[#f87171]/40 text-[#fecaca]'
                  : 'bg-[#1b342b] hover:bg-[#234338] border border-[#56b895]/50 text-[#a7f3d0]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>
                {isNightArmed
                  ? 'Disarm Night REM Signal'
                  : `Arm Night Signal (${config.cueCount} cues)`}
              </span>
            </button>

            {onEnterBedsideMode && (
              <button
                type="button"
                onClick={onEnterBedsideMode}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d1018] hover:bg-[#171d2b] border border-white/14 text-xs font-medium text-[#e2e7f0] transition-colors"
              >
                <Moon className="w-3.5 h-3.5 text-[#d99b38]" />
                <span>Bedside Blackout</span>
              </button>
            )}

            {onStartWbtbSsild && (
              <button
                type="button"
                onClick={onStartWbtbSsild}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#251a1d] hover:bg-[#332227] border border-[#f87171]/35 text-xs font-medium text-[#fca5a5] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>WBTB + SSILD (4 Cycles)</span>
              </button>
            )}
          </div>

          <div className="text-[11px] text-[#9ca5b7]">
            {lastCueFiredAt
              ? `Last TLR cue fired: ${lastCueFiredAt}`
              : intention
                ? `Paired intention: "${intention}"`
                : 'Tip: Set your sleep intention in Evening & Rehearsal'}
          </div>
        </div>
      </section>

      {/* Honest Acoustic & Safety Notice */}
      <section className="rounded-xl bg-[#131722] border border-[#d99b38]/30 p-3.5 space-y-1.5 text-[11px] text-[#b7c0d1]">
        <div className="flex items-center gap-1.5 font-semibold text-[#e6b35a]">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>Honest Signal &amp; Safety Notes</span>
        </div>
        <p className="leading-relaxed">
          <strong>Targeted Lucidity Reactivation (TLR)</strong> works by pairing this exact gentle chime + 40 Hz stereo shimmer with your reality checks during evening rehearsal, then re-playing it softly during late-night REM windows (hours 4.5–7.5) so your sleeping brain recognizes the cue without waking.
        </p>
        <p className="flex items-start gap-1.5 text-[#9ca5b7] leading-relaxed">
          <ShieldAlert className="w-3.5 h-3.5 text-[#d99b38] shrink-0 mt-0.5" />
          <span>
            Without an external EEG headband, REM windows are timed from standard 90-minute ultradian cycles. Volume is soft-capped at 35%; stop immediately if uncomfortable, and keep visual glow off if photosensitive.
          </span>
        </p>
      </section>
    </div>
  );
}
