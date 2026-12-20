import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_NETWORK_SESSION_KEY,
  appendNetworkSessionRecord,
  clearActiveNetworkSession,
  readActiveNetworkSession,
  serializeNetworkSession,
  startNetworkSession
} from '../src/networkSessionStore.mjs';

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}

test('starts a fresh session for one exact local router profile', () => {
  const storage = new MemoryStorage();
  const session = startNetworkSession(storage, 'profile-a', '192.168.1.1', '2026-12-20T12:00:00.000Z');
  assert.equal(session.profileId, 'profile-a');
  assert.equal(session.gateway, '192.168.1.1');
  assert.deepEqual(readActiveNetworkSession(storage)?.records, []);
});
test('accepts records only for the active profile and gateway', () => {
  const storage = new MemoryStorage();
  startNetworkSession(storage, 'profile-a', '192.168.1.1');
  const updated = appendNetworkSessionRecord(storage, 'profile-a', '192.168.1.1', {
    kind: 'traffic_sample', capturedAt: '2026-12-20T12:01:00.000Z', data: { downloadBytes: 1200, uploadBytes: 240 }
  });
  assert.equal(updated.records.length, 1);
  assert.throws(() => appendNetworkSessionRecord(storage, 'profile-b', '192.168.1.1', {
    kind: 'traffic_sample', capturedAt: '2026-12-20T12:02:00.000Z', data: { downloadBytes: 1 }
  }), /does not match/);
});
test('rejects credentials and oversized record payloads', () => {
  const storage = new MemoryStorage();
  startNetworkSession(storage, 'profile-a', '192.168.1.1');
  assert.throws(() => appendNetworkSessionRecord(storage, 'profile-a', '192.168.1.1', {
    kind: 'security_event', capturedAt: new Date().toISOString(), data: { routerPassword: 'do-not-store' }
  }), /sensitive fields/);
  assert.throws(() => appendNetworkSessionRecord(storage, 'profile-a', '192.168.1.1', {
    kind: 'packet_metadata', capturedAt: new Date().toISOString(), data: { metadata: 'x'.repeat(140_000) }
  }), /too large/);
});
test('switching session replaces the active context and clearing removes it', () => {
  const storage = new MemoryStorage();
  startNetworkSession(storage, 'profile-a', '192.168.1.1');
  appendNetworkSessionRecord(storage, 'profile-a', '192.168.1.1', {
    kind: 'dns_event', capturedAt: new Date().toISOString(), data: { domain: 'example.test' }
  });
  const old = readActiveNetworkSession(storage);
  assert.match(serializeNetworkSession(old), /routerguard-network-session/);
  startNetworkSession(storage, 'profile-b', '192.168.2.1');
  assert.equal(readActiveNetworkSession(storage).profileId, 'profile-b');
  assert.deepEqual(readActiveNetworkSession(storage).records, []);
  clearActiveNetworkSession(storage);
  assert.equal(storage.getItem(ACTIVE_NETWORK_SESSION_KEY), null);
});
test('rejects invalid gateway addresses', () => {
  const storage = new MemoryStorage();
  assert.throws(() => startNetworkSession(storage, 'profile-a', '8.8.8.8'), /private IPv4 gateway/);
});

test('stores physical router identity and authorization session separately from profile metadata', () => {
  const storage = new MemoryStorage();
  const session = startNetworkSession(storage, 'profile-a', '192.168.1.1', '2026-12-20T12:00:00.000Z', {
    routerIdentity: 'router-hardware-id-a', sessionId: 'router-auth-session-a'
  });
  assert.equal(session.routerIdentity, 'router-hardware-id-a');
  assert.equal(session.authorizationSessionId, 'router-auth-session-a');
  assert.equal(readActiveNetworkSession(storage)?.authorizationSessionId, 'router-auth-session-a');
  assert.throws(() => startNetworkSession(storage, 'profile-a', '192.168.1.1', undefined, {
    routerIdentity: '', sessionId: 'missing-identity'
  }), /verified router identity/);
});
