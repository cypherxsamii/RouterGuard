const MAX_RATE_INTERVAL_MS = 60 * 60 * 1000;
const MIN_RATE_INTERVAL_MS = 1000;

function validCounter(value) {
  if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) return null;
  try {
    const parsed = BigInt(value);
    return parsed <= 18446744073709551615n ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Derives conservative per-second byte rates from two authenticated cumulative
 * TR-181 snapshots. Counter decreases are treated as a reset, never as wrap.
 */
export function calculateTr181TrafficRates(current, previous, elapsedMs) {
  if (!current || !Array.isArray(current.interfaces)) throw new Error("invalid_current_traffic_snapshot");
  const intervalValid = Number.isSafeInteger(elapsedMs) &&
    elapsedMs >= MIN_RATE_INTERVAL_MS && elapsedMs <= MAX_RATE_INTERVAL_MS;
  const previousByIndex = new Map();
  const ambiguousPreviousIndexes = new Set();
  const previousInterfaces = previous && Array.isArray(previous.interfaces) ? previous.interfaces : [];
  for (const item of previousInterfaces) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        !Number.isInteger(item.index) || item.index <= 0) continue;
    if (ambiguousPreviousIndexes.has(item.index)) continue;
    if (previousByIndex.has(item.index)) {
      previousByIndex.delete(item.index);
      ambiguousPreviousIndexes.add(item.index);
      continue;
    }
    previousByIndex.set(item.index, item);
  }
  const currentIndexCounts = new Map();
  const currentNameCounts = new Map();
  for (const item of current.interfaces) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    if (Number.isInteger(item.index) && item.index > 0) {
      currentIndexCounts.set(item.index, (currentIndexCounts.get(item.index) || 0) + 1);
    }
    if (typeof item.name === "string" && item.name.trim()) {
      const name = item.name.trim();
      currentNameCounts.set(name, (currentNameCounts.get(name) || 0) + 1);
    }
  }
  const previousNameCounts = new Map();
  for (const item of previousInterfaces) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        !Number.isInteger(item.index) || item.index <= 0 ||
        typeof item.name !== "string" || !item.name.trim()) continue;
    const name = item.name.trim();
    previousNameCounts.set(name, (previousNameCounts.get(name) || 0) + 1);
  }
  const interfaces = current.interfaces.map(item => {
    const safeItem = item && typeof item === "object" && !Array.isArray(item) ? item : {};
    const result = { ...safeItem, rxBytesPerSecond: null, txBytesPerSecond: null, rateStatus: "baseline" };
    const indexValid = Number.isInteger(safeItem.index) && safeItem.index > 0 &&
      currentIndexCounts.get(safeItem.index) === 1;
    if (!indexValid) {
      result.rateStatus = "incomplete";
      return result;
    }
    const currentName = typeof safeItem.name === "string" ? safeItem.name.trim() : "";
    if (currentName && currentNameCounts.get(currentName) > 1) {
      result.rateStatus = "incomplete";
      return result;
    }
    if (ambiguousPreviousIndexes.has(safeItem.index)) {
      result.rateStatus = "incomplete";
      return result;
    }
    const prior = previousByIndex.get(safeItem.index);
    if (!intervalValid || !prior) return result;
    // Interface indexes can be reused after a router reconfiguration. Without a
    // stable name on both snapshots, do not attribute the counter delta to the
    // same interface; an index match alone is insufficient identity evidence.
    if (typeof safeItem.name !== "string" || !safeItem.name.trim() ||
        typeof prior.name !== "string" || !prior.name.trim()) {
      result.rateStatus = "incomplete";
      return result;
    }
    const previousName = prior.name.trim();
    if (previousNameCounts.get(previousName) > 1) {
      result.rateStatus = "incomplete";
      return result;
    }
    if (currentName !== previousName) return result;
    const currentRx = validCounter(item.bytesReceived);
    const previousRx = validCounter(prior.bytesReceived);
    const currentTx = validCounter(item.bytesSent);
    const previousTx = validCounter(prior.bytesSent);
    if (currentRx === null || previousRx === null || currentTx === null || previousTx === null) {
      result.rateStatus = "incomplete";
      return result;
    }
    if (currentRx < previousRx || currentTx < previousTx) {
      result.rateStatus = "counter_reset";
      return result;
    }
    result.rxBytesPerSecond = ((currentRx - previousRx) * 1000n / BigInt(elapsedMs)).toString();
    result.txBytesPerSecond = ((currentTx - previousTx) * 1000n / BigInt(elapsedMs)).toString();
    result.rateStatus = "available";
    return result;
  });
  return {
    ...current,
    sampleIntervalMs: intervalValid ? elapsedMs : null,
    interfaces
  };
}
