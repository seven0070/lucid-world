#!/usr/bin/env python3
"""The Quantum Link — Inverted Direction (5D Observed -> 4D Observer) & Full Round Trip.

Simulates the reverse doorway and full sleep -> dream -> wake round trip with
exact complex statevectors and writes `quantum_link_inverted_results.json`:
  1. Observed-first entanglement: 5D measures first, 4D second (symmetry check).
  2. Inverted teleportation (5D observed -> 4D observer): waking up with vs.
     without the classical memory bridge (morning journal).
  3. Full Round Trip (4D -> 5D -> 4D): both channels open vs. entry anchor
     broken vs. return memory bridge broken. Proves direction lives strictly in
     who sends the classical bits.
  4. Inverted QKD / Measurement: the dream looks back (observed measures observer).

Honest label: exact statevector simulation; structural analogy only.
"""

from __future__ import annotations

import json
import pathlib
import random
from typing import Any, Dict

from qsim import (
    H,
    X,
    Z,
    apply_1q,
    bell_measure,
    extract_single_qubit,
    fidelity,
    ket_zero,
    make_bell_pair,
    measure_qubit,
    prep_unitary,
    random_bloch_state,
)
from quantum_link import _bb84_run


def run_observed_first_entanglement(shots: int = 1000, seed: int = 505) -> Dict[str, Any]:
    """Observed (q1, 5D) measures FIRST, Observer (q0, 4D) measures SECOND."""
    rng = random.Random(seed)
    z_agree = 0
    x_agree = 0
    obs_1_given_5d_z = 0
    obs_1_given_5d_x = 0

    for _ in range(shots):
        # Z basis: 5D (q1) measures first, then 4D (q0)
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        b, st = measure_qubit(st, 2, 1, rng)
        a, _ = measure_qubit(st, 2, 0, rng)
        if a == b:
            z_agree += 1
        obs_1_given_5d_z += a

        # X basis: 5D (q1) measures first, then 4D (q0)
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        st = apply_1q(st, 2, 0, H)
        st = apply_1q(st, 2, 1, H)
        b, st = measure_qubit(st, 2, 1, rng)
        a, _ = measure_qubit(st, 2, 0, rng)
        if a == b:
            x_agree += 1

        # No-signaling: 5D measures in X first, 4D measures in Z second
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        st = apply_1q(st, 2, 1, H)
        _, st = measure_qubit(st, 2, 1, rng)
        a_z, _ = measure_qubit(st, 2, 0, rng)
        obs_1_given_5d_x += a_z

    return {
        "ladder_role": "5D measures first, 4D second (link symmetry verification)",
        "shots_per_basis": shots,
        "z_basis_same_outcome_pct": round(100.0 * z_agree / shots, 2),
        "x_basis_same_outcome_pct": round(100.0 * x_agree / shots, 2),
        "observer_marginal_p1_given_observed_z": round(obs_1_given_5d_z / shots, 4),
        "observer_marginal_p1_given_observed_x": round(obs_1_given_5d_x / shots, 4),
        "link_is_symmetric": z_agree == shots and x_agree == shots,
    }


def run_inverted_teleportation(trials: int = 400, seed: int = 606) -> Dict[str, Any]:
    """Observed (5D) -> Observer (4D): waking up.
    q0 = waking observer EPR half (4D), q1 = dream EPR half (5D), q2 = dream state |psi_dream>."""
    rng = random.Random(seed)
    fid_with_journal = 0.0
    fid_without_journal = 0.0

    for _ in range(trials):
        psi_dream = random_bloch_state(rng)
        st = ket_zero(3)
        # Share |Phi+> between 4D waking observer (q0) and 5D dream side (q1)
        st = make_bell_pair(st, 3, 0, 1)
        # Prepare dream state on q2 (5D)
        st = apply_1q(st, 3, 2, prep_unitary(*psi_dream))

        # Dream side Bell measurement on (q2, q1)
        m_dream, m_epr, st = bell_measure(st, 3, 2, 1, rng)

        # Waking self BEFORE morning journal (forgotten dream = noise)
        waking_raw = extract_single_qubit(st, 3, 0)
        fid_without_journal += fidelity(psi_dream, waking_raw)

        # Apply memory-bridge classical bits on waking observer (q0)
        if m_epr:
            st = apply_1q(st, 3, 0, X)
        if m_dream:
            st = apply_1q(st, 3, 0, Z)
        waking_recalled = extract_single_qubit(st, 3, 0)
        fid_with_journal += fidelity(psi_dream, waking_recalled)

    return {
        "ladder_role": "5D observed -> 4D observer (waking; classical channel = morning journal)",
        "trials": trials,
        "avg_fidelity_with_memory_bridge": round(fid_with_journal / trials, 6),
        "avg_fidelity_without_memory_bridge": round(fid_without_journal / trials, 4),
    }


