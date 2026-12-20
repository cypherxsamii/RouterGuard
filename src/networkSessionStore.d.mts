export type NetworkRecordKind = 'device_snapshot' | 'traffic_sample' | 'dns_event' | 'security_event' | 'packet_metadata';
export interface NetworkSessionRecord {
  id: string;
  kind: NetworkRecordKind;
  capturedAt: string;
  data: Record<string, unknown>;
}
export interface NetworkSession {
  id: string;
  profileId: string;
  gateway: string;
  routerIdentity?: string;
  authorizationSessionId?: string;
  startedAt: string;
  updatedAt: string;
  records: NetworkSessionRecord[];
}
export interface SessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export const ACTIVE_NETWORK_SESSION_KEY: string;
export function readActiveNetworkSession(storage: SessionStorage): NetworkSession | null;
export function startNetworkSession(storage: SessionStorage, profileId: string, gateway: string, now?: string, authorization?: { routerIdentity: string; sessionId: string }): NetworkSession;
export function appendNetworkSessionRecord(storage: SessionStorage, profileId: string, gateway: string, record: Omit<NetworkSessionRecord, 'id'>): NetworkSession;
export function clearActiveNetworkSession(storage: SessionStorage): void;
export function serializeNetworkSession(session: NetworkSession): string;
