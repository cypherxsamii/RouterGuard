import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';

test('D1 migration numeric prefixes are unique and CWMP migrations remain sequential', async () => {
  const files = (await readdir(new URL('../worker/migrations/', import.meta.url)))
    .filter((name) => /^\d+_.+\.sql$/.test(name));
  const prefixes = files.map((name) => name.match(/^(\d+)_/)[1]);
  assert.equal(new Set(prefixes).size, prefixes.length, 'D1 migration numeric prefixes must be unique');
  assert.ok(files.includes('0011_router_cwmp_rpc_timeout.sql'));
  assert.ok(files.includes('0012_router_cwmp_auth_rate_limits.sql'));
  assert.ok(files.includes('0013_router_cwmp_data_model_fallback.sql'));
  assert.ok(files.includes('0017_router_cwmp_traffic_snapshots.sql'));
  assert.ok(files.includes('0018_router_cwmp_traffic_history.sql'));
});
