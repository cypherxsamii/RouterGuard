import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const design = readFileSync(resolve(root, 'docs/CWMP_CONNECTION_REQUEST_SECURITY_DESIGN.md'), 'utf8');
const worker = readFileSync(resolve(root, 'worker/src/index.ts'), 'utf8');
const cwmp = readFileSync(resolve(root, 'worker/src/router-cwmp.mjs'), 'utf8');

test('CWMP Connection Request remains design-only until SSRF and reachability gates pass', () => {
  assert.match(design, /Design only — not implemented/);
  assert.match(design, /DNS rebinding/);
  assert.match(design, /redirect: manual/);
  assert.match(design, /private, loopback, link-local, multicast, reserved, and metadata-service destinations/);
  assert.match(design, /Connection Request credentials distinct from ACS Inform credentials/);
  assert.match(design, /Do not send outbound requests to any router-supplied URL/);
  assert.match(design, /without a PC relay/);
  assert.match(design, /exact-device protocol behavior is verified/);
});

test('CWMP ACS never fetches a router-supplied Connection Request URL', () => {
  const acsRoute = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(acsRoute.length > 0, 'the authenticated CWMP ACS route must exist');
  assert.equal(/\\bfetch\\s*\\(/.test(acsRoute), false, 'ACS must not make outbound network requests');
  assert.equal(/ConnectionRequestURL|connectionRequestUrl|connection_request_url/i.test(worker), false,
    'router-supplied callback URLs must not enter the Worker request path');
  assert.equal(worker.includes('/api/router/cwmp/connection-request'), false,
    'no ACS-to-CPE callback endpoint may be exposed before the security design is implemented');
  assert.equal(/\\bfetch\\s*\\(/.test(cwmp), false,
    'CWMP parsing and credential helpers must remain free of network access');
});
