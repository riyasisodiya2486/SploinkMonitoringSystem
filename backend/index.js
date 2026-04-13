const express = require('express');
const cors = require('cors');
const { processSession } = require('./analyzer');

const app = express();
app.use(cors());
app.use(express.json());

const globalEventHashes = new Set();
const sessions = new Map();

app.post('/events', (req, res) => {
  const payload = req.body;
  if (!payload || !payload.session_id) {
    return res.status(400).json({ error: 'session_id is required' });
  }

  const { session_id, metadata } = payload;
  const timestamp = payload.timestamp || Date.now();
  const step = payload.step !== undefined ? payload.step : -1;
  const action = payload.action || "";
  const input = payload.input || "";
  const output = payload.output || "";
  let status = "unknown";
  if (metadata && metadata.status) {
    status = metadata.status;
  }

  // Deduplication
  const eventHash = `${session_id}|${step}|${action}|${input}|${output}`;
  if (globalEventHashes.has(eventHash)) {
    return res.status(200).json({ message: 'duplicate event ignored' });
  }
  globalEventHashes.add(eventHash);

  const eventRecord = {
    timestamp,
    step,
    action,
    input,
    output,
    status,
    metadata: metadata || {}
  };

  if (!sessions.has(session_id)) {
    sessions.set(session_id, {
      session_id,
      events: [],
      metrics: {
        totalSteps: 0,
        successCount: 0,
        failureCount: 0,
        failureRate: 0,
        actionDistribution: {}
      },
      issues: {
        looping: false,
        drifting: false,
        failing: false
      },
      status: 'HEALTHY'
    });
  }

  const session = sessions.get(session_id);
  session.events.push(eventRecord);

  // Handle out-of-order: Sort by timestamp ascending
  session.events.sort((a, b) => a.timestamp - b.timestamp);

  // Process / Recompute after every insertion
  processSession(session);

  res.status(201).json({ message: 'event inserted', session_status: session.status });
});

app.get('/sessions', (req, res) => {
  const result = [];
  for (const session of sessions.values()) {
    result.push({
      session_id: session.session_id,
      status: session.status,
      totalSteps: session.metrics.totalSteps,
      failureRate: session.metrics.failureRate,
      issues: session.issues
    });
  }
  res.json(result);
});

app.get('/sessions/:id', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) {
    return res.status(404).json({ error: 'session not found' });
  }
  res.json(session);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
