export function issueRouterProfileAttestation(
  claims: { uid: string; pid: string; gateway: string; integrationId: string },
  secret: string,
  now?: number
): Promise<string>;

export function verifyRouterProfileAttestation(
  token: string,
  secret: string,
  expected: { uid: string; pid: string; gateway: string; integrationId: string },
  now?: number
): Promise<{
  valid: boolean;
  claims?: {
    uid: string;
    pid: string;
    gateway: string;
    integrationId: string;
    iat: number;
    exp: number;
    v: number;
  };
}>;
