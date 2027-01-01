import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, LUCID_AGENT_MODEL } from '@/lib/gemini-client';
import {
  ALLOWED_ATMOSPHERES,
  ALLOWED_ENTITY_KINDS,
  ALLOWED_FINISHES,
  ALLOWED_TERRAINS,
  ALLOWED_WEATHER,
  buildWorldPerceptionPrompt,
  validateAgentActionBatch,
  type AgentWorldStateSnapshot,
} from '@/lib/agent-protocol';
import {
  evaluateDreamerBranches,
  type DreamerCandidateInput,
} from '@/lib/dreamer-world-model';
import { INITIAL_ENVIRONMENT, INITIAL_PHYSICS } from '@/lib/dream-math';

const IMAGINATION_SYSTEM_INSTRUCTION = [
  'You are the Latent World-Model Actor inside a Dreamer-style lucid dreaming AI agent.',
  'Given the current 3D Lucid World observation, propose exactly 3 distinct, contrasting imagined future branches (Branch A, Branch B, Branch C) to simulate BEFORE acting in the real 3D scene.',
  'Make each branch genuinely different: e.g. one architectural/monumental, one daring alternative-physics experiment (zero-G, inverted gravity, or spatial warp), and one living ecosystem or symbolic character encounter.',
  'Each branch must contain 2 to 5 valid actions using only these action types: "set_environment", "set_physics", "spawn_entity", "transform_entity", "remove_entity", "teleport_camera".',
  `Valid entity kinds: ${ALLOWED_ENTITY_KINDS.join(', ')}.`,
  `Valid finishes: ${ALLOWED_FINISHES.join(', ')}.`,
  `Valid atmospheres: ${ALLOWED_ATMOSPHERES.join(', ')}. Valid terrains: ${ALLOWED_TERRAINS.join(', ')}. Valid weather: ${ALLOWED_WEATHER.join(', ')}.`,
  'Place newly spawned entities between x=-22..22 and z=-28..-6 with at least 5 meters spacing between objects.',
].join(' ');

const IMAGINATION_SCHEMA = {
  type: 'object',
  properties: {
    branches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Short branch title (e.g. Branch A · Astral Citadel).' },
          hypothesis: { type: 'string', description: 'One-sentence prediction of how this imagined dream branch will feel.' },
          actions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: ['set_environment', 'set_physics', 'spawn_entity', 'transform_entity', 'remove_entity', 'teleport_camera'],
                },
                kind: { type: 'string', enum: [...ALLOWED_ENTITY_KINDS] },
                name: { type: 'string' },
                x: { type: 'number' },
                y: { type: 'number' },
                z: { type: 'number' },
                scale: { type: 'number' },
                finish: { type: 'string', enum: [...ALLOWED_FINISHES] },
                atmosphere: { type: 'string', enum: [...ALLOWED_ATMOSPHERES] },
                terrain: { type: 'string', enum: [...ALLOWED_TERRAINS] },
                weather: { type: 'string', enum: [...ALLOWED_WEATHER] },
                spontaneousDrift: { type: 'boolean' },
                gravity: { type: 'number' },
                timeScale: { type: 'number' },
                spatialWarp: { type: 'number' },
                targetNameOrId: { type: 'string' },
                note: { type: 'string' },
              },
              required: ['type'],
            },
          },
        },
        required: ['label', 'hypothesis', 'actions'],
      },
    },
  },
  required: ['branches'],
};

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'JSON request body required.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const persona =
    typeof body.persona === 'string' && body.persona.trim()
      ? body.persona.trim().slice(0, 120)
      : 'Dreamer World-Model Agent';
  const intention =
    typeof body.intention === 'string' ? body.intention.trim().slice(0, 400) : '';
  const horizonSteps =
    typeof body.horizonSteps === 'number' && Number.isFinite(body.horizonSteps)
      ? Math.max(3, Math.min(20, Math.floor(body.horizonSteps)))
      : 8;

  const rawState =
    body.worldState && typeof body.worldState === 'object'
      ? (body.worldState as Partial<AgentWorldStateSnapshot>)
      : {};

  const worldState: AgentWorldStateSnapshot = {
    entities: Array.isArray(rawState.entities) ? rawState.entities.slice(0, 48) : [],
    environment: rawState.environment ?? { ...INITIAL_ENVIRONMENT },
    physics: rawState.physics ?? { ...INITIAL_PHYSICS },
    lucidityScore:
      typeof rawState.lucidityScore === 'number' && Number.isFinite(rawState.lucidityScore)
        ? rawState.lucidityScore
        : 88,
  };

  try {
    const ai = getGeminiClient();
    const prompt = [
      buildWorldPerceptionPrompt(worldState, persona, intention, 1),
      `IMAGINATION ROLLOUT HORIZON: H=${horizonSteps} forward simulation steps.`,
      'Return JSON with 3 contrasting candidate dream branches to simulate and score before manifesting.',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: LUCID_AGENT_MODEL,
      input: prompt,
      system_instruction: IMAGINATION_SYSTEM_INSTRUCTION,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: IMAGINATION_SCHEMA,
      },
      store: false,
    });

    const rawJson = (interaction.output_text ?? '').trim();
    if (!rawJson) {
      throw new Error('Gemini returned an empty imagination payload.');
    }

    const parsed = JSON.parse(rawJson) as {
      branches?: Array<{ label?: unknown; hypothesis?: unknown; actions?: unknown }>;
    };

    const rawBranches = Array.isArray(parsed.branches) ? parsed.branches.slice(0, 3) : [];
    const candidates: DreamerCandidateInput[] = [];

    for (let i = 0; i < rawBranches.length; i++) {
      const b = rawBranches[i];
      const { actions } = validateAgentActionBatch(b?.actions);
      if (actions.length === 0) continue;
      const label =
        typeof b?.label === 'string' && b.label.trim()
          ? b.label.trim().slice(0, 60)
          : `Imagined Branch ${String.fromCharCode(65 + i)}`;
      const hypothesis =
        typeof b?.hypothesis === 'string' && b.hypothesis.trim()
          ? b.hypothesis.trim().slice(0, 220)
          : 'Simulated future branch inside the latent world model.';
      candidates.push({
        id: `gem-branch-${Date.now()}-${i}`,
        label,
        hypothesis,
        actions,
      });
    }

    if (candidates.length === 0) {
      return NextResponse.json(
        { error: 'Gemini did not propose any valid spatial actions for imagination rollout.' },
        { status: 422, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const evaluation = evaluateDreamerBranches(worldState, candidates, horizonSteps);

    return NextResponse.json(
      {
        model: LUCID_AGENT_MODEL,
        horizonSteps,
        ...evaluation,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : 'Gemini imagination rollout failed.';
    const status =
      rawMessage.includes('GEMINI_API_KEY')
        ? 503
        : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
          ? 429
          : rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')
            ? 403
            : 500;
    const friendlyMessage =
      status === 403
        ? 'Gemini API rejected the key. Check GEMINI_API_KEY in Settings > Secrets, or use Simulate 3 Local Futures.'
        : status === 429
          ? 'Gemini rate limit reached. Wait a moment or use Simulate 3 Local Futures.'
          : rawMessage;
    return NextResponse.json(
      { error: friendlyMessage },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
