const MAX_RAW_HISTORY_LENGTH = 2_000_000;
const MAX_SAMPLES_PER_ROUTER = 288;
const MAX_INTERFACES_PER_SAMPLE = 16;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const UINT64_MAX = 18446744073709551615n;
const RATE_STATUSES = new Set(['baseline', 'available', 'counter_reset', 'incomplete']);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRate(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^\\d{1,20}$/.test(value)) return undefined;
  try {
    if (BigInt(value) > UINT64_MAX) return undefined;
  } catch {
    return undefined;
  }
  return value;
}

export function normalizeTrafficHistorySample(value, now = Date.now()) {
  if (!isRecord(value) || typeof value.observedAt !== 'string') return null;
  const observedMs = Date.parse(value.observedAt);
  if (!Number.isFinite(observedMs) || observedMs < now - 86400000 || observedMs > now + MAX_FUTURE_SKEW_MS) return null;
  if (!Array.isArray(value.interfaces)) return null;

  const interfaces = [];
  const seenIndexes = new Set();
  for (const candidate of value.interfaces.slice(0, MAX_INTERFACES_PER_SAMPLE)) {
    if (!isRecord(candidate) || !Number.isInteger(candidate.index) || candidate.index < 1 || candidate.index > 65535) continue;
    if (seenIndexes.has(candidate.index)) continue;
    if (typeof candidate.name !== 'string' || candidate.name.length > 80) continue;
    if (typeof candidate.rateStatus !== 'string' || !RATE_STATUSES.has(candidate.rateStatus)) continue;
    const tx = normalizeRate(candidate.txBytesPerSecond);
    const rx = normalizeRate(candidate.rxBytesPerSecond);
    if (tx === undefined || rx === undefined) continue;
    seenIndexes.add(candidate.index);
    interfaces.push({
      index: candidate.index,
      name: candidate.name,
      txBytesPerSecond: tx,
      rxBytesPerSecond: rx,
      rateStatus: candidate.rateStatus,
    });
  }
  if (!interfaces.length) return null;
  return { observedAt: value.observedAt, interfaces };
}

export function readLocalTrafficHistory(raw, allowedEnrollmentIds, now = Date.now()) {
  if (!raw || raw.length > MAX_RAW_HISTORY_LENGTH || !allowedEnrollmentIds.length) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const allowed = new Set(allowedEnrollmentIds);
    const history = {};
    for (const [enrollmentId, rawSamples] of Object.entries(parsed)) {
      if (!allowed.has(enrollmentId) || !Array.isArray(rawSamples)) continue;
      const samples = rawSamples
        .map(sample => normalizeTrafficHistorySample(sample, now))
        .filter(sample => sample !== null)
        .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
      const unique = samples.filter((sample, index) => index === 0 || sample.observedAt !== samples[index - 1].observedAt);
      if (unique.length) history[enrollmentId] = unique.slice(-MAX_SAMPLES_PER_ROUTER);
    }
    return history;
  } catch {
    return {};
  }
}
