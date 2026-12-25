export interface RouterCapabilityAssessment {
  exactModel: boolean;
  wildcardOnly: boolean;
  firmwareVersion: string | null;
  firmwareVerified: boolean;
  adapterVerified: boolean;
  featureAvailable: boolean;
  capabilityVerified: boolean;
  reasons: string[];
}
export function assessRouterCapability(
  integration: {
    models?: string[];
    verificationStatus?: string;
    firmware?: { status?: string; testedVersions?: string[] };
    features?: Array<{ id?: string; state?: string }>;
  },
  model: string | null,
  featureId: string | undefined,
  reportedFirmwareVersion?: string | null
): RouterCapabilityAssessment;
