import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workerSource = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const registrySource = await readFile(new URL('../worker/src/router-integrations.ts', import.meta.url), 'utf8');

test('router command preflight is session-authenticated and checks account access', () => {
  const route = workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0] ?? '';
  assert.match(route, /auth\.api\.getSession/);
  assert.match(route, /emailVerified/);
  assert.match(route, /account_access_controls/);
  assert.match(route, /authorizeRouterCommand/);
});

test('router command plan comes from active server-side entitlement, not request input', () => {
  const route = workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0] ?? '';
  assert.match(route, /FROM activation_key_activations a JOIN activation_keys k/);
  assert.match(route, /entitlement\?\.plan/);
  assert.doesNotMatch(route, /body\.plan/);
});

test('router preflight never proxies a router request and reports unverified adapters', () => {
  const route = workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0] ?? '';
  assert.match(route, /assessRouterCapability\(integration, reportedModel, featureId, reportedFirmware, reportedHardwareRevision\)/);
  assert.match(route, /router_cwmp_enrollments WHERE account_id=\? AND router_profile_id=\?/);
  assert.match(route, /freshAuthenticatedInform/);
  assert.match(route, /freshDeviceInfo/);
  assert.match(route, /expected_serial_number AS expectedSerialNumber/);
  assert.match(route, /expectedSerialNumber\.trim\(\)\.toLowerCase\(\) === routerEvidence\.observedSerialNumber\.trim\(\)\.toLowerCase\(\)/);
  assert.match(route, /deviceInfoManufacturerMatches/);
  assert.match(route, /routerManufacturerMatches\(integration\.manufacturer, routerEvidence\?\.observedManufacturer\)/);
  assert.match(route, /deviceInfoManufacturerMatches\(routerEvidence\?\.observedManufacturer, deviceInfo\?\.manufacturer\)/);
  assert.match(route, /routerSideAuthorizationVerified: false/);
  assert.match(route, /capabilityAssessment\.adapterVerified/);
  assert.match(route, /capabilityAssessment,/);
  assert.match(route, /featureStatus/);
  assert.match(route, /No router request was made/);
  assert.doesNotMatch(route, /fetch\s*\(/);
});

test('Huawei HG8546M remains explicitly unverified until tested', () => {
  assert.match(registrySource, /id: "huawei-hg8546m"[\s\S]*?verificationStatus: "not_verified"/);
  assert.match(registrySource, /testedVersions: \[\]/);
});

test('router command policy receives the server-resolved integration identity', () => {
  const route = workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0] ?? '';
  assert.match(route, /integrationId: integration\.id/);
  assert.match(route, /item\.id === body\.integrationId/);
  assert.doesNotMatch(route, /integrationId:\s*body\.integrationId\s*,\s*adapterVerified/);
});


test('router command preflight uses the same five-minute DeviceInfo freshness window as CWMP evidence', () => {
  const route = workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0] ?? '';
  assert.match(route, /Date\.now\(\) - deviceInfoTime <= 5 \* 60 \* 1000/);
  assert.doesNotMatch(route, /Date\.now\(\) - deviceInfoTime <= 10 \* 60 \* 1000/);
});
