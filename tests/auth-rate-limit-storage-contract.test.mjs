import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../worker/migrations/0013_better_auth_persistent_rate_limits.sql', import.meta.url), 'utf8');
const readiness = worker.slice(worker.indexOf('const requiredColumns'), worker.indexOf('databaseReady = true;'));

test('Better Auth rate limits use shared D1 storage in Cloudflare Workers', () => {
  const configStart = worker.indexOf('rateLimit: {', worker.indexOf('function createAuth'));
  const configEnd = worker.indexOf('emailAndPassword:', configStart);
  const config = worker.slice(configStart, configEnd);
  assert.ok(configStart >= 0 && configEnd > configStart, 'auth must explicitly configure rate limiting');
  assert.match(config, /enabled:\\s*true/);
  assert.match(config, /storage:\\s*"database"/);
  assert.match(config, /"\\/sign-in/email":\\s*\\{\\s*window:\\s*60,\\s*max:\\s*3/);
  assert.match(config, /"\\/request-password-reset":\\s*\\{\\s*window:\\s*300,\\s*max:\\s*3/);
  assert.match(config, /"\\/reset-password":\\s*\\{\\s*window:\\s*300,\\s*max:\\s*5/);
});

test('D1 migration provides Better Auth rateLimit schema and readiness checks it', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "rateLimit"/);
  for (const column of ['"id" TEXT', '"key" TEXT NOT NULL UNIQUE', '"count" INTEGER', '"lastRequest" INTEGER']) {
    assert.ok(migration.includes(column), 'migration must include ' + column);
  }
  for (const column of ['"id"', '"key"', '"count"', '"lastRequest"']) {
    assert.ok(readiness.includes(column.replaceAll('"', '')), 'Worker readiness must require ' + column);
  }
});
