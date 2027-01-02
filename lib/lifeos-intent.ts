import type { ArcProgressionState } from './lucid-arc-engine';
import {
  extractDreamSignProfile,
  type DreamSignItem,
  type DreamSignProfile,
  type NeuroLedgerEntry,
} from './neuro-ledger';

export type LifeOsDomain = 'lucidity' | 'creative' | 'personal' | 'health' | 'work';

export interface LifeOsGoal {
  id: string;
  title: string;
  domain: LifeOsDomain;
  currentState: string;
  idealState: string;
  dreamQuestion: string;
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
  targetLucidPer14Days: number;
  targetRecallRatePct: number;
  goals: LifeOsGoal[];
  verifications: WakingVerificationItem[];
  rawTelosMarkdown: string;
  updatedAt: string;
}

export interface CarryPredictionStats {
  journaledMornings: number;
  skippedMornings: number;
  avgCarryJournaled: number | null;
  avgCarrySkipped: number | null;
  carryDelta: number | null;
  entryChannelOpen: boolean;
  returnChannelOpen: boolean;
}

export interface LucidityHillClimbReport {
  fullLucid14d: number;
  semiLucid14d: number;
  totalJournals14d: number;
  targetLucidPer14Days: number;
  progressPct: number;
  recallStreakDays: number;
  catchRatePct: number;
  topDreamSigns: DreamSignItem[];
  carryPrediction: CarryPredictionStats;
  recommendedNextAction: string;
}

export interface LifeOsPulseExport {
  version: '1.0';
  source: 'lucid-world';
  generatedAt: string;
  principal: string;
  mission: string;
  anchor: number;
  skill: number;
  sleepIntention: string | null;
  lucidityHillClimb: LucidityHillClimbReport;
  carryPrediction: CarryPredictionStats;
  activeGoals: LifeOsGoal[];
  verifications: WakingVerificationItem[];
}

export function createDefaultLifeOsState(): LifeOsState {
  return {
    principalName: 'Dreamer',
    mission: 'Cultivate clear, stable lucid awareness and carry grounded insights back into waking life.',
    targetLucidPer14Days: 4,
    targetRecallRatePct: 80,
    goals: [
      {
        id: 'goal-lucid-core',
        title: 'Catch my top recurring dream sign from inside REM sleep',
        domain: 'lucidity',
        currentState: 'Building consistent morning recall & evening rehearsal',
        idealState: '4+ stable lucid dreams per 14 days with calm grounding',
        dreamQuestion: 'stabilize the scene and explore with calm curiosity',
        active: true,
      },
    ],
    verifications: [],
    rawTelosMarkdown: '',
    updatedAt: new Date().toISOString(),
  };
}

export function hydrateLifeOsState(raw: unknown): LifeOsState {
  const base = createDefaultLifeOsState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<LifeOsState>;
  return {
    principalName:
      typeof obj.principalName === 'string' && obj.principalName.trim()
        ? obj.principalName.trim()
        : base.principalName,
    mission: typeof obj.mission === 'string' ? obj.mission : base.mission,
    targetLucidPer14Days:
      typeof obj.targetLucidPer14Days === 'number' && obj.targetLucidPer14Days >= 1
        ? Math.min(28, Math.round(obj.targetLucidPer14Days))
        : base.targetLucidPer14Days,
    targetRecallRatePct:
      typeof obj.targetRecallRatePct === 'number' && obj.targetRecallRatePct >= 10
        ? Math.min(100, Math.round(obj.targetRecallRatePct))
        : base.targetRecallRatePct,
    goals: Array.isArray(obj.goals) ? obj.goals : base.goals,
    verifications: Array.isArray(obj.verifications) ? obj.verifications : [],
    rawTelosMarkdown: typeof obj.rawTelosMarkdown === 'string' ? obj.rawTelosMarkdown : '',
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
  };
}

function inferDomain(text: string): LifeOsDomain {
  const lower = text.toLowerCase();
  if (/lucid|dream|sleep|rem|recall/.test(lower)) return 'lucidity';
  if (/art|design|music|write|architect|build|create/.test(lower)) return 'creative';
  if (/health|exercise|calm|meditat|body/.test(lower)) return 'health';
  if (/work|business|code|ship|project|career/.test(lower)) return 'work';
  return 'personal';
}

/**
 * Parses standard `danielmiessler/LifeOS` `USER/TELOS/TELOS.md` markdown sections
 * (MISSION, GOALS, CHALLENGES / PROBLEMS, IDEAL STATE) into structured LifeOS records.
 */
