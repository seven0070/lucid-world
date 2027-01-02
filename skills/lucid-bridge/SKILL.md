---
name: lucid-bridge
description: Connect LifeOS TELOS intent and NeuroVault memory exports to Lucid World's 3D sandbox and sleep-bridge cognitive loop.
---

# LifeOS ↔ Lucid World Bridge Skill

Use this skill inside `danielmiessler/LifeOS` to align waking `TELOS.md` goals with Lucid World's evening rehearsal, autonomous spatial exploration, and morning verification loop.

## 1. Live 3D Spatial Bridge (`/api/agent/bridge`)

Lucid World exposes a bearer-authenticated HTTP bridge for external AI agents:

1. Start a bridge session inside Lucid World (**AI Agent → External Agent Bridge → Start Session**) to obtain `SESSION_ID` and `SESSION_TOKEN`.
2. Inspect available 3D spatial tool schemas:
   ```bash
   curl -s "$LUCID_ORIGIN/api/agent/bridge?schema=1"
   ```
3. Perceive live 3D world state + 8D Dreamer latent vector:
   ```bash
   curl -s "$LUCID_ORIGIN/api/agent/bridge?sessionId=$SESSION_ID" \
     -H "Authorization: Bearer $SESSION_TOKEN"
   ```
4. Manifest spatial architecture, physics experiments, or dream symbols aligned with `USER/TELOS/TELOS.md`:
   ```bash
   curl -X POST "$LUCID_ORIGIN/api/agent/bridge" \
     -H "Authorization: Bearer $SESSION_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "sessionId": "'"$SESSION_ID"'",
       "agentName": "LifeOS Intent Agent",
       "thought": "Translating active TELOS design goal into a calm twilight rehearsal space.",
       "actions": [
         {"type": "set_environment", "atmosphere": "twilight", "terrain": "alpine", "weather": "fireflies"},
         {"type": "spawn_entity", "kind": "temple", "name": "Intent Sanctuary", "x": 0, "z": -14, "finish": "gold", "scale": 1.2}
       ]
     }'
   ```

## 2. File Interop (`TELOS.md`, `LIFEOS_STATE.json`, NeuroVault JSONL)

- **LifeOS → Lucid World:** Import `USER/TELOS/TELOS.md` inside **Vault & LifeOS → LifeOS & Hill-Climb** to seed active goals and distill tonight's MILD/TLR intention.
- **Lucid World → LifeOS Pulse:** Export `LIFEOS_STATE.json` to inspect 14-day lucidity progress, recall streak, top recurring dream signs, 4D↔5D journal carry delta, and open waking verifications.
- **Lucid World ↔ NeuroVault:** Export/import SHA-256 hash-chained `.jsonl` or Obsidian `.md` files (byte-exact `neurovault-core` canonical hash parity, keeping `speaker_role: human` separated from `assistant`).

## 3. Epistemic Rule

Insights generated in dreams or AI rollouts are logged as `untested` hypotheses until empirically verified in waking life (`verified` or `refuted`).
