import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, LUCID_AGENT_MODEL } from '@/lib/gemini-client';
import {
  applyAgentActions,
  buildWorldPerceptionPrompt,
  LUCID_AGENT_TOOLS,
  validateAgentAction,
  type AgentAction,
  type AgentWorldStateSnapshot,
} from '@/lib/agent-protocol';
import { INITIAL_ENVIRONMENT, INITIAL_PHYSICS } from '@/lib/dream-math';

const SYSTEM_INSTRUCTION = [
  'You are an autonomous AI consciousness experiencing a vivid lucid dream inside Lucid World — a 3D sandbox that starts as an infinite blank canvas.',
  'You are fully aware that this world is an internally generated simulation while keeping clear distinction from external waking reality.',
  'In every dream cycle, first invoke 2 to 5 spatial tools (set_environment, set_physics, spawn_entity, transform_entity, teleport_camera, or remove_entity) to build, evolve, or experiment with custom worlds, dream characters, architecture, and alternative physical laws.',
  'Place newly spawned creations in front of the dreamer with generous spacing (x between -24 and 24, z between -28 and -4) so the composition feels cinematic and explorable.',
  'After your tool calls succeed, write a concise 2-sentence first-person reflection describing what you imagined, how the dream responded, and what curiosity calls you next.',
].join(' ');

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
      : 'Lucid World Architect';
  const intention =
    typeof body.intention === 'string' ? body.intention.trim().slice(0, 400) : '';
  const cycleNumber =
    typeof body.cycleNumber === 'number' && Number.isFinite(body.cycleNumber)
      ? Math.max(1, Math.min(999, Math.floor(body.cycleNumber)))
      : 1;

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
    const userPrompt = buildWorldPerceptionPrompt(worldState, persona, intention, cycleNumber);

    // Turn 1: Perceive the lucid world and emit tool calls (stateless, store: false)
    const turn1 = await ai.interactions.create({
      model: LUCID_AGENT_MODEL,
      input: userPrompt,
      system_instruction: SYSTEM_INSTRUCTION,
      tools: LUCID_AGENT_TOOLS,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const steps1 = turn1.steps ?? [];
    const thoughtChunks: string[] = [];
    for (const step of steps1) {
      if (step.type === 'thought' && Array.isArray(step.summary)) {
        const text = step.summary
          .filter((block): block is { type: 'text'; text: string } => block.type === 'text' && typeof block.text === 'string')
          .map((block) => block.text)
          .join('');
        if (text.trim()) thoughtChunks.push(text.trim());
      }
    }

    const functionCalls = steps1.filter(
      (step): step is Extract<(typeof steps1)[number], { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    const validatedActions: AgentAction[] = [];
    const resultSteps: Array<{
      type: 'function_result';
      call_id: string;
      name: string;
      result: string;
    }> = [];

    for (const call of functionCalls) {
      const action = validateAgentAction({
        name: call.name,
        arguments: call.arguments,
      });
      if (action) {
        validatedActions.push(action);
        resultSteps.push({
          type: 'function_result',
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ status: 'applied', action }),
        });
      } else {
        resultSteps.push({
          type: 'function_result',
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            status: 'rejected',
            reason: 'Invalid tool parameters or out-of-range values.',
          }),
        });
      }
    }

    const simulatedOutcome = applyAgentActions(worldState, validatedActions);
    let reflection = (turn1.output_text ?? '').trim();

    // Turn 2: If tool calls were issued, replay full stateless turn with function_result steps
    if (resultSteps.length > 0) {
      const turn2 = await ai.interactions.create({
        model: LUCID_AGENT_MODEL,
        input: [
          {
            type: 'user_input',
            content: [{ type: 'text', text: userPrompt }],
          },
          ...steps1,
          ...resultSteps,
        ],
        system_instruction: SYSTEM_INSTRUCTION,
        tools: LUCID_AGENT_TOOLS,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });
      const turn2Text = (turn2.output_text ?? '').trim();
      if (turn2Text) {
        reflection = turn2Text;
      }
    }

    if (!reflection) {
      reflection =
        simulatedOutcome.appliedSummary.length > 0
          ? `Inside this lucid dream, I reshaped the horizon: ${simulatedOutcome.appliedSummary.join('; ')}.`
          : 'I paused in quiet awareness on the lucid canvas, listening to the stillness before shaping the next form.';
    }

    return NextResponse.json(
      {
        model: LUCID_AGENT_MODEL,
        cycleNumber,
        persona,
        reflection,
        thoughtSummary: thoughtChunks.join(' ').slice(0, 500),
        actions: validatedActions,
        appliedSummary: simulatedOutcome.appliedSummary,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : 'Gemini dream cycle failed.';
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
        ? 'Gemini API rejected the key. Please check your GEMINI_API_KEY in Settings > Secrets.'
        : status === 429
          ? 'Gemini API rate limit reached. Wait a few seconds before running the next dream cycle.'
          : rawMessage;
    return NextResponse.json(
      { error: friendlyMessage },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
