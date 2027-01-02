import type { DreamEntity, Vec3 } from './dream-types';
import type { DreamWorld5D } from './lucid-arc-engine';

export type AnomalyEffectKind =
  | 'text_mutate'
  | 'horizon_tilt'
  | 'reverse_time'
  | 'peripheral_shift';

export interface ActiveAnomalyVisual {
  placeName: string;
  description: string;
  position: Vec3;
  effect: AnomalyEffectKind;
  seed: number;
}

export interface LookAwayTrackerState {
  wasLooking: boolean;
  hasSeenOnce?: boolean;
  mutationIndex: number;
}

export type CharacterPromptId = 'are_we_dreaming' | 'place_meaning' | 'dream_sign';

export function classifyAnomalyEffect(description: string): AnomalyEffectKind {
  const lower = description.toLowerCase();
  if (/text|book|read|sign|word|letter|phone|screen/.test(lower)) {
    return 'text_mutate';
  }
  if (/gravity|tilt|lean|sideways|fall|weight|float|lift/.test(lower)) {
    return 'horizon_tilt';
  }
  if (/clock|counter-clockwise|backward|reverse|mirror|reflect|echo/.test(lower)) {
    return 'reverse_time';
  }
  return 'peripheral_shift';
}

export function getPlaqueVariants(placeName: string, description: string): readonly string[] {
  const shortPlace = placeName.slice(0, 20).toUpperCase();
  const shortHint = description.slice(0, 24).toUpperCase();
  return [
    `03:14 · ${shortPlace}`,
    `83:91 · ${shortPlace.split('').reverse().join('').slice(0, 14)}`,
    `ARE YOU DREAMING?`,
    `04:77 · ${shortHint}`,
  ];
}

/**
 * Hysteresis look-away detector (dot > 0.72 = looking directly, dot < 0.45 = looked away).
 * Prevents jitter near the boundary and increments mutationIndex once each time the dreamer
 * looks away and then rereads the plaque.
 */
export function stepLookAwayHysteresis(
  state: LookAwayTrackerState,
  dotProduct: number
): { next: LookAwayTrackerState; mutated: boolean } {
  const seenBefore = state.hasSeenOnce ?? (state.wasLooking || state.mutationIndex > 0);

  if (!state.wasLooking && dotProduct > 0.72) {
    if (seenBefore) {
      return {
        next: {
          wasLooking: true,
          hasSeenOnce: true,
          mutationIndex: state.mutationIndex + 1,
        },
        mutated: true,
      };
    }
    return {
      next: {
        wasLooking: true,
        hasSeenOnce: true,
        mutationIndex: state.mutationIndex,
      },
      mutated: false,
    };
  }

  if (state.wasLooking && dotProduct < 0.45) {
    return {
      next: {
        wasLooking: false,
        hasSeenOnce: true,
        mutationIndex: state.mutationIndex,
      },
      mutated: false,
    };
  }

  return {
    next: {
      wasLooking: state.wasLooking,
      hasSeenOnce: seenBefore,
      mutationIndex: state.mutationIndex,
    },
    mutated: false,
  };
}

export function computeCameraRollTarget(
  effect: AnomalyEffectKind | null,
  reducedMotion: boolean
): number {
  if (reducedMotion || effect !== 'horizon_tilt') return 0;
  return 0.14; // ~8 degrees: perceptually uncanny without nausea
}

export function computeInstabilityEffects(
  instability: number,
  reducedMotion: boolean
): {
  fogMultiplier: number;
  vignetteOpacity: number;
  swayAmplitude: number;
  audioLowpassHz: number;
} {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(instability) ? instability : 0));
  const active = clamped > 0.15 ? clamped : 0;
  return {
    fogMultiplier: Math.round((1 + active * 1.4) * 1000) / 1000,
    vignetteOpacity: Math.round(active * 0.55 * 1000) / 1000,
    swayAmplitude: reducedMotion ? 0 : Math.round(active * 0.045 * 10000) / 10000,
    audioLowpassHz: Math.round(2400 - clamped * 1950),
  };
}

export function generateCharacterDreamReply(params: {
  characterName: string;
  characterKind: DreamEntity['kind'];
  promptId: CharacterPromptId;
  activeDream: DreamWorld5D | null;
  topDreamSigns: string[];
  intention: string | null;
}): string {
  const { characterName, characterKind, promptId, activeDream, topDreamSigns, intention } = params;
  const topSign = topDreamSigns[0];
  const currentPlace = activeDream
    ? activeDream.places[activeDream.currentPlaceIndex]?.name ?? 'this threshold'
    : 'this open canvas';

  if (promptId === 'are_we_dreaming') {
    if (activeDream?.phase === 'lucid') {
      return `${characterName} pauses and smiles quietly: "You already noticed. We are inside ${currentPlace}, and your real body rests safely in 4D—keep your hands steady so the horizon holds."`;
    }
    if (characterKind === 'stag') {
      return `${characterName} tilts its antlers toward the sky: look twice at the text and shadows around ${currentPlace}—in waking life, nothing shifts when you look away.`;
    }
    return `${characterName} studies you calmly: "Ask yourself how you arrived at ${currentPlace}, and reread the nearest sign twice. If it changes, you are dreaming."`;
  }

  if (promptId === 'place_meaning') {
    const theme = activeDream?.theme ?? 'unwritten imagination';
    const intentLine = intention
      ? ` Your waking anchor carries: "${intention.slice(0, 90)}".`
      : '';
    return `${characterName} gestures around ${currentPlace}: "This place is a 5D reflection of '${theme}'. Notice what feels familiar from your waking day."${intentLine}`;
  }

  // dream_sign
  if (topSign) {
    return `${characterName} holds out a lantern glow: "Your memory ledger keeps returning to '${topSign}'. Tonight in real sleep, treat '${topSign}' as your bell to stop and check reality."`;
  }
  return `${characterName} whispers: "Log your next morning dream into NeuroVault so I can mirror your real recurring dream signs right here in rehearsal."`;
}
