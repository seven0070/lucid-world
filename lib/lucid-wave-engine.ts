export type WavePresetId =
  | 'tlr_40hz_chime'
  | 'gamma_40hz'
  | 'theta_6hz'
  | 'alpha_10hz';

export interface WavePreset {
  id: WavePresetId;
  label: string;
  band: string;
  baseHz: number;
  beatHz: number;
  description: string;
  idealPhase: 'evening_rehearsal' | 'rem_night' | 'hypnagogic';
}

export const WAVE_PRESETS: readonly WavePreset[] = [
  {
    id: 'tlr_40hz_chime',
    label: '40 Hz Gamma + TLR Cue',
    band: 'Gamma · Targeted Lucidity Reactivation',
    baseHz: 200,
    beatHz: 40,
    description:
      'Pairs a soft 3-note harmonic reality-check chime with a 40 Hz stereo gamma pulse for evening conditioning and REM signalling.',
    idealPhase: 'rem_night',
  },
  {
    id: 'gamma_40hz',
    label: '40 Hz Lucid Gamma',
    band: 'Gamma (40 Hz)',
    baseHz: 200,
    beatHz: 40,
    description:
      'Steady 200 Hz (L) / 240 Hz (R) binaural beat targeting the 40 Hz frequency linked to metacognitive awareness during REM.',
    idealPhase: 'rem_night',
  },
  {
    id: 'theta_6hz',
    label: '6 Hz REM Theta Drift',
    band: 'Theta (6 Hz)',
    baseHz: 180,
    beatHz: 6,
    description:
      'Gentle 180 Hz (L) / 186 Hz (R) theta binaural carrier for evening wind-down and hypnagogic transition into sleep.',
    idealPhase: 'hypnagogic',
  },
  {
    id: 'alpha_10hz',
    label: '10 Hz Rehearsal Alpha',
    band: 'Alpha (10 Hz)',
    baseHz: 210,
    beatHz: 10,
    description:
      'Calm 210 Hz (L) / 220 Hz (R) relaxed-focus wave for evening sensory rehearsal and setting your sleep intention.',
    idealPhase: 'evening_rehearsal',
  },
] as const;

export interface BinauralPair {
  leftHz: number;
  rightHz: number;
  beatHz: number;
}

export interface RemWindow {
  cycle: number;
  startMin: number;
  endMin: number;
  durationMin: number;
  /** Cycles 3-5 (hours 4.5 to 7.5) have the longest REM periods and highest lucidity yield */
  recommendedForCue: boolean;
  label: string;
}

export interface CueScheduleStatus {
  totalCues: number;
  cuesFired: number;
  nextCueInSec: number | null;
  completed: boolean;
}

export interface NightSignalConfig {
  presetId: WavePresetId;
  baseHz: number;
  beatHz: number;
  /** Safe normalized volume: strictly capped between 0.02 and 0.35 */
  volume: number;
  /** Estimated minutes to fall asleep before counting ultradian REM cycles (0..60) */
  sleepOnsetDelayMin: number;
  /** Delay before first REM-window signal in minutes (e.g. 270 min = 4.5 hours, or 0.25 min for quick test) */
  firstCueDelayMin: number;
  /** Interval between subsequent gentle REM cue pulses in minutes */
  cueIntervalMin: number;
  /** Number of cue pulses to deliver across the REM window */
  cueCount: number;
  /** Pair a soft warm screen-glow pulse with the audio cue (off by default for safety) */
  gentleGlowPulse: boolean;
  /** Gently whisper the sleep intention via SpeechSynthesis after the chime */
  whisperIntention: boolean;
  /** Automatically play the TLR chime during evening rehearsal when encountering an anomaly */
  pairWithRehearsalAnomalies: boolean;
}

export const DEFAULT_NIGHT_SIGNAL_CONFIG: NightSignalConfig = {
  presetId: 'tlr_40hz_chime',
  baseHz: 200,
  beatHz: 40,
  volume: 0.14,
  sleepOnsetDelayMin: 20,
  firstCueDelayMin: 270, // 4.5 hours -> Cycle 3 REM onset
  cueIntervalMin: 15,
  cueCount: 4,
  gentleGlowPulse: false,
  whisperIntention: false,
  pairWithRehearsalAnomalies: true,
};

export type TlrCueOutcome = 'heard_in_dream' | 'woke_me_up' | 'missed';

export interface SsildPhase {
  id: 'sight' | 'sound' | 'body';
  label: string;
  durationSec: number;
  instruction: string;
}

export const SSILD_PHASES: readonly SsildPhase[] = [
  {
    id: 'sight',
    label: 'Sight (Closed Eyes)',
    durationSec: 30,
    instruction:
      'Keep your eyes gently closed and rest attention on faint shapes, colors, or darkness behind your eyelids without straining.',
  },
  {
    id: 'sound',
    label: 'Sound (Ambient Listening)',
    durationSec: 30,
    instruction:
      'Shift attention to quiet ambient sounds—room air, distant hum, or inner quiet—without labeling or forcing anything.',
  },
  {
    id: 'body',
    label: 'Body (Weight & Touch)',
    durationSec: 30,
    instruction:
      'Notice the weight of your limbs on the mattress, air on your skin, and subtle tingling or floating sensations.',
  },
] as const;

export function computeEffectiveFirstCueMin(
  config: Pick<NightSignalConfig, 'firstCueDelayMin' | 'sleepOnsetDelayMin'>
): number {
  const base = Number.isFinite(config.firstCueDelayMin) ? config.firstCueDelayMin : 270;
  // Preserve rapid demo tests (< 1 min) without adding sleep latency
  if (base < 1) return base;
  const onset = Math.max(
    0,
    Math.min(90, Number.isFinite(config.sleepOnsetDelayMin) ? config.sleepOnsetDelayMin : 0)
  );
  return Math.round((base + onset) * 100) / 100;
}

