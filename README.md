# AI Agent Behavior Monitoring Prototype

A prototype time-constrained system to monitor AI agent behavior through event ingestion, in-memory processing, heuristic-based detection, and a Next.js UI dashboard.

## Setup Instructions

### 1. Backend (Node.js + Express)
1. Navigate to the `backend/` directory.
2. Install dependencies: `npm install`.
3. Start the server: `node index.js`.
4. The server runs on `http://localhost:3000`.

### 2. Simulator (Python CLI)
1. Navigate to the `simulator/` directory.
2. Ensure you have Python installed and the `requests` library available (`pip install -r requirements.txt`).
3. Run the simulator to generate behavioral events:
   `python agent.py --scenario all`
   Available scenarios: `normal`, `loop`, `drift`, `failure`, `all`.

### 3. Frontend (Next.js)
1. Navigate to the `frontend/` directory.
2. Install dependencies (if not done automatically): `npm install`.
3. Start the development server: `npm run dev` (it will likely start on port 3001, depending on backend usage).
4. View the dashboard page to see session listings and details.

## Architecture

**Ingestion -> Processing -> UI**
1. **Simulator (Ingestion Source):** The `agent.py` CLI streams synthetic JSON event payloads representing agent steps, noise, duplicate actions, out-of-order timings, etc., to the Backend.
2. **Backend (Processing Engine):** Node.js Express server exposes `POST /events`. It deduplicates events using a Hash string combining `session_id+step+action+input+output`, stores them in a memory HashMap per-session, and auto-sorts them by timestamp ascending. After every insertion, metric and heuristic analyzers run synchronously over the session.
3. **Frontend (UI Presentation):** Next.js dashboard uses React Client Components to fetch data from the stateless API layer `GET /sessions`. It conditionally renders tables of issues flagged.
 b
## Storage Decision

The core requirement prioritized rapid prototyping, simple processing, and limiting overengineering. Consequently, a pure **In-Memory** Map structure was chosen for session storage.
- **Trade-offs:** Fast write/read bounds without serialization overhead, simple to implement. However, it lacks permanence; restarts wipe the data. It's strictly meant for active prototyping, short-lived monitoring, or bounded contexts where older sessions can be evicted dynamically in production architectures. It limits horizontal scaling completely.

## Detection Logic Explanation

To abide by strict heuristic-only constraints (No NLP, Embedded Vectors, or Models), detection algorithms are simplified down to structured sliding windows and word filters:

- **Loop Detection:** Evaluates the last 5 events (a sliding window). It avoids reacting to scattered similar events over long ranges. It explicitly requires 3 of the same `action` and an intersection of at least 1 common word (case-insensitive regex string split) across the inputs to flag repetitive loops with slight variations.
- **Drift Detection:** Employs a direct subset intersection. We extract the inputs of the first 3 actions (representing starting intent) and the last 3 inputs (representing current intent). After filtering out grammatical filler (words < 3 characters), the system identifies the ratio of intersection. If the overlap ratio falls below 0.3 (i.e. minimal vocabulary retained), it indicates the agent "drifted" from its original intent.
- **Failure Detection:** We iterate chronologically to find consecutive instances matching the exact `status === 'failure'` state to hit 3 straight failures. Or, over the long term, if the absolute failure rate > 50%. It completely ignores non-explicit statuses like "unknown" which simply resets the consecutive failure counter.

## Trade-offs
- No NLP/ML: Exact keyword matching struggles with synonyms. E.g., "build codebase" vs "compile app" fails heuristic overlap.
- Heuristic-based System: Prone to false positives based on edge-case data.
- No Streaming Infra (No Kafka): Real-time analysis over HTTP introduces HTTP request latency blockades under severe load bursts instead of durable buffering.

## Limitations & Improvements
- **Loop detection improved** to avoid single-word false positives. Requires multiple words or higher identical appearances.
- **Drift fallback added** for short inputs less than 3 tokens to verify entire string differences instead.
- System may still produce false positives due to heuristic nature.
- Full recomputation is used for simplicity; can be optimized in production by incrementally modifying session state instead.
