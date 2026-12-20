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
  startedAt: string;
  updatedAt: string;
  records: NetworkSessionRecord[];
}

export interface SessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const ACTIVE_NETWORK_SESSION_KEY = 'routerguard-active-network-session-v1';
const MAX_RECORDS = 1000;
const MAX_RECORD_BYTES = 128 * 1024;
const FORBIDDEN_KEY = /password|passwd|token|cookie|secret|credential|authorization|privatekey|api.?key/i;

function validGateway(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every(part => /^\\d{1,3}$/.test(part) && Number(part) <= 255) &&
    (parts[0] === '10' || (parts[0] === '192' && parts[1] === '168') ||
      (parts[0] === '172' && Number(parts[1]) >= 16 && Number(parts[1]) <= 31));
}

function containsForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(item => containsForbiddenKey(item, depth + 1));
  return Object.entries(value as Record<string, unknown>).some(([key, item]) =>
    FORBIDDEN_KEY.test(key) || containsForbiddenKey(item, depth + 1));
}

function validSession(value: unknown): value is NetworkSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as NetworkSession;
  return typeof session.id === 'string' && typeof session.profileId === 'string' &&
    typeof session.gateway === 'string' && validGateway(session.gateway) &&
    typeof session.startedAt === 'string' && typeof session.updatedAt === 'string' &&
    Array.isArray(session.records) && session.records.length <= MAX_RECORDS &&
    session.records.every(record => record && typeof record.id === 'string' &&
      ['device_snapshot', 'traffic_sample', 'dns_event', 'security_event', 'packet_metadata'].includes(record.kind) &&
      typeof record.capturedAt === 'string' && !!record.data && typeof record.data === 'object' &&
      !Array.isArray(record.data) && !containsForbiddenKey(record.data));
}

export function readActiveNetworkSession(storage: SessionStorage): NetworkSession | null {
  try {
    const raw = storage.getItem(ACTIVE_NETWORK_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return validSession(value) ? value : null;
  } catch {
    return null;
  }
}

export function startNetworkSession(storage: SessionStorage, profileId: string, gateway: string, now = new Date().toISOString()): NetworkSession {
  if (!profileId.trim() || !validGateway(gateway)) throw new Error('A profile ID and private IPv4 gateway are required.');
  const session: NetworkSession = {
    id: createSessionId(),
    profileId,
    gateway,
    startedAt: now,
    updatedAt: now,
    records: []
  };
  storage.setItem(ACTIVE_NETWORK_SESSION_KEY, JSON.stringify(session));
  return session;
}

export function appendNetworkSessionRecord(
  storage: SessionStorage,
  profileId: string,
  gateway: string,
  record: Omit<NetworkSessionRecord, 'id'>
): NetworkSession {
  const session = readActiveNetworkSession(storage);
  if (!session || session.profileId !== profileId || session.gateway !== gateway) {
    throw new Error('The active network session does not match this router profile.');
  }
  if (!['device_snapshot', 'traffic_sample', 'dns_event', 'security_event', 'packet_metadata'].includes(record.kind)) {
    throw new Error('Unsupported network record type.');
  }
  if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data) || containsForbiddenKey(record.data)) {
    throw new Error('Network record contains invalid or sensitive fields and was not saved.');
  }
  const serialized = JSON.stringify(record.data);
  if (serialized.length > MAX_RECORD_BYTES) throw new Error('Network record is too large to store locally.');
  if (session.records.length >= MAX_RECORDS) throw new Error('Network session record limit reached. Export the session before continuing.');
  const updated: NetworkSession = {
    ...session,
    updatedAt: record.capturedAt,
    records: [...session.records, { ...record, id: createSessionId() }]
  };
  storage.setItem(ACTIVE_NETWORK_SESSION_KEY, JSON.stringify(updated));
  return updated;
}

export function clearActiveNetworkSession(storage: SessionStorage): void {
  storage.removeItem(ACTIVE_NETWORK_SESSION_KEY);
}

export function serializeNetworkSession(session: NetworkSession): string {
  return JSON.stringify({
    format: 'routerguard-network-session',
    version: 1,
    exportedAt: new Date().toISOString(),
    session
  }, null, 2);
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'session-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}