export function tuneTlrFromOutcome(
  config: NightSignalConfig,
  outcome: TlrCueOutcome
): { nextConfig: NightSignalConfig; summary: string } {
  if (outcome === 'heard_in_dream') {
    return {
      nextConfig: { ...config },
      summary: `Locked in optimal TLR settings (${Math.round(config.volume * 100)}% gain, ${config.firstCueDelayMin}m REM target).`,
    };
  }
  if (outcome === 'woke_me_up') {
    const nextVol = clampVolume(config.volume - 0.03);
    return {
      nextConfig: { ...config, volume: nextVol },
      summary: `Lowered TLR cue volume to ${Math.round(nextVol * 100)}% so future cues enter REM without waking you.`,
    };
  }
  // missed -> nudge volume gently up (still <= 0.35) and shift REM window +10 min toward later deeper REM
  const nextVol = clampVolume(config.volume + 0.02);
  const nextDelay =
    config.firstCueDelayMin >= 1
      ? Math.max(60, Math.min(420, Math.round(config.firstCueDelayMin + 10)))
      : config.firstCueDelayMin;
  return {
    nextConfig: { ...config, volume: nextVol, firstCueDelayMin: nextDelay },
    summary: `Nudged TLR gain to ${Math.round(nextVol * 100)}% and shifted REM target to ${nextDelay}m to catch longer late-night REM.`,
  };
}

export function clampVolume(vol: number): number {
  if (!Number.isFinite(vol)) return 0.14;
  return Math.max(0.02, Math.min(0.35, Math.round(vol * 1000) / 1000));
}

export function computeBinauralPair(baseHz: number, beatHz: number): BinauralPair {
  const safeBase = Math.max(80, Math.min(440, Math.round(baseHz * 10) / 10));
  const safeBeat = Math.max(1, Math.min(60, Math.round(beatHz * 10) / 10));
  return {
    leftHz: safeBase,
    rightHz: Math.round((safeBase + safeBeat) * 10) / 10,
    beatHz: safeBeat,
  };
}

/**
 * Computes standard 90-minute human ultradian sleep cycles and estimated REM windows.
 * REM duration lengthens across the night (~10m -> 20m -> 30m -> 40m -> 50m).
 */
export function computeUltradianRemWindows(totalSleepHours = 7.5): RemWindow[] {
  const totalMin = Math.max(90, Math.min(600, Math.round(totalSleepHours * 60)));
  const cycleLen = 90;
  const cycleCount = Math.floor(totalMin / cycleLen);
  const remDurations = [10, 20, 30, 40, 48, 50];

  const windows: RemWindow[] = [];
  for (let i = 0; i < cycleCount; i++) {
    const cycleEnd = (i + 1) * cycleLen;
    const dur = remDurations[Math.min(i, remDurations.length - 1)];
    const startMin = cycleEnd - dur;
    const hours = (startMin / 60).toFixed(1);
    windows.push({
      cycle: i + 1,
      startMin,
      endMin: cycleEnd,
      durationMin: dur,
      recommendedForCue: i + 1 >= 3,
      label: `REM #${i + 1} (${hours}h · ${dur}m)`,
    });
  }
  return windows;
}

/**
 * Pure waveform sampler for oscilloscope visualization (normalized -1..1).
 * Scales carrier visually so both the carrier ripple and beat envelope are legible.
 */
export function sampleBinauralEnvelope(
  tSec: number,
  baseHz: number,
  beatHz: number
): { left: number; right: number; combined: number; envelope: number } {
  const pair = computeBinauralPair(baseHz, beatHz);
  // Visual scaling factor keeps the oscilloscope smooth and readable at 60fps
  const visualScale = 0.04;
  const left = Math.sin(2 * Math.PI * pair.leftHz * visualScale * tSec);
  const right = Math.sin(2 * Math.PI * pair.rightHz * visualScale * tSec);
  const combined = (left + right) * 0.5;
  const envelope = Math.abs(Math.cos(Math.PI * pair.beatHz * visualScale * tSec));
  return { left, right, combined, envelope };
}

/**
 * Pure countdown evaluator for the Night REM-window TLR cue scheduler.
 */
export function evaluateCueSchedule(
  elapsedSec: number,
  firstCueDelayMin: number,
  cueIntervalMin: number,
  cueCount: number
): CueScheduleStatus {
  const totalCues = Math.max(1, Math.min(12, Math.floor(cueCount)));
  const firstSec = Math.max(5, Math.round(firstCueDelayMin * 60));
  const intervalSec = Math.max(5, Math.round(cueIntervalMin * 60));

  if (elapsedSec < firstSec) {
    return {
      totalCues,
      cuesFired: 0,
      nextCueInSec: Math.ceil(firstSec - elapsedSec),
      completed: false,
    };
  }

  const cuesFired = Math.min(
    totalCues,
    1 + Math.floor((elapsedSec - firstSec) / intervalSec)
  );
  if (cuesFired >= totalCues) {
    return {
      totalCues,
      cuesFired: totalCues,
      nextCueInSec: null,
      completed: true,
    };
  }

  const nextCueAt = firstSec + cuesFired * intervalSec;
  return {
    totalCues,
    cuesFired,
    nextCueInSec: Math.max(0, Math.ceil(nextCueAt - elapsedSec)),
    completed: false,
  };
}

export function formatCountdown(totalSec: number | null): string {
  if (totalSec === null) return 'Complete';
  const clamped = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}
