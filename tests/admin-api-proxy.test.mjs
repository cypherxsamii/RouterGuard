import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const proxy = readFileSync(new URL('../functions/api/[[path]].ts', import.meta.url), 'utf8');

test('Pages API proxy buffers campaign preview POST bodies and preserves auth context', () => {
  assert.ok(proxy.includes('await context.request.arrayBuffer()'), 'POST bodies must be buffered before creating the upstream Request');
  assert.ok(proxy.includes('body: requestBody'), 'the buffered body must be forwarded upstream');
  assert.ok(!proxy.includes('body: context.request.body'), 'the incoming ReadableStream must not be reused directly');
  assert.ok(proxy.includes('headers.delete("content-length")'), 'stale browser content length must not be forwarded');
  assert.ok(proxy.includes('headers.delete("host")'), 'the browser Host header must not be forwarded upstream');
  assert.ok(proxy.includes('headers.getSetCookie'), 'all session cookies must be preserved');
  assert.ok(proxy.includes('RouterGuard Pages API proxy failed.'), 'proxy failures must be logged for diagnosis');
});
