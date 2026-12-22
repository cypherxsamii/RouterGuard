export interface CwmpEnrollmentEvidenceInput {
  status?: string | null;
  lastInformAt?: string | null;
  expiresAt?: string | null;
  observedManufacturer?: string | null;
  manufacturer?: string | null;
  observedProductClass?: string | null;
  productClass?: string | null;
  serialNumber?: string | null;
  expectedSerialNumber?: string | null;
  deviceInfoJson?: string | Record<string, unknown> | null;
  deviceInfoUpdatedAt?: string | null;
}

export interface CwmpEnrollmentEvidence {
  channelStatus: "authenticated_fresh" | "not_ready";
  identityEvidence: "router_reported_identity_authenticated" | "incomplete";
  observedAt: string | null;
  deviceInfoComplete: boolean;
  reasons: string[];
  routerOwnership: "not_verified";
  routerControlAuthorized: false;
}

export function assessCwmpEnrollmentEvidence(
  enrollment: CwmpEnrollmentEvidenceInput,
  now?: number
): CwmpEnrollmentEvidence;
