#!/usr/bin/env python3
"""The Quantum Link — Forward Direction (4D Observer -> 5D Observed, plus 7D Swapping).

Simulates all four quantum protocols with exact complex statevectors and writes
`quantum_link_results.json`:
  1. Entanglement (4D <-> 5D anchor + gaze): Z & X correlation + no-signaling check.
  2. Teleportation (4D observer -> 5D observed): entering the dream with/without
     the classical anchor bits.
  3. Measurement / QKD (4D inspecting 5D): reality check disturbance detection.
  4. Entanglement Swapping (7D co-authorship): shared dream linking two observers
     who never directly interacted.

Honest label: exact quantum mechanics statevector simulation; ladder placement
is structural analogy, not a claim that biological brains run quantum teleportation.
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


def run_entanglement(shots: int = 1000, seed: int = 101) -> Dict[str, Any]:
    """Observer (q0, 4D) and Observed (q1, 5D) share |Phi+>.
    Tests Z-basis agreement, X-basis agreement, and no-signaling marginal on 5D."""
    rng = random.Random(seed)
    z_agree = 0
    x_agree = 0
    bob_1_when_alice_z = 0
    bob_1_when_alice_x = 0

    for _ in range(shots):
        # Z basis on both
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        a, st = measure_qubit(st, 2, 0, rng)
        b, _ = measure_qubit(st, 2, 1, rng)
        if a == b:
            z_agree += 1
        bob_1_when_alice_z += b

        # X basis on both
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        st = apply_1q(st, 2, 0, H)
        st = apply_1q(st, 2, 1, H)
        a, st = measure_qubit(st, 2, 0, rng)
        b, _ = measure_qubit(st, 2, 1, rng)
        if a == b:
            x_agree += 1

        # No-signaling: Alice measures in X, Bob measures in Z
        st = make_bell_pair(ket_zero(2), 2, 0, 1)
        st = apply_1q(st, 2, 0, H)
        _, st = measure_qubit(st, 2, 0, rng)
        b_z, _ = measure_qubit(st, 2, 1, rng)
        bob_1_when_alice_x += b_z

    return {
        "ladder_role": "4D <-> 5D link itself (anchor + gaze)",
        "shots_per_basis": shots,
        "z_basis_same_outcome_pct": round(100.0 * z_agree / shots, 2),
        "x_basis_same_outcome_pct": round(100.0 * x_agree / shots, 2),
        "observed_marginal_p1_given_observer_z": round(bob_1_when_alice_z / shots, 4),
        "observed_marginal_p1_given_observer_x": round(bob_1_when_alice_x / shots, 4),
        "no_signaling_holds": abs((bob_1_when_alice_z - bob_1_when_alice_x) / shots) < 0.08,
    }


def run_teleportation_forward(trials: int = 2000, seed: int = 202) -> Dict[str, Any]:
    """Observer (4D) -> Observed (5D): entering the dream.
    q0 = observer state |psi>, q1 = observer EPR half, q2 = observed EPR half.
    Verifies all four Bell outcomes (00->I, 01->X, 10->Z, 11->XZ), no-cloning
    (source qubit q0 collapses after Bell measurement), and no-FTL (Bob is ~0.5
    noise until the two classical bits arrive)."""
    rng = random.Random(seed)
    fid_with_anchor = 0.0
    fid_without_anchor = 0.0
    alice_post_fid = 0.0
    pauli_map = {"00": "I", "01": "X", "10": "Z", "11": "XZ"}
    outcome_counts = {"00": 0, "01": 0, "10": 0, "11": 0}
    outcome_fid_sums = {"00": 0.0, "01": 0.0, "10": 0.0, "11": 0.0}

    for _ in range(trials):
        psi = random_bloch_state(rng)
        st = ket_zero(3)
        st = apply_1q(st, 3, 0, prep_unitary(*psi))
        st = make_bell_pair(st, 3, 1, 2)

        # Observer Bell measurement on (q0, q1)
        m0, m1, st = bell_measure(st, 3, 0, 1, rng)
        bits = f"{m0}{m1}"
        outcome_counts[bits] += 1

        # No-cloning check: source qubit q0 collapsed to |m0>
        alice_raw = extract_single_qubit(st, 3, 0)
        alice_post_fid += fidelity(psi, alice_raw)

        # Before classical anchor bits arrive (normal dream = noise)
        bob_raw = extract_single_qubit(st, 3, 2)
        fid_without_anchor += fidelity(psi, bob_raw)

        # Apply classical anchor correction bits on 5D observed qubit (q2)
        if m1:
            st = apply_1q(st, 3, 2, X)
        if m0:
            st = apply_1q(st, 3, 2, Z)
        bob_corrected = extract_single_qubit(st, 3, 2)
        f_corr = fidelity(psi, bob_corrected)
        fid_with_anchor += f_corr
        outcome_fid_sums[bits] += f_corr

    breakdown = {
        f"{bits}->{pauli_map[bits]}": {
            "count": outcome_counts[bits],
            "share_pct": round(100.0 * outcome_counts[bits] / trials, 2),
            "avg_fidelity": round(outcome_fid_sums[bits] / outcome_counts[bits], 6)
            if outcome_counts[bits]
            else 0.0,
        }
        for bits in ("00", "01", "10", "11")
    }

    return {
        "ladder_role": "4D observer -> 5D observed (entering the dream; classical channel = anchor)",
        "trials": trials,
        "avg_fidelity_with_classical_anchor": round(fid_with_anchor / trials, 6),
        "avg_fidelity_without_classical_anchor": round(fid_without_anchor / trials, 4),
        "source_post_measurement_avg_fidelity": round(alice_post_fid / trials, 4),
        "no_cloning_holds": (alice_post_fid / trials) < 0.60,
        "pauli_correction_breakdown": breakdown,
    }


def run_swapping(shots: int = 500, seed: int = 303) -> Dict[str, Any]:
    """7D Co-Authorship: Observer A (q0) and Observer B (q3) never interact.
    Shared generator/world M holds (q1, q2) and performs a Bell swap."""
    rng = random.Random(seed)
    z_agree = 0
    x_agree = 0

    for _ in range(shots):
        for basis in ("Z", "X"):
            st = ket_zero(4)
            # A~~~M1 (q0, q1) and M2~~~B (q2, q3)
            st = make_bell_pair(st, 4, 0, 1)
            st = make_bell_pair(st, 4, 2, 3)

            # Shared generator M performs Bell measurement on (q1, q2)
            m1, m2, st = bell_measure(st, 4, 1, 2, rng)
            # Classical frame correction on B (q3)
            if m2:
                st = apply_1q(st, 4, 3, X)
            if m1:
                st = apply_1q(st, 4, 3, Z)

            if basis == "X":
                st = apply_1q(st, 4, 0, H)
                st = apply_1q(st, 4, 3, H)

            a, st = measure_qubit(st, 4, 0, rng)
            b, _ = measure_qubit(st, 4, 3, rng)
            if a == b:
                if basis == "Z":
                    z_agree += 1
                else:
                    x_agree += 1

    return {
        "ladder_role": "7D co-authorship (A~~~M and M~~~B -> A~~~~~~~B; shared dream)",
        "shots_per_basis": shots,
        "end_to_end_z_same_outcome_pct": round(100.0 * z_agree / shots, 2),
        "end_to_end_x_same_outcome_pct": round(100.0 * x_agree / shots, 2),
    }


def _bb84_run(n_photons: int, inspect_rate: float, rng: random.Random) -> Dict[str, Any]:
    sifted = 0
    errors = 0
    for _ in range(n_photons):
        s_bit = rng.randint(0, 1)
        s_basis = rng.randint(0, 1)  # 0=Z, 1=X
        st = ket_zero(1)
        if s_bit:
            st = apply_1q(st, 1, 0, X)
        if s_basis:
            st = apply_1q(st, 1, 0, H)

        if rng.random() < inspect_rate:
            i_basis = rng.randint(0, 1)
            if i_basis:
                st = apply_1q(st, 1, 0, H)
            i_bit, _ = measure_qubit(st, 1, 0, rng)
            # Re-prepare disturbed state
            st = ket_zero(1)
            if i_bit:
                st = apply_1q(st, 1, 0, X)
            if i_basis:
                st = apply_1q(st, 1, 0, H)

        r_basis = rng.randint(0, 1)
        if r_basis:
            st = apply_1q(st, 1, 0, H)
        r_bit, _ = measure_qubit(st, 1, 0, rng)
        if s_basis == r_basis:
            sifted += 1
            if s_bit != r_bit:
                errors += 1

    qber_pct = round(100.0 * errors / sifted, 2) if sifted else 0.0
    return {"sifted_bits": sifted, "errors": errors, "error_rate_pct": qber_pct}


def run_qkd_reality_check(n_photons: int = 1000, seed: int = 404) -> Dict[str, Any]:
    """Measurement / QKD: Looking closely at the dream disturbs it -> anomaly detected."""
    rng = random.Random(seed)
    unwatched = _bb84_run(n_photons, 0.0, rng)
    watched = _bb84_run(n_photons, 1.0, rng)
    return {
        "ladder_role": "4D reality check inspecting 5D dream (disturbance = detection = lucidity)",
        "photons_per_run": n_photons,
        "unwatched": unwatched,
        "watched_reality_check": watched,
        "theoretical_watched_error_pct": 25.0,
        "generator_detected": watched["error_rate_pct"] >= 11.0,
    }


def run_all(seed_offset: int = 0) -> Dict[str, Any]:
    return {
        "protocol_suite": "quantum_link_forward",
        "honest_label": (
            "Exact complex-amplitude quantum statevector simulation. Structural analogy "
            "for observer (4D) <-> observed (5D) and 7D co-authorship; not a claim that "
            "biological brains physically run quantum teleportation."
        ),
        "entanglement": run_entanglement(seed=101 + seed_offset),
        "teleportation_enter_dream": run_teleportation_forward(seed=202 + seed_offset),
        "entanglement_swapping_7d": run_swapping(seed=303 + seed_offset),
        "qkd_reality_check": run_qkd_reality_check(seed=404 + seed_offset),
    }


def main() -> None:
    results = run_all()
    out_path = pathlib.Path(__file__).with_name("quantum_link_results.json")
    out_path.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")

    ent = results["entanglement"]
    tel = results["teleportation_enter_dream"]
    swp = results["entanglement_swapping_7d"]
    qkd = results["qkd_reality_check"]

    print("=== THE QUANTUM LINK (FORWARD: 4D OBSERVER -> 5D OBSERVED) ===")
    print(
        f"[1] Entanglement (anchor + gaze): Z={ent['z_basis_same_outcome_pct']}%, "
        f"X={ent['x_basis_same_outcome_pct']}% | "
        f"Bob marginal P(1|Z)={ent['observed_marginal_p1_given_observer_z']}, "
        f"P(1|X)={ent['observed_marginal_p1_given_observer_x']}"
    )
    pauli_summary = ", ".join(
        f"{k}={v['count']}" for k, v in tel["pauli_correction_breakdown"].items()
    )
    print(
        f"[2] Teleportation ({tel['trials']} trials): "
        f"with anchor={tel['avg_fidelity_with_classical_anchor']:.4f}, "
        f"without anchor={tel['avg_fidelity_without_classical_anchor']:.4f}, "
        f"source post-meas={tel['source_post_measurement_avg_fidelity']:.4f} (no-cloning={tel['no_cloning_holds']})"
    )
    print(f"    Bell outcomes & Pauli fixes: {pauli_summary}")
    print(
        f"[3] Entanglement Swapping (7D): "
        f"Z={swp['end_to_end_z_same_outcome_pct']}%, "
        f"X={swp['end_to_end_x_same_outcome_pct']}%"
    )
    print(
        f"[4] QKD Reality Check: "
        f"unwatched={qkd['unwatched']['error_rate_pct']}%, "
        f"watched={qkd['watched_reality_check']['error_rate_pct']}% (theory 25.0%)"
    )
    print(f"Saved: {out_path}")


if __name__ == "__main__":
    main()
