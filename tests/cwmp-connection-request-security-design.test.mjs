import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const design = readFileSync(resolve(root, 'docs/CWMP_CONNECTION_REQUEST_SECURITY_DESIGN.md'), 'utf8');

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
