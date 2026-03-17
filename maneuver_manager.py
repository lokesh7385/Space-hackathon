"""
maneuver_manager.py — Automated Maneuver Scheduler
====================================================
National Space Hackathon 2026 — Satellite Constellation Manager

Handles:
    • 10-second communication latency constraint
    • 600-second thruster cooldown constraint
    • Queued-burn execution during the simulation loop
"""

from __future__ import annotations
import numpy as np
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

# ──────────────────────────────────────────────────────────────
# Error codes
# ──────────────────────────────────────────────────────────────
ERR_OK = 0
ERR_LATENCY = 1          # execution_time < current_time + LATENCY
ERR_COOLDOWN = 2         # burn within COOLDOWN window of another burn
ERR_ALREADY_QUEUED = 3   # duplicate burn at the same time for same sat

LATENCY_S = 10.0         # communication latency (seconds)
COOLDOWN_S = 600.0        # thruster cooldown (seconds)


# ──────────────────────────────────────────────────────────────
# Scheduled burn data class
# ──────────────────────────────────────────────────────────────
@dataclass(order=True)
class ScheduledBurn:
    """A single burn event sorted by execution time."""
    execution_time: float
    sat_id: str = field(compare=False)
    dv_vector: np.ndarray = field(compare=False, repr=False)


# ──────────────────────────────────────────────────────────────
# ManeuverManager
# ──────────────────────────────────────────────────────────────
class ManeuverManager:
    """
    Manages burn scheduling with latency and cooldown constraints.

    Usage inside the simulation loop
    --------------------------------
        mgr = ManeuverManager()

        # somewhere in the control logic…
        code = mgr.schedule_burn("SAT-01", dv, exec_time)

        # inside the tick…
        applied = mgr.apply_queued_burns(current_time)
        for sat_id, dv in applied:
            state_vectors[sat_id][3:] += dv    # apply Δv
    """

    def __init__(self, current_time: float = 0.0):
        self._current_time: float = current_time
        self._queue: List[ScheduledBurn] = []
        self._last_burn: Dict[str, float] = {}   # sat_id → last burn epoch

    # ── Setters ──────────────────────────────────────────────
    def set_time(self, t: float):
        """Advance the manager's clock (called every simulation tick)."""
        self._current_time = t

    @property
    def current_time(self) -> float:
        return self._current_time

    # ── Scheduling ───────────────────────────────────────────
    def schedule_burn(self, sat_id: str, dv_vector: np.ndarray,
                      execution_time: float) -> int:
        """
        Schedule a thruster burn.

        Returns
        -------
        int — ERR_OK (0) on success, or an error code.
        """
        # Latency check
        if execution_time < self._current_time + LATENCY_S:
            return ERR_LATENCY

        # Cooldown check
        cooldown_code = self.check_cooldown(sat_id, execution_time)
        if cooldown_code != ERR_OK:
            return cooldown_code

        # Also check against *already-queued* burns for this satellite
        for burn in self._queue:
            if burn.sat_id == sat_id:
                if abs(burn.execution_time - execution_time) < COOLDOWN_S:
                    return ERR_COOLDOWN

        # Accept the burn
        burn = ScheduledBurn(execution_time=execution_time,
                             sat_id=sat_id,
                             dv_vector=np.array(dv_vector, dtype=float))
        self._queue.append(burn)
        self._queue.sort()  # keep sorted by execution_time
        return ERR_OK

    def check_cooldown(self, sat_id: str, execution_time: float) -> int:
        """
        Verify that no burn has occurred within 600 s of *execution_time*.

        Returns ERR_OK or ERR_COOLDOWN.
        """
        last = self._last_burn.get(sat_id)
        if last is not None and abs(execution_time - last) < COOLDOWN_S:
            return ERR_COOLDOWN
        return ERR_OK

    # ── Execution ────────────────────────────────────────────
    def apply_queued_burns(self, current_time: float
                           ) -> List[Tuple[str, np.ndarray]]:
        """
        Pop and return all burns whose execution_time ≤ current_time.

        Called once per simulation tick.

        Returns
        -------
        List of (sat_id, dv_vector) tuples ready to be applied.
        """
        self._current_time = current_time
        applied: List[Tuple[str, np.ndarray]] = []

        while self._queue and self._queue[0].execution_time <= current_time:
            burn = self._queue.pop(0)
            self._last_burn[burn.sat_id] = burn.execution_time
            applied.append((burn.sat_id, burn.dv_vector))

        return applied

    # ── Introspection ────────────────────────────────────────
    def pending_burns(self, sat_id: Optional[str] = None) -> List[ScheduledBurn]:
        """Return pending burns, optionally filtered by satellite."""
        if sat_id is None:
            return list(self._queue)
        return [b for b in self._queue if b.sat_id == sat_id]


# ──────────────────────────────────────────────────────────────
# Self-test
# ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    mgr = ManeuverManager(current_time=0.0)
    dv = np.array([0.001, 0.0, 0.0])  # small Δv

    # 1. Scheduling before latency window must fail
    code = mgr.schedule_burn("SAT-01", dv, execution_time=5.0)
    assert code == ERR_LATENCY, f"Expected ERR_LATENCY, got {code}"

    # 2. Valid scheduling
    code = mgr.schedule_burn("SAT-01", dv, execution_time=15.0)
    assert code == ERR_OK, f"Expected ERR_OK, got {code}"

    # 3. Second burn within 600 s cooldown must fail
    code = mgr.schedule_burn("SAT-01", dv, execution_time=100.0)
    assert code == ERR_COOLDOWN, f"Expected ERR_COOLDOWN, got {code}"

    # 4. Different satellite is independent
    code = mgr.schedule_burn("SAT-02", dv, execution_time=20.0)
    assert code == ERR_OK, f"Expected ERR_OK for SAT-02, got {code}"

    # 5. Apply burns at t=15
    applied = mgr.apply_queued_burns(15.0)
    assert len(applied) == 1 and applied[0][0] == "SAT-01"

    # 6. Apply remaining at t=20
    applied = mgr.apply_queued_burns(20.0)
    assert len(applied) == 1 and applied[0][0] == "SAT-02"

    # 7. Cooldown re-check after application — burn at t=15, next allowed >= t=615
    code = mgr.schedule_burn("SAT-01", dv, execution_time=600.0)
    assert code == ERR_COOLDOWN
    code = mgr.schedule_burn("SAT-01", dv, execution_time=625.0)
    assert code == ERR_OK

    print("maneuver_manager.py -- All tests passed.")
