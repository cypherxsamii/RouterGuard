import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const feasibility = readFileSync(new URL('../docs/CLOUDFLARE_WORKER_CWMP_CALLBACK_FEASIBILITY.md', import.meta.url), 'utf8');
const design = readFileSync(new URL('../docs/CWMP_CONNECTION_REQUEST_SECURITY_DESIGN.md', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

test('Cloudflare Worker callback feasibility remains explicitly unapproved without DNS destination pinning proof', () => {
  assert.match(feasibility, /Not approved for implementation/);
  assert.match(feasibility, /do not, by themselves, demonstrate.*pin the exact validated public address/i);
  assert.match(feasibility, /resolveOverride.*not a general DNS pinning mechanism/i);
  assert.match(feasibility, /Do not add an outbound fetch, URL input, callback endpoint, generic proxy/);
  assert.match(feasibility, /Do not use the browser, user's PC, localhost, or a local agent as a relay/);
  assert.match(design, /Prove the Cloudflare Worker runtime can safely enforce DNS\/IP destination policy at connection time/);
  const acsRoute = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(acsRoute.length > 0);
  assert.equal(/\bfetch\s*\(/.test(acsRoute), false);
  assert.equal(worker.includes('/api/router/cwmp/connection-request'), false);
});
