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
  /**
   * The runtime verifier requires an exact firmware value before it can
   * accept router identity evidence.
   */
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
    if (!isPlainRecord(evidence)) return unverified('Router identity evidence must be a plain object.');
    const evidenceFields = ['identity', 'source', 'authenticated', 'challengeVerified', 'hardwareRevision', 'observedAt', 'expiresAt'];
    if (evidenceFields.some((field) => !Object.hasOwn(evidence, field))) {
      return unverified('Router identity evidence must explicitly provide its own required fields.');
    }
    if (!isPlainRecord(evidence.identity)) return unverified('Router identity must be a plain object.');
    const identity = evidence.identity;
    const identityFields = ['manufacturer', 'model', 'firmware', 'confidence'];
    if (identityFields.some((field) => !Object.hasOwn(identity, field))) {
      return unverified('Router identity fields must be explicitly supplied.');
    }
    if (!Number.isFinite(now)) return unverified('Evidence assessment clock is invalid.');

    const reasons: string[] = [];
    const trustedSources = ['authenticated_router_api', 'cwmp', 'usp', 'snmp', 'controller_api'];
    if (typeof evidence.source !== 'string' || !trustedSources.includes(evidence.source)) {
      reasons.push('Evidence source is not an authenticated router management channel.');
    }
    if (evidence.authenticated !== true) reasons.push('The router management session is not authenticated.');
    if (evidence.challengeVerified !== true) reasons.push('A firmware-specific router-side identity challenge has not been verified.');
    if (identity.confidence !== 'verified') reasons.push('Router identity confidence has not been verified by the trusted evidence provider.');

    const requiredValues: Array<[string, unknown]> = [
      ['manufacturer', identity.manufacturer],
      ['exact model', identity.model],
      ['hardware revision', evidence.hardwareRevision],
      ['firmware version', identity.firmware]
    ];
    for (const [label, value] of requiredValues) {
      if (typeof value !== 'string' || value.trim().length === 0) reasons.push('Missing verified ' + label + '.');
    }

    const observedAt = typeof evidence.observedAt === 'string' ? Date.parse(evidence.observedAt) : Number.NaN;
    const expiresAt = typeof evidence.expiresAt === 'string' ? Date.parse(evidence.expiresAt) : Number.NaN;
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
