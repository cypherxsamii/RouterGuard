import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

test('account-scoped reads and writes derive ownership from the verified session', () => {
  assert.match(worker, /auth\.api\.getSession\(\{\s*headers:\s*request\.headers\s*\}\)/);
  assert.match(worker, /account_access_controls WHERE account_id=\? LIMIT 1"\)\.bind\(session\.user\.id\)/);
  assert.match(worker, /activation_key_activations a JOIN activation_keys k ON k\.id=a\.key_id WHERE a\.account_id=\? AND/);
  assert.match(worker, /\.bind\(session\.user\.id,now\)\.first/);
  assert.match(worker, /DELETE FROM session WHERE userId=\?"\)\.bind\(targetId\)/);
});

test('SQL statements are static and user-controlled values are bound separately', () => {
  // Dynamic SQL text is not permitted. Table names in PRAGMA checks are a
  // fixed, server-authored allowlist; all runtime values must use bind().
  const prepareCalls = [...worker.matchAll(/\.prepare\(([\s\S]*?)\)\s*(?:\.bind\(([\s\S]*?)\))?/g)];
  assert.ok(prepareCalls.length >= 19, 'expected to inspect all currently matched Worker D1 query calls');
  for (const [, sqlExpression] of prepareCalls) {
    if (sqlExpression.includes('${')) {
      // The only interpolated SQL is PRAGMA table_info, where the identifier
      // comes from Object.entries(requiredColumns), a fixed server-side map.
      // The generic prepare-call matcher ends at the first SQL parenthesis,
      // so validate the complete template literal directly against Worker source.
      assert.match(worker, /\.prepare\(\x60PRAGMA table_info\("\$\{table\}"\)\x60\)/);
      assert.match(worker, /const requiredColumns: Record<string, string\[\]> = \{[\s\S]*?\};[\s\S]*?Object\.entries\(requiredColumns\)/);
    }
    assert.ok(!/\+\s*(?:request|body|url|session|target|key|raw|email)/i.test(sqlExpression),
      'SQL text must not concatenate request-derived values');
  }
  assert.match(worker, /WHERE lower\(u\.email\)=\? LIMIT 1"\)\.bind\(loginAccountEmail\)/);
  assert.match(worker, /WHERE id=\? LIMIT 1"\)\.bind\(targetId\)/);
  assert.ok(worker.includes("WHERE key_hash=?"));
  assert.ok(worker.includes("WHERE a.key_id=? AND a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>?"));
  assert.match(worker, /\.bind\(keyHash\)\.first/);
  assert.match(worker, /if \(key\.status !== "active" \|\| key\.expiresAt <= now \|\| key\.activationCount >= key\.maxActivations\)/);
});

test('privileged endpoints require a server-verified session and admin MFA', () => {
  assert.match(worker, /if \(!session\) return json\(\{ error: "Authentication required" \}, 401/);
  assert.match(worker, /account\.role !== "admin" \|\| !account\.twoFactorEnabled/);
  assert.match(worker, /user\.role !== "admin"/);
  assert.match(worker, /if \(!session \|\| !session\.user\.emailVerified\)/);
});

test('credential setup cannot overwrite an existing credential and never stores raw passwords in custom SQL', () => {
  assert.match(worker, /SELECT id FROM account WHERE userId=\? AND providerId='credential'/);
  assert.match(worker, /auth\.api\.setPassword\(\{ body: \{ newPassword: password \}, headers: request\.headers \}\)/);
  assert.doesNotMatch(worker, /INSERT INTO account\s*\([^)]*password[^)]*\)\s*VALUES\s*\([^)]*newPassword/i);
});
