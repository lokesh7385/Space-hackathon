# Space-hackathon: Orbital Mission Control & Evasion System

A high-fidelity orbital mechanics simulation and 3D visualization platform designed for real-time satellite tracking, maneuver planning, and autonomous collision avoidance. This project was built to address the challenges of Space Situational Awareness (SSA) in increasingly crowded orbital environments.

---

## 🌌 Project Overview

The **Space-hackathon** system is a full-stack solution that simulates a satellite's journey through Low Earth Orbit (LEO). It features a robust **Python-powered physics backend** that handles real-time orbital propagation and collision risk assessment, paired with a **TypeScript/Three.js frontend** for immersive 3D monitoring.

### Key Capabilities
* **Predictive Collision Avoidance:** Scans `debris.csv` to identify potential conjunctions and calculates escape trajectories.
* **Dynamic Maneuver Planning:** Manages orbital transfers and station-keeping via delta-velocity ($\Delta V$) calculations.
* **Ground Station Handover:** Simulates signal acquisition and loss as the satellite passes over global ground stations.
* **Hardware-Level Simulation:** Models propulsion systems, including fuel mass flow and thrust efficiency.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.9+, NumPy, SciPy, Pandas |
| **Frontend** | React, TypeScript, Three.js, Tailwind CSS |
| **Control Systems** | PD (Proportional-Derivative) Control Logic |
| **Infrastructure** | Docker, Docker Compose |
| **Data Format** | CSV (for Debris and Ground Station datasets) |

---

## 📂 Repository Structure

* **`main.py`**: The core execution loop for the backend simulation.
* **`collision_evasion.py`**: The "brain" of the system; detects threats and triggers maneuvers.
* **`maneuver_manager.py`**: Handles the logic for Hohmann transfers and custom orbital adjustments.
* **`pd_controller.py`**: Implements the control law for satellite attitude and position stability.
* **`propulsion.py`**: Models the physical thrusters and tracks fuel consumption.
* **`earth_rotation.py`**: Handles coordinate transformations between ECI (Inertial) and ECEF (Fixed) frames.
* **`frontend/`**: A modern React application for 3D visualization of the orbital environment.
* **`test_chaos.py` & `test_smoke.py`**: Automated suites for stress-testing and functionality verification.

---

## 🔬 Mathematical & Logic Breakdown

### 1. Collision Evasion
The system calculates the distance between the satellite ($P_s$) and known debris ($P_d$). If the distance $d$ falls below a safety threshold:
$$d = \sqrt{(x_s - x_d)^2 + (y_s - y_d)^2 + (z_s - z_d)^2} < \text{threshold}$$
The `collision_evasion.py` module calculates an optimal $\Delta V$ vector to adjust the satellite's trajectory, ensuring a minimum miss distance while conserving fuel.

### 2. PD Controller
For orientation and stability, the system uses a Proportional-Derivative control law:
$$u(t) = K_p e(t) + K_d \frac{de(t)}{dt}$$
Where $e(t)$ is the error between the desired orbital position and the current state. This ensures the satellite remains in its assigned slot despite atmospheric drag or gravitational perturbations.

---

## 🚦 Getting Started

### Prerequisites
* Python 3.9 or higher
* Node.js & npm
* Docker (Optional)

### Local Setup (Manual)

1.  **Clone & Install Backend:**
    ```bash
    git clone [https://github.com/lokesh7385/Space-hackathon.git](https://github.com/lokesh7385/Space-hackathon.git)
    cd Space-hackathon
    pip install -r requirements.txt
    python main.py
    ```

2.  **Launch Frontend:**
    ```bash
    cd frontend
    npm install
    npm run dev
    ```

### Containerized Setup (Docker)
Run the entire stack (Backend + Frontend) with a single command:
```bash
docker-compose up --build
