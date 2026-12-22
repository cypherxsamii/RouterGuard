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
  identity: RouterIdentity;
  hardwareRevision?: string;
  source: RouterEvidenceSource;
  authenticated: boolean;
  challengeVerified: boolean;
  observedAt?: string;
  expiresAt?: string;
}

export interface RouterIdentityEvidenceAssessment {
  status: 'unverified' | 'verified';
  reasons: string[];
  verifiedAt: string | null;
}

/**
 * Conservative gate for identity evidence.
 *
 * A manufacturer/model text match, manually entered profile, reachable HTTP
 * page, or account/profile attestation is never sufficient. The caller must
 * provide evidence produced by a firmware-specific, authenticated router-side
 * challenge and a fresh observation. This helper does not perform that
 * challenge and must not be used to manufacture an attestation.
 */
export function assessRouterIdentityEvidence(
  evidence: RouterIdentityEvidence,
  now: number = Date.now()
): RouterIdentityEvidenceAssessment {
  const reasons: string[] = [];
  const trustedSources: RouterEvidenceSource[] = [
    'authenticated_router_api',
    'cwmp',
    'usp',
    'snmp',
    'controller_api'
  ];
  const identity = evidence.identity;
  const requiredValues: Array<[string, string | undefined]> = [
    ['manufacturer', identity.manufacturer],
    ['exact model', identity.model],
    ['hardware revision', evidence.hardwareRevision],
    ['firmware version', identity.firmware]
  ];

  if (!trustedSources.includes(evidence.source)) {
    reasons.push('Evidence source is not an authenticated router management channel.');
  }
  if (evidence.authenticated !== true) {
    reasons.push('The router management session is not authenticated.');
  }
  if (evidence.challengeVerified !== true) {
    reasons.push('A firmware-specific router-side identity challenge has not been verified.');
  }
  if (identity.confidence !== 'verified') {
    reasons.push('Router identity confidence has not been verified by the trusted evidence provider.');
  }
  for (const [label, value] of requiredValues) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      reasons.push('Missing verified ' + label + '.');
    }
  }

  const observedAt = evidence.observedAt ? Date.parse(evidence.observedAt) : Number.NaN;
  const expiresAt = evidence.expiresAt ? Date.parse(evidence.expiresAt) : Number.NaN;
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
}
