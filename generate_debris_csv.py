"""
generate_debris_csv.py — Generate sample debris.csv with 10,000 objects
========================================================================
Run once:  python generate_debris_csv.py
"""
import csv, math, random

random.seed(42)
MU = 398600.4418   # km³/s²

rows = []
for i in range(1, 10001):
    # random altitude 300–2000 km  →  radius 6671–8371 km
    alt = random.uniform(300, 2000)
    r = 6371.0 + alt
    v = math.sqrt(MU / r)

    # random direction
    theta = random.uniform(0, 2 * math.pi)
    phi = random.uniform(-math.pi / 2, math.pi / 2)

    x = r * math.cos(phi) * math.cos(theta)
    y = r * math.cos(phi) * math.sin(theta)
    z = r * math.sin(phi)

    # velocity perpendicular to position (circular orbit approximation)
    vx = -v * math.sin(theta)
    vy =  v * math.cos(theta)
    vz =  v * random.uniform(-0.05, 0.05)  # small out-of-plane component

    rows.append([i, f"{x:.4f}", f"{y:.4f}", f"{z:.4f}",
                    f"{vx:.6f}", f"{vy:.6f}", f"{vz:.6f}"])

with open("debris.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["ID", "x", "y", "z", "vx", "vy", "vz"])
    w.writerows(rows)

print(f"debris.csv written — {len(rows)} objects.")
