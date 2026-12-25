export type LocalTrafficHistorySample = {
  observedAt: string;
  interfaces: Array<{
    index: number;
    name: string;
    txBytesPerSecond: string | null;
    rxBytesPerSecond: string | null;
    rateStatus: 'baseline' | 'available' | 'counter_reset' | 'incomplete';
  }>;
};

const MAX_RAW_HISTORY_LENGTH = 2_000_000;
const MAX_SAMPLES_PER_ROUTER = 288;
const MAX_INTERFACES_PER_SAMPLE = 16;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const UINT64_MAX = 18446744073709551615n;
const RATE_STATUSES = new Set(['baseline', 'available', 'counter_reset', 'incomplete']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRate(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^\\d{1,20}$/.test(value)) return undefined;
  try {
    if (BigInt(value) > UINT64_MAX) return undefined;
  } catch {
    return undefined;
  }
  return value;
}

export function normalizeTrafficHistorySample(
  value: unknown,
  now = Date.now(),
): LocalTrafficHistorySample | null {
  if (!isRecord(value) || typeof value.observedAt !== 'string') return null;
  const observedMs = Date.parse(value.observedAt);
  if (!Number.isFinite(observedMs) || observedMs < now - 86400000 || observedMs > now + MAX_FUTURE_SKEW_MS) return null;
  if (!Array.isArray(value.interfaces)) return null;

  const interfaces: LocalTrafficHistorySample['interfaces'] = [];
  const seenIndexes = new Set<number>();
  for (const candidate of value.interfaces.slice(0, MAX_INTERFACES_PER_SAMPLE)) {
    if (!isRecord(candidate) || !Number.isInteger(candidate.index) || (candidate.index as number) < 1 || (candidate.index as number) > 65535) continue;
    const index = candidate.index as number;
    if (seenIndexes.has(index)) continue;
    if (typeof candidate.name !== 'string' || candidate.name.length > 80) continue;
    if (typeof candidate.rateStatus !== 'string' || !RATE_STATUSES.has(candidate.rateStatus)) continue;
    const tx = normalizeRate(candidate.txBytesPerSecond);
    const rx = normalizeRate(candidate.rxBytesPerSecond);
    if (tx === undefined || rx === undefined) continue;
    seenIndexes.add(index);
    interfaces.push({
      index,
      name: candidate.name,
      txBytesPerSecond: tx,
      rxBytesPerSecond: rx,
      rateStatus: candidate.rateStatus as LocalTrafficHistorySample['interfaces'][number]['rateStatus'],
    });
  }
  if (!interfaces.length) return null;
  return { observedAt: value.observedAt, interfaces };
}

export function readLocalTrafficHistory(
  raw: string | null,
  allowedEnrollmentIds: string[],
  now = Date.now(),
): Record<string, LocalTrafficHistorySample[]> {
  if (!raw || raw.length > MAX_RAW_HISTORY_LENGTH || !allowedEnrollmentIds.length) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const allowed = new Set(allowedEnrollmentIds);
    const history: Record<string, LocalTrafficHistorySample[]> = {};
    for (const [enrollmentId, rawSamples] of Object.entries(parsed)) {
      if (!allowed.has(enrollmentId) || !Array.isArray(rawSamples)) continue;
      const samples = rawSamples
        .map(sample => normalizeTrafficHistorySample(sample, now))
        .filter((sample): sample is LocalTrafficHistorySample => sample !== null)
        .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
      const unique = samples.filter((sample, index) => index === 0 || sample.observedAt !== samples[index - 1].observedAt);
      if (unique.length) history[enrollmentId] = unique.slice(-MAX_SAMPLES_PER_ROUTER);
    }
    return history;
  } catch {
    return {};
  }
}
