import { NextRequest, NextResponse } from 'next/server';
import { createBridgeSession } from '@/lib/agent-bridge-store';
import type { AgentWorldStateSnapshot } from '@/lib/agent-protocol';

export async function POST(req: NextRequest) {
  try {
    let initialState: Partial<AgentWorldStateSnapshot> | undefined;
    try {
      const body = await req.json();
      if (body && typeof body === 'object' && body.worldState && typeof body.worldState === 'object') {
        initialState = body.worldState as Partial<AgentWorldStateSnapshot>;
      }
    } catch {
      // Empty body is fine when starting a fresh blank session
    }

    const session = createBridgeSession(initialState);
    return NextResponse.json(session, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create agent bridge session.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
