function getWords(text) {
  if (typeof text !== 'string') return new Set();
  return new Set(
    text.toLowerCase()
        .split(/\W+/)
        .filter(w => w.length >= 3)
  );
}

function processSession(session) {
  const events = session.events;
  const totalSteps = events.length;
  if (totalSteps === 0) return session;

  // 1. Metrics
  let successCount = 0;
  let failureCount = 0;
  const actionDistribution = {};

  let currentConsecutiveFailures = 0;
  let maxConsecutiveFailures = 0;

  events.forEach(e => {
    // Action distribution
    const act = e.action || 'unknown';
    actionDistribution[act] = (actionDistribution[act] || 0) + 1;

    // Status counting
    if (e.status === 'success') {
      successCount++;
      currentConsecutiveFailures = 0;
    } else if (e.status === 'failure') {
      failureCount++;
      currentConsecutiveFailures++;
      if (currentConsecutiveFailures > maxConsecutiveFailures) {
        maxConsecutiveFailures = currentConsecutiveFailures;
      }
    }
    // We ignore 'unknown' status for consecutive failures as per requirements
  });

  const failureRate = failureCount / totalSteps;

  session.metrics = {
    totalSteps,
    successCount,
    failureCount,
    failureRate,
    consecutiveFailureCount: maxConsecutiveFailures,
    actionDistribution
  };

  // 2. Detection
  let looping = false;
  let drifting = false;
  let failing = (maxConsecutiveFailures >= 3 || failureRate > 0.5);

  // Loop Detection:
  // Use last 5 events
  // Same action count >= 3
  // Inputs must share at least 1 common word (after splitting)
  const last5 = events.slice(-5);
  if (last5.length > 0) {
    const actionCounts = {};
    last5.forEach(e => {
      actionCounts[e.action] = (actionCounts[e.action] || 0) + 1;
    });

    const dominantAction = Object.keys(actionCounts).find(act => actionCounts[act] >= 3);
    if (dominantAction) {
      // Get all inputs for this dominant action in last 5
      const relevantInputs = last5.filter(e => e.action === dominantAction).map(e => e.input || "");
      
      const wordFrequencies = {};
      for (const input of relevantInputs) {
        const words = getWords(input);
        for (const w of words) {
          wordFrequencies[w] = (wordFrequencies[w] || 0) + 1;
        }
      }
      
      let sharedAcrossAllCount = 0;
      let inAtLeastThreeCount = 0;
      for (const w in wordFrequencies) {
        if (wordFrequencies[w] === relevantInputs.length) sharedAcrossAllCount++;
        if (wordFrequencies[w] >= 3) inAtLeastThreeCount++;
      }
      
      if (sharedAcrossAllCount >= 2 || inAtLeastThreeCount >= 1) {
        looping = true;
      }
    }
  }

  // Drift Detection:
  // Convert inputs to lowercase, split into words, ignore words length < 3
  // Total words < 3 -> skip
  // overlap = common_words / total_unique_words < 0.3 -> drifting
  // First 3 inputs and last 3 inputs (if total > 0)
  const first3 = events.slice(0, 3).map(e => e.input || "").join(" ");
  const last3 = events.slice(-3).map(e => e.input || "").join(" ");

  const firstWords = getWords(first3);
  const lastWords = getWords(last3);

  const totalWordsSet = new Set([...firstWords, ...lastWords]);
  
  if (totalWordsSet.size < 3) {
    const firstStrings = new Set(events.slice(0, 3).map(e => (e.input || "").toLowerCase().trim()));
    const lastStrings = events.slice(-3).map(e => (e.input || "").toLowerCase().trim());
    
    let diffCount = 0;
    for (const str of lastStrings) {
      if (!firstStrings.has(str)) diffCount++;
    }
    
    if (lastStrings.length > 0 && diffCount > lastStrings.length / 2) {
      drifting = true;
    }
  } else {
    let commonCount = 0;
    for (const w of firstWords) {
      if (lastWords.has(w)) commonCount++;
    }
    const overlap = commonCount / totalWordsSet.size;
    if (overlap < 0.3) {
      drifting = true;
    }
  }

  session.issues = {
    looping,
    drifting,
    failing
  };

  // 3. Status Classification
  if (failing) session.status = "FAILING";
  else if (looping) session.status = "LOOPING";
  else if (drifting) session.status = "DRIFTING";
  else session.status = "HEALTHY";

  return session;
}

module.exports = {
  processSession
};
