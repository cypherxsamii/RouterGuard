export type RouterCommandAction = "read_status" | "read_clients" | "read_counters" | "read_dns" | "block_device" | "unblock_device" | "set_dns" | "set_qos" | "reboot" | "restore_config";
export interface RouterCommandRequest {
  routerProfileId: string;
  gateway: string;
  integrationId: string;
  action: RouterCommandAction;
  ownerConfirmed?: boolean;
}
export interface TrustedRouterCommandEvidence {
  plan: "basic" | "advanced" | "pro";
  integrationId: string;
  adapterVerified: boolean;
  capabilityVerified: boolean;
  routerIdentityVerified: boolean;
  routerSideAuthorizationVerified: boolean;
  recoveryPrepared?: boolean;
}
export function authorizeRouterCommand(input: RouterCommandRequest | Record<string, unknown>, trustedEvidence?: TrustedRouterCommandEvidence): { allowed: boolean; code: string; reason: string; action?: RouterCommandAction; capability?: string; write?: boolean };
export function routerCommandActionNames(): RouterCommandAction[];