def _round_trip_trial(
    psi: tuple[complex, complex],
    anchor_open: bool,
    memory_bridge_open: bool,
    rng: random.Random,
) -> float:
    """Exact 2-hop quantum teleportation round trip:
    Hop 1 (sleep): 4D observer q0 -> 5D dream q2 (via Bell pair q1, q2; classical = anchor).
    Hop 2 (wake):  5D dream q2 -> 4D waking self q4 (via fresh Bell pair q3, q4; classical = journal)."""
    # Hop 1: 4D -> 5D (3 qubits)
    st1 = ket_zero(3)
    st1 = apply_1q(st1, 3, 0, prep_unitary(*psi))
    st1 = make_bell_pair(st1, 3, 1, 2)
    m0, m1, st1 = bell_measure(st1, 3, 0, 1, rng)
    if anchor_open:
        if m1:
            st1 = apply_1q(st1, 3, 2, X)
        if m0:
            st1 = apply_1q(st1, 3, 2, Z)
    dream_state = extract_single_qubit(st1, 3, 2)

    # Hop 2: 5D -> 4D (3 qubits: q0=dream_state, q1=dream EPR, q2=waking EPR)
    st2 = ket_zero(3)
    st2 = apply_1q(st2, 3, 0, prep_unitary(*dream_state))
    st2 = make_bell_pair(st2, 3, 1, 2)
    r0, r1, st2 = bell_measure(st2, 3, 0, 1, rng)
    if memory_bridge_open:
        if r1:
            st2 = apply_1q(st2, 3, 2, X)
        if r0:
            st2 = apply_1q(st2, 3, 2, Z)
    waking_final = extract_single_qubit(st2, 3, 2)
    return fidelity(psi, waking_final)


def run_round_trip(trials: int = 400, seed: int = 707) -> Dict[str, Any]:
    """Full Sleep -> Dream -> Wake round trip under all 3 channel conditions."""
    rng = random.Random(seed)
    both_open = 0.0
    return_broken = 0.0
    entry_broken = 0.0

    for _ in range(trials):
        psi = random_bloch_state(rng)
        both_open += _round_trip_trial(psi, True, True, rng)
        return_broken += _round_trip_trial(psi, True, False, rng)
        entry_broken += _round_trip_trial(psi, False, True, rng)

    return {
        "ladder_role": "4D -> 5D -> 4D round trip (anchor in + memory bridge out)",
        "trials": trials,
        "fidelity_both_channels_open": round(both_open / trials, 6),
        "fidelity_return_channel_broken": round(return_broken / trials, 4),
        "fidelity_entry_channel_broken": round(entry_broken / trials, 4),
    }


def run_observed_measures_observer(n_photons: int = 1000, seed: int = 808) -> Dict[str, Any]:
    """Inverted QKD: the observed dream looks back and measures the observer."""
    rng = random.Random(seed)
    unwatched = _bb84_run(n_photons, 0.0, rng)
    dream_looks_back = _bb84_run(n_photons, 1.0, rng)
    return {
        "ladder_role": "5D dream looks back and measures 4D observer (symmetric disturbance)",
        "photons_per_run": n_photons,
        "unwatched": unwatched,
        "observed_measures_observer": dream_looks_back,
        "theoretical_watched_error_pct": 25.0,
    }


def run_all(seed_offset: int = 0) -> Dict[str, Any]:
    return {
        "protocol_suite": "quantum_link_inverted",
        "honest_label": (
            "Exact complex-amplitude statevector simulation of the inverted 5D -> 4D "
            "doorway and full 4D -> 5D -> 4D round trip. Structural analogy only."
        ),
        "observed_first_entanglement": run_observed_first_entanglement(seed=505 + seed_offset),
        "inverted_teleportation_wake": run_inverted_teleportation(seed=606 + seed_offset),
        "round_trip_sleep_dream_wake": run_round_trip(seed=707 + seed_offset),
        "observed_measures_observer_qkd": run_observed_measures_observer(seed=808 + seed_offset),
    }


def main() -> None:
    results = run_all()
    out_path = pathlib.Path(__file__).with_name("quantum_link_inverted_results.json")
    out_path.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")

    ent = results["observed_first_entanglement"]
    inv = results["inverted_teleportation_wake"]
    rt = results["round_trip_sleep_dream_wake"]
    qkd = results["observed_measures_observer_qkd"]

    print("=== THE QUANTUM LINK (INVERTED: 5D OBSERVED -> 4D OBSERVER & ROUND TRIP) ===")
    print(
        f"[1] Observed-First Entanglement: Z={ent['z_basis_same_outcome_pct']}%, "
        f"X={ent['x_basis_same_outcome_pct']}% | "
        f"4D marginal P(1|Z)={ent['observer_marginal_p1_given_observed_z']}, "
        f"P(1|X)={ent['observer_marginal_p1_given_observed_x']}"
    )
    print(
        f"[2] Inverted Teleportation (wake): "
        f"with memory bridge={inv['avg_fidelity_with_memory_bridge']:.4f}, "
        f"without={inv['avg_fidelity_without_memory_bridge']:.4f}"
    )
    print(
        f"[3] Round Trip (sleep -> dream -> wake): "
        f"both open={rt['fidelity_both_channels_open']:.4f}, "
        f"return broken={rt['fidelity_return_channel_broken']:.4f}, "
        f"entry broken={rt['fidelity_entry_channel_broken']:.4f}"
    )
    print(
        f"[4] Observed Measures Observer (dream looks back): "
        f"unwatched={qkd['unwatched']['error_rate_pct']}%, "
        f"watched={qkd['observed_measures_observer']['error_rate_pct']}% (theory 25.0%)"
    )
    print(f"Saved: {out_path}")


if __name__ == "__main__":
    main()
