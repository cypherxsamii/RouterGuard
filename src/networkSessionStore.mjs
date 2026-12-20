export const ACTIVE_NETWORK_SESSION_KEY = 'routerguard-active-network-session-v1';
const MAX_RECORDS = 1000;
const MAX_RECORD_BYTES = 128 * 1024;
const ALLOWED_KINDS = new Set(['device_snapshot', 'traffic_sample', 'dns_event', 'security_event', 'packet_metadata']);
const FORBIDDEN_KEY = /password|passwd|token|cookie|secret|credential|authorization|privatekey|api.?key|payload|rawpacket|packetbytes|framebytes/i;

function validGateway(value) {
  const parts = value.split('.');
  return parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255) &&
    (parts[0] === '10' || (parts[0] === '192' && parts[1] === '168') ||
      (parts[0] === '172' && Number(parts[1]) >= 16 && Number(parts[1]) <= 31));
}
function containsForbiddenKey(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(item => containsForbiddenKey(item, depth + 1));
  return Object.entries(value).some(([key, item]) => FORBIDDEN_KEY.test(key) || containsForbiddenKey(item, depth + 1));
}
function validSession(value) {
  if (!value || typeof value !== 'object') return false;
  const session = value;
  return typeof session.id === 'string' && typeof session.profileId === 'string' &&
    typeof session.gateway === 'string' && validGateway(session.gateway) &&
    typeof session.startedAt === 'string' && typeof session.updatedAt === 'string' &&
    Array.isArray(session.records) && session.records.length <= MAX_RECORDS &&
    session.records.every(record => record && typeof record.id === 'string' &&
      ALLOWED_KINDS.has(record.kind) && typeof record.capturedAt === 'string' &&
      record.data && typeof record.data === 'object' && !Array.isArray(record.data) &&
      !containsForbiddenKey(record.data));
}
function createSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'session-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}
export function readActiveNetworkSession(storage) {
  try {
    const raw = storage.getItem(ACTIVE_NETWORK_SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return validSession(value) ? value : null;
  } catch { return null; }
}
export function startNetworkSession(storage, profileId, gateway, now = new Date().toISOString(), authorization) {
  if (typeof profileId !== 'string' || !profileId.trim() || typeof gateway !== 'string' || !validGateway(gateway)) {
    throw new Error('A profile ID and private IPv4 gateway are required.');
  }
  if (authorization && (typeof authorization.routerIdentity !== 'string' || !authorization.routerIdentity.trim() || typeof authorization.sessionId !== 'string' || !authorization.sessionId.trim())) throw new Error('A verified router identity and authorization session ID are required.');
  const session = { id: createSessionId(), profileId, gateway, ...(authorization ? { routerIdentity: authorization.routerIdentity, authorizationSessionId: authorization.sessionId } : {}), startedAt: now, updatedAt: now, records: [] };
  storage.setItem(ACTIVE_NETWORK_SESSION_KEY, JSON.stringify(session));
  return session;
}
export function appendNetworkSessionRecord(storage, profileId, gateway, record) {
  const session = readActiveNetworkSession(storage);
  if (!session || session.profileId !== profileId || session.gateway !== gateway) {
    throw new Error('The active network session does not match this router profile.');
  }
  if (!record || !ALLOWED_KINDS.has(record.kind)) throw new Error('Unsupported network record type.');
  if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data) || containsForbiddenKey(record.data)) {
    throw new Error('Network record contains invalid or sensitive fields and was not saved.');
  }
  if (JSON.stringify(record.data).length > MAX_RECORD_BYTES) throw new Error('Network record is too large to store locally.');
  if (session.records.length >= MAX_RECORDS) throw new Error('Network session record limit reached. Export the session before continuing.');
  const updated = { ...session, updatedAt: record.capturedAt, records: [...session.records, { ...record, id: createSessionId() }] };
  storage.setItem(ACTIVE_NETWORK_SESSION_KEY, JSON.stringify(updated));
  return updated;
}
export function clearActiveNetworkSession(storage) {
  storage.removeItem(ACTIVE_NETWORK_SESSION_KEY);
}
export function serializeNetworkSession(session) {
  return JSON.stringify({ format: 'routerguard-network-session', version: 1, exportedAt: new Date().toISOString(), session }, null, 2);
}
