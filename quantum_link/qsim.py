"""Exact n-qubit complex statevector engine (pure Python stdlib, zero dependencies).

Implements 2^n complex Hilbert space evolution, single-qubit unitaries, CNOT,
Born-rule projective measurement, and exact state fidelity |<psi|phi>|^2.
"""

from __future__ import annotations

import cmath
import math
import random
from typing import List, Sequence, Tuple

Complex = complex
Matrix2 = Tuple[Tuple[Complex, Complex], Tuple[Complex, Complex]]
State = List[Complex]

INV_SQRT2 = 1.0 / math.sqrt(2.0)

H: Matrix2 = (
    (INV_SQRT2 + 0j, INV_SQRT2 + 0j),
    (INV_SQRT2 + 0j, -INV_SQRT2 + 0j),
)
X: Matrix2 = (
    (0j, 1 + 0j),
    (1 + 0j, 0j),
)
Z: Matrix2 = (
    (1 + 0j, 0j),
    (0j, -1 + 0j),
)


def ket_zero(n_qubits: int) -> State:
    st = [0j] * (1 << n_qubits)
    st[0] = 1.0 + 0j
    return st


def state_from_bloch(theta: float, phi: float) -> Tuple[Complex, Complex]:
    """Return (alpha, beta) for |psi> = cos(theta/2)|0> + e^{i*phi} sin(theta/2)|1>."""
    return (
        complex(math.cos(theta / 2.0), 0.0),
        cmath.exp(1j * phi) * math.sin(theta / 2.0),
    )


def prep_unitary(alpha: Complex, beta: Complex) -> Matrix2:
    """Unitary mapping |0> -> alpha|0> + beta|1>."""
    return (
        (alpha, -beta.conjugate()),
        (beta, alpha.conjugate()),
    )


def apply_1q(state: State, n_qubits: int, target: int, u: Matrix2) -> State:
    out = [0j] * (1 << n_qubits)
    bit = 1 << (n_qubits - 1 - target)
    u00, u01 = u[0]
    u10, u11 = u[1]
    for i in range(1 << n_qubits):
        if (i & bit) == 0:
            a = state[i]
            b = state[i | bit]
            out[i] = u00 * a + u01 * b
            out[i | bit] = u10 * a + u11 * b
    return out


def apply_cnot(state: State, n_qubits: int, control: int, target: int) -> State:
    out = list(state)
    cbit = 1 << (n_qubits - 1 - control)
    tbit = 1 << (n_qubits - 1 - target)
    for i in range(1 << n_qubits):
        if (i & cbit) and not (i & tbit):
            out[i], out[i | tbit] = state[i | tbit], state[i]
    return out


def measure_qubit(
    state: State, n_qubits: int, target: int, rng: random.Random
) -> Tuple[int, State]:
    """Born-rule projective measurement of qubit `target` in the computational Z basis."""
    bit = 1 << (n_qubits - 1 - target)
    p1 = sum(abs(state[i]) ** 2 for i in range(1 << n_qubits) if (i & bit))
    outcome = 1 if rng.random() < p1 else 0
    prob = p1 if outcome == 1 else (1.0 - p1)
    norm = math.sqrt(prob) if prob > 1e-15 else 1.0
    out = [0j] * (1 << n_qubits)
    for i in range(1 << n_qubits):
        if bool(i & bit) == (outcome == 1):
            out[i] = state[i] / norm
    return outcome, out


def extract_single_qubit(
    state: State, n_qubits: int, target: int
) -> Tuple[Complex, Complex]:
    """Extract normalized (alpha, beta) of an unentangled single qubit `target`
    after all other qubits have been collapsed by measurement."""
    bit = 1 << (n_qubits - 1 - target)
    # Find the unique non-zero branch among other qubits
    best_base = 0
    best_mass = -1.0
    for i in range(1 << n_qubits):
        if (i & bit) == 0:
            mass = abs(state[i]) ** 2 + abs(state[i | bit]) ** 2
            if mass > best_mass:
                best_mass = mass
                best_base = i
    a = state[best_base]
    b = state[best_base | bit]
    norm = math.sqrt(abs(a) ** 2 + abs(b) ** 2) or 1.0
    return (a / norm, b / norm)


def fidelity(psi: Tuple[Complex, Complex], phi: Tuple[Complex, Complex]) -> float:
    """Exact pure-state fidelity |<psi|phi>|^2 in [0, 1]."""
    inner = psi[0].conjugate() * phi[0] + psi[1].conjugate() * phi[1]
    return float(abs(inner) ** 2)


def random_bloch_state(rng: random.Random) -> Tuple[Complex, Complex]:
    """Haar-uniform random pure qubit on the Bloch sphere."""
    u = rng.uniform(-1.0, 1.0)
    theta = math.acos(u)
    phi = rng.uniform(0.0, 2.0 * math.pi)
    return state_from_bloch(theta, phi)


def make_bell_pair(state: State, n_qubits: int, q_a: int, q_b: int) -> State:
    """Prepare |Phi+> = (|00> + |11>) / sqrt(2) on (q_a, q_b)."""
    state = apply_1q(state, n_qubits, q_a, H)
    return apply_cnot(state, n_qubits, q_a, q_b)


def bell_measure(
    state: State, n_qubits: int, q_a: int, q_b: int, rng: random.Random
) -> Tuple[int, int, State]:
    """Perform Bell-basis measurement on (q_a, q_b), returning classical bits (m_a, m_b)."""
    state = apply_cnot(state, n_qubits, q_a, q_b)
    state = apply_1q(state, n_qubits, q_a, H)
    m_a, state = measure_qubit(state, n_qubits, q_a, rng)
    m_b, state = measure_qubit(state, n_qubits, q_b, rng)
    return m_a, m_b, state
