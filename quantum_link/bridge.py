#!/usr/bin/env python3
"""bridge.py — The Classical Channel to Real Sleep.

Evening seeds + intention IN (anchor) -> Morning journal OUT (memory bridge).
Tracks anchor, skill, personal seeds, and directly tests the falsifiable
prediction: do journaled mornings carry dream-state recall & lucidity
measurably better than non-journaled mornings?

Compatible with Lucid World's `lib/lucid-arc-engine.ts` (`journal.jsonl` +
`getBridgeReport` metrics).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import pathlib
from typing import Any, Dict, List, Optional

DEFAULT_DIR = pathlib.Path.home() / ".lucid_bridge"
STATE_FILE = "bridge_state.json"
JOURNAL_FILE = "journal.jsonl"


def _utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def default_state() -> Dict[str, Any]:
    return {
        "anchor": 0.25,
        "skill": 0.30,
        "intention": None,
        "reports": 0,
        "lucid_reports": 0,
        "caught_anomalies": 0,
        "missed_anomalies": 0,
        "seeds": [],
        "nights_rehearsed": 0,
        "mornings": [],  # tracks journaled vs non-journaled morning recall scores (0..1)
    }


def load_state(base_dir: pathlib.Path = DEFAULT_DIR) -> Dict[str, Any]:
    path = base_dir / STATE_FILE
    if not path.exists():
        return default_state()
    data = json.loads(path.read_text(encoding="utf-8"))
    state = default_state()
    state.update(data)
    return state


def save_state(state: Dict[str, Any], base_dir: pathlib.Path = DEFAULT_DIR) -> None:
    base_dir.mkdir(parents=True, exist_ok=True)
    (base_dir / STATE_FILE).write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")


def add_seed(
    kind: str,
    text: str,
    emotion: Optional[str] = None,
    base_dir: pathlib.Path = DEFAULT_DIR,
) -> Dict[str, Any]:
    state = load_state(base_dir)
    entry = {
        "kind": kind,
        "text": text.strip(),
        "emotion": emotion.strip() if emotion else None,
        "weight": 3.0,
        "added_at": _utc_now(),
    }
    state["seeds"].insert(0, entry)
    save_state(state, base_dir)
    return state


def set_intention(text: str, base_dir: pathlib.Path = DEFAULT_DIR) -> Dict[str, Any]:
    state = load_state(base_dir)
    state["intention"] = text.strip() or None
    save_state(state, base_dir)
    return state


def log_morning(
    text: str,
    lucid: bool = False,
    anomalies: Optional[List[str]] = None,
    places: Optional[List[str]] = None,
    figures: Optional[List[str]] = None,
    themes: Optional[List[str]] = None,
    emotion: Optional[str] = None,
    acts: Optional[List[str]] = None,
    journaled: bool = True,
    recall_score: Optional[float] = None,
    base_dir: pathlib.Path = DEFAULT_DIR,
) -> Dict[str, Any]:
    """Ingest a morning report (classical bits sent out).

    Matches `lib/lucid-arc-engine.ts::ingestMorningJournal` anchor/skill updates,
    appends to `journal.jsonl`, and records whether the return channel was open
    (`journaled=True`) vs skipped (`journaled=False`) to test the carry prediction.
    """
    state = load_state(base_dir)
    anomalies = [s.strip() for s in (anomalies or []) if s.strip()]
    places = [s.strip() for s in (places or []) if s.strip()]
    figures = [s.strip() for s in (figures or []) if s.strip()]
    themes = [s.strip() for s in (themes or []) if s.strip()]
    acts = [s.strip() for s in (acts or []) if s.strip()]

    anchor_before = float(state["anchor"])
    anchor_after = anchor_before
    skill = float(state["skill"])

    if journaled:
        for kind, items in (
            ("anomaly", anomalies),
            ("place", places),
            ("figure", figures),
            ("theme", themes),
        ):
            for item in items:
                state["seeds"].insert(
                    0,
                    {
                        "kind": kind,
                        "text": item,
                        "emotion": emotion,
                        "weight": 3.0,
                        "added_at": _utc_now(),
                    },
                )

    if lucid:
        state["lucid_reports"] += 1
        state["caught_anomalies"] += len(anomalies)
        anchor_after = min(0.95, round(anchor_before + 0.08, 3))
        skill = min(1.0, round(skill + 0.01 * max(1, len(acts)), 3))
    else:
        state["missed_anomalies"] += len(anomalies)
        if anomalies:
            anchor_after = max(0.05, round(anchor_before - 0.02, 3))

    state["anchor"] = anchor_after
    state["skill"] = skill
    if journaled:
        state["reports"] += 1

    # Estimate carry/recall score in [0, 1] if caller didn't pass an explicit rating
    if recall_score is None:
        if not journaled:
            computed_recall = 0.15
        else:
            detail_bits = min(1.0, len(text.split()) / 35.0)
            sign_bonus = min(0.25, 0.08 * (len(anomalies) + len(places) + len(figures)))
            computed_recall = round(min(1.0, 0.35 + 0.45 * detail_bits + sign_bonus + (0.2 if lucid else 0.0)), 3)
    else:
        computed_recall = round(max(0.0, min(1.0, float(recall_score))), 3)

    record = {
        "ts": _utc_now(),
        "text": text.strip() or ("(Morning dream note)" if journaled else "(Skipped morning journal)"),
        "lucid": bool(lucid),
        "journaled": bool(journaled),
        "recall_score": computed_recall,
        "anomalies": anomalies,
        "places": places,
        "figures": figures,
        "themes": themes,
        "emotion": emotion,
        "acts": acts,
        "anchor_before": anchor_before,
        "anchor_after": anchor_after,
    }
    state["mornings"].append(
        {
            "ts": record["ts"],
            "journaled": record["journaled"],
            "lucid": record["lucid"],
            "recall_score": record["recall_score"],
        }
    )

    base_dir.mkdir(parents=True, exist_ok=True)
    with (base_dir / JOURNAL_FILE).open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(record) + "\n")
    save_state(state, base_dir)
    return record


def get_report(base_dir: pathlib.Path = DEFAULT_DIR) -> Dict[str, Any]:
    state = load_state(base_dir)
    mornings = state["mornings"]
    j_scores = [m["recall_score"] for m in mornings if m.get("journaled")]
    nj_scores = [m["recall_score"] for m in mornings if not m.get("journaled")]

    avg_j = round(sum(j_scores) / len(j_scores), 3) if j_scores else None
    avg_nj = round(sum(nj_scores) / len(nj_scores), 3) if nj_scores else None
    delta = round(avg_j - avg_nj, 3) if (avg_j is not None and avg_nj is not None) else None

    return {
        "intention": state["intention"],
        "anchor": state["anchor"],
        "skill": state["skill"],
        "reports": state["reports"],
        "lucid_reports": state["lucid_reports"],
        "caught_anomalies": state["caught_anomalies"],
        "missed_anomalies": state["missed_anomalies"],
        "personal_seeds": len(state["seeds"]),
        "prediction_check": {
            "journaled_mornings": len(j_scores),
            "non_journaled_mornings": len(nj_scores),
            "avg_carry_journaled": avg_j,
            "avg_carry_non_journaled": avg_nj,
            "carry_delta": delta,
        },
    }


def _csv(raw: str) -> List[str]:
    return [x.strip() for x in raw.split(",") if x.strip()]


def main() -> None:
    parser = argparse.ArgumentParser(description="Classical channel bridge: evening anchor in, morning journal out.")
    parser.add_argument("--dir", type=pathlib.Path, default=DEFAULT_DIR, help="State directory")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_seed = sub.add_parser("seed", help="Add evening personal seed (weight 3.0)")
    p_seed.add_argument("kind", choices=["place", "figure", "anomaly", "theme", "physics", "self"])
    p_seed.add_argument("text")
    p_seed.add_argument("--emotion", default=None)

    p_int = sub.add_parser("intention", help="Set tonight's sleep intention (anchor)")
    p_int.add_argument("text")

    p_jrn = sub.add_parser("journal", help="Log a morning dream report (memory bridge out)")
    p_jrn.add_argument("text")
    p_jrn.add_argument("--lucid", action="store_true")
    p_jrn.add_argument("--skipped", action="store_true", help="Mark morning journal as skipped (broken return channel)")
    p_jrn.add_argument("--anomalies", default="")
    p_jrn.add_argument("--places", default="")
    p_jrn.add_argument("--figures", default="")
    p_jrn.add_argument("--themes", default="")
    p_jrn.add_argument("--emotion", default=None)
    p_jrn.add_argument("--acts", default="")

    sub.add_parser("report", help="Print live bridge report and journal-vs-non-journal prediction metrics")

    args = parser.parse_args()
    if args.cmd == "seed":
        st = add_seed(args.kind, args.text, args.emotion, args.dir)
        print(json.dumps({"ok": True, "personal_seeds": len(st["seeds"])}, indent=2))
    elif args.cmd == "intention":
        st = set_intention(args.text, args.dir)
        print(json.dumps({"ok": True, "intention": st["intention"]}, indent=2))
    elif args.cmd == "journal":
        rec = log_morning(
            text=args.text,
            lucid=args.lucid,
            anomalies=_csv(args.anomalies),
            places=_csv(args.places),
            figures=_csv(args.figures),
            themes=_csv(args.themes),
            emotion=args.emotion,
            acts=_csv(args.acts),
            journaled=not args.skipped,
            base_dir=args.dir,
        )
        print(json.dumps(rec, indent=2))
    elif args.cmd == "report":
        print(json.dumps(get_report(args.dir), indent=2))


if __name__ == "__main__":
    main()
