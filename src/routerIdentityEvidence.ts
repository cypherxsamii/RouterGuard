import type {RouterIdentity} from './types';

export type RouterEvidenceSource =
  | 'manual_profile'
  | 'registry_match'
  | 'gateway_http'
  | 'authenticated_router_api'
  | 'cwmp'
  | 'usp'
  | 'snmp'
  | 'controller_api';

export interface RouterIdentityEvidence {
  identity: RouterIdentity & { firmware: string };
  hardwareRevision: string;
  source: RouterEvidenceSource;
  authenticated: boolean;
  challengeVerified: boolean;
  observedAt: string;
  expiresAt: string;
}

export interface RouterIdentityEvidenceAssessment {
  status: 'unverified' | 'verified';
  reasons: string[];
  verifiedAt: string | null;
}

const parseRfc3339Timestamp = (value: unknown): number => {
  if (typeof value !== 'string') return Number.NaN;
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})T([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)$/.exec(value);
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return Number.NaN;
  return Date.parse(value);
};

const unverified = (reason: string): RouterIdentityEvidenceAssessment => ({
  status: 'unverified',
  reasons: [reason],
  verifiedAt: null
});

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const readExactOwnDataFields = (
  value: unknown,
  fields: readonly string[]
): Record<string, unknown> | null => {
  if (!isPlainRecord(value)) return null;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some((key) => typeof key !== 'string' || !fields.includes(key))) return null;
  const values: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return null;
    values[field] = descriptor.value;
  }
  return values;
};

/**
 * Conservative gate for identity evidence. This validates evidence supplied by
 * a trusted adapter; it does not perform a router challenge or create proof.
 * Malformed runtime input always fails closed instead of throwing.
 */
export function assessRouterIdentityEvidence(
  evidence: RouterIdentityEvidence,
  now: number = Date.now()
): RouterIdentityEvidenceAssessment {
  try {
    const evidenceValues = readExactOwnDataFields(evidence, [
      'identity', 'source', 'authenticated', 'challengeVerified', 'hardwareRevision', 'observedAt', 'expiresAt'
    ]);
    if (!evidenceValues) return unverified('Router identity evidence must contain only its required own data fields.');
    const identityValues = readExactOwnDataFields(evidenceValues.identity, [
      'manufacturer', 'model', 'firmware', 'confidence'
    ]);
    if (!identityValues) return unverified('Router identity must contain only its required own data fields.');
    if (!Number.isFinite(now)) return unverified('Evidence assessment clock is invalid.');

    const reasons: string[] = [];
    const trustedSources = ['authenticated_router_api', 'cwmp', 'usp', 'snmp', 'controller_api'];
    if (typeof evidenceValues.source !== 'string' || !trustedSources.includes(evidenceValues.source)) {
      reasons.push('Evidence source is not an authenticated router management channel.');
    }
    if (evidenceValues.authenticated !== true) reasons.push('The router management session is not authenticated.');
    if (evidenceValues.challengeVerified !== true) reasons.push('A firmware-specific router-side identity challenge has not been verified.');
    if (identityValues.confidence !== 'verified') reasons.push('Router identity confidence has not been verified by the trusted evidence provider.');

    const requiredValues: Array<[string, unknown]> = [
      ['manufacturer', identityValues.manufacturer],
      ['exact model', identityValues.model],
      ['hardware revision', evidenceValues.hardwareRevision],
      ['firmware version', identityValues.firmware]
    ];
    for (const [label, value] of requiredValues) {
      if (typeof value !== 'string' || value.trim().length === 0) reasons.push('Missing verified ' + label + '.');
    }

    const observedAt = parseRfc3339Timestamp(evidenceValues.observedAt);
    const expiresAt = parseRfc3339Timestamp(evidenceValues.expiresAt);
    if (!Number.isFinite(observedAt)) {
      reasons.push('Evidence observation timestamp is missing or invalid.');
    } else if (observedAt > now) {
      reasons.push('Evidence observation timestamp is in the future.');
    } else if (now - observedAt > 5 * 60 * 1000) {
      reasons.push('Router identity evidence is older than five minutes.');
    }
    if (!Number.isFinite(expiresAt)) {
      reasons.push('Evidence expiry timestamp is missing or invalid.');
    } else if (expiresAt <= now) {
      reasons.push('Router identity evidence has expired.');
    } else if (Number.isFinite(observedAt) && expiresAt <= observedAt) {
      reasons.push('Evidence expiry must be later than its observation time.');
    }

    return {
      status: reasons.length === 0 ? 'verified' : 'unverified',
      reasons,
      verifiedAt: reasons.length === 0 ? new Date(observedAt).toISOString() : null
    };
  } catch {
    return unverified('Router identity evidence is malformed or could not be safely inspected.');
  }
}
