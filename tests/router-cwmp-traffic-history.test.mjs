import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrafficHistorySample, readLocalTrafficHistory } from '../src/routerCwmpTrafficHistory.mjs';

const now = Date.parse('2026-12-25T12:00:00.000Z');
const sample = (observedAt, overrides = {}) => ({
  observedAt,
  interfaces: [{
    index: 1,
    name: 'WAN',
    txBytesPerSecond: '120',
    rxBytesPerSecond: '240',
    rateStatus: 'available',
    ...overrides,
  }],
});

test('local traffic history rejects malformed JSON and non-object roots', () => {
  assert.deepEqual(readLocalTrafficHistory('{broken', ['router-a'], now), {});
  assert.deepEqual(readLocalTrafficHistory('[]', ['router-a'], now), {});
  assert.deepEqual(readLocalTrafficHistory('null', ['router-a'], now), {});
});

test('local traffic history is scoped to currently active enrollment IDs', () => {
  const raw = JSON.stringify({
    'router-a': [sample('2026-12-25T11:59:00.000Z')],
    'router-b': [sample('2026-12-25T11:58:00.000Z')],
  });
  assert.deepEqual(Object.keys(readLocalTrafficHistory(raw, ['router-a'], now)), ['router-a']);
});

test('local traffic history discards stale and implausibly future samples', () => {
  const raw = JSON.stringify({
    'router-a': [
      sample('2026-12-24T11:59:00.000Z'),
      sample('2026-12-25T12:06:00.000Z'),
      sample('2026-12-25T11:59:00.000Z'),
    ],
  });
  const result = readLocalTrafficHistory(raw, ['router-a'], now);
  assert.equal(result['router-a'].length, 1);
  assert.equal(result['router-a'][0].observedAt, '2026-12-25T11:59:00.000Z');
});

test('local traffic history validates interface identity, rate strings and status', () => {
  const valid = sample('2026-12-25T11:59:00.000Z');
  const invalid = sample('2026-12-25T11:59:30.000Z', { txBytesPerSecond: '1e9' });
  const unknownStatus = sample('2026-12-25T11:59:45.000Z', { rateStatus: 'connected' });
  const result = readLocalTrafficHistory(JSON.stringify({ 'router-a': [valid, invalid, unknownStatus] }), ['router-a'], now);
  assert.equal(result['router-a'].length, 1);
  assert.equal(result['router-a'][0].interfaces[0].txBytesPerSecond, '120');
});

test('local traffic history deduplicates timestamps and retains at most 288 samples', () => {
  const samples = Array.from({ length: 300 }, (_, index) => sample(new Date(now - (299 - index) * 1000).toISOString()));
  samples.push(sample(new Date(now - 1000).toISOString()));
  const result = readLocalTrafficHistory(JSON.stringify({ 'router-a': samples }), ['router-a'], now);
  assert.equal(result['router-a'].length, 288);
  assert.equal(result['router-a'][0].observedAt, new Date(now - 287000).toISOString());
});

test('oversized local storage payloads are rejected before JSON parsing', () => {
  assert.deepEqual(readLocalTrafficHistory(' '.repeat(2_000_001), ['router-a'], now), {});
});

test('sample normalization rejects duplicate interface indexes and uint64 overflow', () => {
  const value = {
    observedAt: '2026-12-25T11:59:00.000Z',
    interfaces: [
      { index: 1, name: 'WAN', txBytesPerSecond: '18446744073709551616', rxBytesPerSecond: '1', rateStatus: 'available' },
      { index: 1, name: 'WAN', txBytesPerSecond: '2', rxBytesPerSecond: '3', rateStatus: 'available' },
      { index: 2, name: 'LAN', txBytesPerSecond: '2', rxBytesPerSecond: '3', rateStatus: 'available' },
    ],
  };
  const result = normalizeTrafficHistorySample(value, now);
  assert.deepEqual(result?.interfaces.map(item => item.index), [2]);
});
