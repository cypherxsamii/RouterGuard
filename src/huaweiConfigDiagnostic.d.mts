export type HuaweiConfigDiagnostic = {
  format: "huawei-internet-gateway-device";
  cwmp: "enabled" | "disabled" | "unknown";
  periodicInform: "enabled" | "disabled" | "unknown";
  periodicInformIntervalSeconds: number | null;
  acsUrlConfigured: boolean;
  acsUsernameConfigured: boolean;
  acsPasswordConfigured: boolean;
  connectionRequestUrlConfigured: boolean;
  connectionRequestCredentialsConfigured: boolean;
  stun: "enabled" | "disabled" | "unknown";
  managementServerFound: true;
  safeToRestore: false;
  connectionReady: boolean;
  warnings: string[];
};

export function inspectHuaweiConfigText(input: string): HuaweiConfigDiagnostic;
export function inspectHuaweiConfigFile(file: File): Promise<HuaweiConfigDiagnostic>;
