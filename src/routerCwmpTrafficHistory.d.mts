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

export function normalizeTrafficHistorySample(value: unknown, now?: number): LocalTrafficHistorySample | null;
export function readLocalTrafficHistory(
  raw: string | null,
  allowedEnrollmentIds: string[],
  now?: number,
): Record<string, LocalTrafficHistorySample[]>;