export function parseTelosMarkdown(
  md: string
): Partial<Pick<LifeOsState, 'principalName' | 'mission' | 'goals'>> {
  const trimmed = md.trim();
  if (!trimmed) {
    return { mission: '', goals: [] };
  }

  let principalName: string | undefined;
  const h1Match = /^#\s+TELOS\s*[—\-:|]\s*(.+)$/im.exec(trimmed);
  if (h1Match && h1Match[1].trim()) {
    principalName = h1Match[1].trim();
  }

  const sections = new Map<string, string[]>();
  let currentSection = '';
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const heading = /^#{2,3}\s+(.+)$/.exec(rawLine.trim());
    if (heading) {
      currentSection = heading[1].trim().toUpperCase();
      if (!sections.has(currentSection)) sections.set(currentSection, []);
      continue;
    }
    if (currentSection) {
      sections.get(currentSection)?.push(rawLine);
    }
  }

  const cleanBlock = (keys: string[]): string => {
    for (const k of keys) {
      const found = [...sections.entries()].find(([name]) => name.includes(k));
      if (found) {
        return found[1]
          .map((l) => l.trim())
          .filter(Boolean)
          .join(' ');
      }
    }
    return '';
  };

  const extractBullets = (keys: string[]): string[] => {
    const out: string[] = [];
    for (const [name, lines] of sections.entries()) {
      if (!keys.some((k) => name.includes(k))) continue;
      for (const line of lines) {
        const m = /^(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line.trim());
        if (m && m[1].trim()) {
          out.push(m[1].trim());
        }
      }
    }
    return out;
  };

  const mission = cleanBlock(['MISSION', 'PURPOSE']);
  const idealGlobal = cleanBlock(['IDEAL STATE', 'VISION']) || 'Clear waking alignment';
  const challenges = extractBullets(['CHALLENGE', 'PROBLEM']);
  const goalBullets = extractBullets(['GOAL', 'OBJECTIVE', 'PROJECT']);

  const goals: LifeOsGoal[] = goalBullets.slice(0, 10).map((title, idx) => ({
    id: `telos-goal-${idx + 1}`,
    title,
    domain: inferDomain(title),
    currentState: challenges[idx] ?? 'In progress',
    idealState: idealGlobal,
    dreamQuestion: title.toLowerCase(),
    active: idx === 0,
  }));

  return {
    ...(principalName ? { principalName } : {}),
    mission,
    goals,
  };
}

/**
 * Distills tonight's concise MILD / TLR intention combining the user's primary
 * active LifeOS goal and #1 recurring NeuroVault dream sign.
 */
export function buildNightlyIntention(
  lifeOs: LifeOsState,
  profile: DreamSignProfile
): string {
  const activeGoal = lifeOs.goals.find((g) => g.active) ?? lifeOs.goals[0];
  const topSign =
    profile.topSigns.find((s) => s.kind === 'anomaly') ?? profile.topSigns[0];

  const signClause = topSign
    ? `Next time I notice "${topSign.text}"`
    : 'Next time something feels slightly out of place';
  const goalClause = activeGoal?.dreamQuestion?.trim()
    ? `and ${activeGoal.dreamQuestion.trim()}`
    : 'and calmly ground my awareness';

  return `${signClause}, I will recognize I am dreaming ${goalClause}.`;
}

export function estimateEntryRecallScore(entry: NeuroLedgerEntry): number {
  if (typeof entry.metadata?.recall_score === 'number' && Number.isFinite(entry.metadata.recall_score)) {
    return Math.max(0, Math.min(1, entry.metadata.recall_score));
  }
  if (entry.metadata?.journaled === false) return 0.15;
  const words = entry.content.trim().split(/\s+/).filter(Boolean).length;
  const detail = Math.min(1, words / 35);
  const signCount =
    (entry.metadata?.anomalies?.length ?? 0) +
    (entry.metadata?.places?.length ?? 0) +
    (entry.metadata?.figures?.length ?? 0);
  const signBonus = Math.min(0.25, signCount * 0.08);
  const lucidBonus = entry.metadata?.lucid ? 0.2 : entry.metadata?.lucidity_level === 'semi' ? 0.1 : 0;
  return Math.round(Math.min(1, 0.35 + 0.45 * detail + signBonus + lucidBonus) * 1000) / 1000;
}

/**
 * Implements the 4D <-> 5D classical-channel prediction test from `quantum_link/bridge.py`:
 * compares average dream-state carry on journaled mornings vs. skipped mornings.
 */
export function computeCarryPrediction(
  chain: NeuroLedgerEntry[],
  hasEveningIntention = false
): CarryPredictionStats {
  const journaledScores: number[] = [];
  const skippedScores: number[] = [];

  for (const entry of chain) {
    if (entry.speaker_role !== 'human') continue;
    if (!entry.tags.includes('dream:real_journal')) continue;
    const score = estimateEntryRecallScore(entry);
    if (entry.metadata?.journaled === false) {
      skippedScores.push(score);
    } else {
      journaledScores.push(score);
    }
  }

  const avgJ =
    journaledScores.length > 0
      ? Math.round((journaledScores.reduce((a, b) => a + b, 0) / journaledScores.length) * 1000) / 1000
      : null;
  const avgS =
    skippedScores.length > 0
      ? Math.round((skippedScores.reduce((a, b) => a + b, 0) / skippedScores.length) * 1000) / 1000
      : null;
  const delta =
    avgJ !== null && avgS !== null ? Math.round((avgJ - avgS) * 1000) / 1000 : null;

  return {
    journaledMornings: journaledScores.length,
    skippedMornings: skippedScores.length,
    avgCarryJournaled: avgJ,
    avgCarrySkipped: avgS,
    carryDelta: delta,
    entryChannelOpen: hasEveningIntention,
    returnChannelOpen: journaledScores.length > 0,
  };
}

function dayKeyUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function computeLucidityHillClimb(
  chain: NeuroLedgerEntry[],
  lifeOs: LifeOsState,
  arcState: ArcProgressionState,
  nowMs = Date.now()
): LucidityHillClimbReport {
  const windowStartMs = nowMs - 14 * 86_400_000;
  let fullLucid14d = 0;
  let semiLucid14d = 0;
  let totalJournals14d = 0;
  const journaledDays = new Set<string>();

  for (const entry of chain) {
    if (entry.speaker_role !== 'human') continue;
    if (!entry.tags.includes('dream:real_journal')) continue;
    const tsMs = Date.parse(entry.timestamp_utc);
    if (!Number.isFinite(tsMs)) continue;

    if (entry.metadata?.journaled !== false) {
      journaledDays.add(dayKeyUtc(tsMs));
    }

    if (tsMs >= windowStartMs && tsMs <= nowMs + 86_400_000) {
      if (entry.metadata?.journaled !== false) {
        totalJournals14d += 1;
      }
      if (entry.metadata?.lucid || entry.metadata?.lucidity_level === 'full') {
        fullLucid14d += 1;
      } else if (entry.metadata?.lucidity_level === 'semi' || entry.tags.includes('dream:semi_lucid')) {
        semiLucid14d += 1;
      }
    }
  }

  // Compute consecutive journaled morning recall streak ending today or yesterday
  let recallStreakDays = 0;
  const todayKey = dayKeyUtc(nowMs);
  const yesterdayKey = dayKeyUtc(nowMs - 86_400_000);
  let cursorMs = journaledDays.has(todayKey)
    ? nowMs
    : journaledDays.has(yesterdayKey)
      ? nowMs - 86_400_000
      : null;

  while (cursorMs !== null && journaledDays.has(dayKeyUtc(cursorMs))) {
    recallStreakDays += 1;
    cursorMs -= 86_400_000;
  }

  const target = Math.max(1, lifeOs.targetLucidPer14Days);
  const weightedLucid = fullLucid14d + 0.5 * semiLucid14d;
  const progressPct = Math.min(100, Math.round((weightedLucid / target) * 100));

  const caught = arcState.bridge.caughtAnomalies;
  const missed = arcState.bridge.missedAnomalies;
  const catchRatePct = caught + missed > 0 ? Math.round((caught / (caught + missed)) * 100) : 0;

  const profile = extractDreamSignProfile(chain, nowMs);
  const topDreamSigns = profile.topSigns.slice(0, 5);
  const carryPrediction = computeCarryPrediction(chain, Boolean(arcState.bridge.intention));

  let recommendedNextAction = 'Set tonight’s MILD intention and run 1 Blind 3D evening rehearsal.';
  if (recallStreakDays === 0) {
    recommendedNextAction =
      'Open the return classical channel first: log a 15-second morning dream note immediately upon waking.';
  } else if (!arcState.bridge.intention) {
    recommendedNextAction =
      'Open the entry classical channel: distill your TELOS goal + top dream sign into tonight’s sleep intention.';
  } else if (topDreamSigns.length > 0) {
    recommendedNextAction = `Your top sign "${topDreamSigns[0].text}" appeared ${topDreamSigns[0].count}× — run a Blind 3D rehearsal and arm WBTB/TLR for Cycle 3 REM.`;
  }

  return {
    fullLucid14d,
    semiLucid14d,
    totalJournals14d,
    targetLucidPer14Days: target,
    progressPct,
    recallStreakDays,
    catchRatePct,
    topDreamSigns,
    carryPrediction,
    recommendedNextAction,
  };
}

export function exportLifeOsPulseState(
  lifeOs: LifeOsState,
  arcState: ArcProgressionState,
  chain: NeuroLedgerEntry[],
  nowMs = Date.now()
): LifeOsPulseExport {
  const hillClimb = computeLucidityHillClimb(chain, lifeOs, arcState, nowMs);
  return {
    version: '1.0',
    source: 'lucid-world',
    generatedAt: new Date(nowMs).toISOString(),
    principal: lifeOs.principalName,
    mission: lifeOs.mission,
    anchor: Math.round(arcState.anchor * 1000) / 1000,
    skill: Math.round(arcState.skill * 1000) / 1000,
    sleepIntention: arcState.bridge.intention,
    lucidityHillClimb: hillClimb,
    carryPrediction: hillClimb.carryPrediction,
    activeGoals: lifeOs.goals.filter((g) => g.active),
    verifications: lifeOs.verifications,
  };
}
