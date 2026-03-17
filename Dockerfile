FROM ubuntu:22.04

# Avoid interactive prompts during build
ENV DEBIAN_FRONTEND=noninteractive

# Set Python to run in unbuffered mode
ENV PYTHONUNBUFFERED=1

# Install Python 3, pip, and clean up apt cache to keep image small
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Install the requested Python packages
RUN pip3 install --no-cache-dir numpy scipy fastapi uvicorn

# Set the working directory
WORKDIR /app

# Copy the rest of the project files
COPY . /app

# Generate debris.csv data if it doesn't already exist
RUN python3 -c "import os; os.path.exists('debris.csv') or __import__('subprocess').run(['python3', 'generate_debris_csv.py'])"

# CRITICAL: Expose Port 8000 for the external HTTP traffic
EXPOSE 8000

# Start the simulation loop and FastAPI server (main.py binds to 0.0.0.0:8000 internally)
CMD ["python3", "main.py"]
