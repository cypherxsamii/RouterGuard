export function generateCwmpSecret(): string;
export function hashCwmpSecret(secret: string): Promise<string>;
export function verifyCwmpSecret(secret: string, expectedHash: string): Promise<boolean>;
export function parseBasicAuthorization(header: string | null): { username: string; password: string } | null;
export function parseCwmpInform(xml: string): { manufacturer: string; oui: string; productClass: string; serialNumber: string; cwmpId: string; cwmpNamespace: string } | null;
export function matchesCwmpIdentity(expected: { manufacturer: string; productClass: string; serialNumber?: string | null }, actual: { manufacturer: string; productClass: string; serialNumber: string }): boolean;
export function buildInformResponse(cwmpId: string, cwmpNamespace: string): string;
export function cwmpUnauthorizedResponse(): Response;

export function parseCwmpParameterValuesResponse(xml: string, mode?: "device_info" | "hosts" | "hosts_count" | "traffic" | "wifi"): Record<string, string>;
export function buildGetParameterValuesRequest(cwmpId: string, cwmpNamespace: string, profile?: 'igd' | 'device2', requestType?: 'device_info' | 'hosts_count' | 'hosts' | 'traffic' | 'wifi' | 'wifi_metadata', hostCount?: number, hostInterfaceIndex?: number, wifiMetadataPaths?: string[]): string;
export function readCwmpHeaderId(xml: string): string;
export function parseCwmpFaultResponse(xml: string): true;
