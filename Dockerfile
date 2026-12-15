# Stage 1: Build the React Frontend
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Python Backend with Built Frontend
FROM python:3.11-slim

# Create user with UID 1000 for Hugging Face Spaces security requirements
RUN useradd -m -u 1000 user
WORKDIR /app

# Install system dependencies (build-essential, curl for healthchecks)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source code and pre-populated databases
COPY --chown=user:user src/ ./src/
COPY --chown=user:user scripts/run_ledger.py scripts/sector_review.py ./scripts/
COPY --chown=user:user data/ ./data/

# Copy built frontend from Stage 1 into frontend/dist
COPY --from=frontend-builder --chown=user:user /app/frontend/dist ./frontend/dist

# Switch to non-root user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PORT=7860

# Default Hugging Face Spaces port is 7860
EXPOSE 7860

CMD ["python", "src/server.py"]
