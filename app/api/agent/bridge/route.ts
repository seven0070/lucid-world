import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateBridgeSession,
  drainPendingAgentCommands,
  enqueueExternalAgentCommands,
  extractBearerToken,
  syncReplayBuffer,
  syncViewportWorldState,
} from '@/lib/agent-bridge-store';
import {
  LUCID_AGENT_TOOLS,
  validateAgentActionBatch,
  type AgentThoughtEntry,
  type AgentWorldStateSnapshot,
} from '@/lib/agent-protocol';
import { encodeLatentState, type EpisodeTransition } from '@/lib/dreamer-world-model';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  // Public read-only tool schema discovery for external AI agents / MCP / tool-calling frameworks
  if (searchParams.get('schema') === '1') {
    return NextResponse.json(
      {
        protocol: 'lucid-world-agent-bridge/v1',
        description:
          'Perceive and build custom 3D worlds in Lucid World as an autonomous lucid-dreaming AI agent.',
        auth: 'Authorization: Bearer <sessionToken>',
        endpoints: {
          perceive: 'GET /api/agent/bridge?sessionId=<sessionId>',
          replay: 'GET /api/agent/bridge?sessionId=<sessionId>&replay=1',
          act: 'POST /api/agent/bridge',
          imagine: 'POST /api/agent/imagine',
          schema: 'GET /api/agent/bridge?schema=1',
        },
        tools: LUCID_AGENT_TOOLS,
      },
      { status: 200 }
    );
  }

  const sessionId = searchParams.get('sessionId') ?? '';
  const token = extractBearerToken(req.headers.get('authorization'));
  const session = authenticateBridgeSession(sessionId, token);

  if (!session) {
    return NextResponse.json(
      { error: 'Invalid or expired agent session token.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Viewport polling mode: drain pending actions queued by external agents
  if (searchParams.get('drain') === '1') {
    const { actions, thoughts } = drainPendingAgentCommands(session);
    return NextResponse.json(
      {
        sessionId: session.sessionId,
        actions,
        thoughts,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // External RL/Dreamer replay buffer export: (obsLatent, actions, reward, surprise, nextObsLatent)
  if (searchParams.get('replay') === '1') {
    return NextResponse.json(
      {
        sessionId: session.sessionId,
        count: session.replayBuffer.length,
        transitions: session.replayBuffer,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // External agent perception mode: observe the live 3D world state, 8D latent state, & recent dream thoughts
  return NextResponse.json(
    {
      sessionId: session.sessionId,
      latentState: encodeLatentState(session.worldState),
      worldState: session.worldState,
      recentThoughts: session.recentThoughts,
      replayCount: session.replayBuffer.length,
      pendingActionCount: session.pendingActions.length,
      tools: LUCID_AGENT_TOOLS,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'JSON object body required.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const token = extractBearerToken(req.headers.get('authorization'));
  const session = authenticateBridgeSession(sessionId, token);

  if (!session) {
    return NextResponse.json(
      { error: 'Invalid or expired agent session token.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Live viewport state sync from the browser
  if (body.role === 'viewport_sync' && body.worldState && typeof body.worldState === 'object') {
    syncViewportWorldState(session, body.worldState as AgentWorldStateSnapshot);
    if (Array.isArray(body.replayBuffer)) {
      syncReplayBuffer(session, body.replayBuffer as EpisodeTransition[]);
    }
    return NextResponse.json(
      { status: 'synced', entityCount: session.worldState.entities.length },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // External AI agent submitting tool actions + optional dream narration
  const agentNameRaw =
    typeof body.agentName === 'string' ? body.agentName.trim().slice(0, 40) : 'External AI Agent';
  const agentName = agentNameRaw || 'External AI Agent';

  const thoughtRaw =
    typeof body.thought === 'string' ? body.thought.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 420) : '';

  const { actions, rejectedCount } = validateAgentActionBatch(body.actions);

  if (actions.length === 0 && !thoughtRaw) {
    return NextResponse.json(
      {
        error:
          'Provide at least one valid action in `actions` or a `thought` string. Fetch GET /api/agent/bridge?schema=1 for supported tool schemas.',
        rejectedCount,
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const thoughtEntry: AgentThoughtEntry | undefined =
    thoughtRaw || actions.length > 0
      ? {
          id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          agentName,
          source: 'external',
          thought:
            thoughtRaw ||
            `${agentName} dispatched ${actions.length} world-building ${actions.length === 1 ? 'action' : 'actions'}.`,
          actionsSummary: actions.map((a) =>
            a.type === 'spawn_entity' ? `spawn ${a.name} (${a.kind})` : a.type.replaceAll('_', ' ')
          ),
        }
      : undefined;

  const queuedCount = enqueueExternalAgentCommands(session, actions, thoughtEntry);

  return NextResponse.json(
    {
      status: 'queued',
      sessionId: session.sessionId,
      acceptedActions: queuedCount,
      rejectedActions: rejectedCount,
      worldEntityCount: session.worldState.entities.length,
    },
    { status: 202, headers: { 'Cache-Control': 'no-store' } }
  );
}
