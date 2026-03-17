"""Smoke test for MasterOrchestrator v2."""
from main import MasterOrchestrator, create_default_constellation, load_debris
from ground_station import load_ground_stations
from earth_rotation import J2000_EPOCH

gs = load_ground_stations("ground_stations.csv")
debris = load_debris("debris.csv")
sats = create_default_constellation(50)

orch = MasterOrchestrator(sats, debris, gs, epoch=J2000_EPOCH)

# Run 5 ticks at dt=10s
for i in range(5):
    orch.run_simulation_step(10.0)

orch.print_status()
snap = orch.get_state_snapshot()
print("Snapshot keys:", list(snap.keys()))
print("Satellites:", len(snap["satellites"]))
print("Blackout sats:", len(orch.blackout_sats))

# Verify propulsion integration
from propulsion import apply_maneuver_with_fuel
import numpy as np
state = list(sats.values())[0]
new_state, new_mass = apply_maneuver_with_fuel(state, [0.0001, 0, 0], 500.0)
assert new_mass < 500.0
print("Propulsion integration OK")

print("main.py orchestrator v2 -- smoke test passed.")
