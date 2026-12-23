import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/routerIdentityEvidence.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}
}).outputText;
const evidenceModule = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const now = Date.parse('2026-12-22T12:00:00.000Z');
const validEvidence = () => ({
  identity: {manufacturer:'Huawei',model:'HG8546M',firmware:'V5R020C00S255',confidence:'verified'},
  hardwareRevision:'180F.A',
  source:'authenticated_router_api',
  authenticated:true,
  challengeVerified:true,
  observedAt:'2026-12-22T11:59:00.000Z',
  expiresAt:'2026-12-22T12:04:00.000Z'
});

test('only fresh authenticated router-side evidence with complete identity can verify', () => {
  const result = evidenceModule.assessRouterIdentityEvidence(validEvidence(), now);
  assert.equal(result.status, 'verified');
  assert.equal(result.verifiedAt, '2026-12-22T11:59:00.000Z');
  assert.deepEqual(result.reasons, []);
});

test('manual profile, registry match and readable gateway page can never verify identity', () => {
  for (const source of ['manual_profile','registry_match','gateway_http']) {
    const result = evidenceModule.assessRouterIdentityEvidence({...validEvidence(),source}, now);
    assert.equal(result.status, 'unverified');
    assert.ok(result.reasons.some(reason => reason.includes('not an authenticated router management channel')));
  }
});

test('account authentication without router-side challenge remains unverified', () => {
  const result = evidenceModule.assessRouterIdentityEvidence({...validEvidence(),challengeVerified:false}, now);
  assert.equal(result.status, 'unverified');
  assert.ok(result.reasons.some(reason => reason.includes('router-side identity challenge')));
});

test('missing hardware, firmware or exact model cannot verify identity', () => {
  for (const identity of [
    {...validEvidence(),hardwareRevision:''},
    {...validEvidence(),identity:{...validEvidence().identity,firmware:''}},
    {...validEvidence(),identity:{...validEvidence().identity,model:''}}
  ]) {
    assert.equal(evidenceModule.assessRouterIdentityEvidence(identity, now).status, 'unverified');
  }
});

test('stale, future-dated and expired evidence is rejected', () => {
  const stale = {...validEvidence(),observedAt:'2026-12-22T11:50:00.000Z'};
  const future = {...validEvidence(),observedAt:'2026-12-22T12:01:00.000Z'};
  const expired = {...validEvidence(),expiresAt:'2026-12-22T11:59:30.000Z'};
  for (const evidence of [stale,future,expired]) {
    assert.equal(evidenceModule.assessRouterIdentityEvidence(evidence, now).status, 'unverified');
  }
});

test('untrusted identity confidence and missing authentication fail closed', () => {
  const lowConfidence = {...validEvidence(),identity:{...validEvidence().identity,confidence:'probable'}};
  const unauthenticated = {...validEvidence(),authenticated:false};
  assert.equal(evidenceModule.assessRouterIdentityEvidence(lowConfidence, now).status, 'unverified');
  assert.equal(evidenceModule.assessRouterIdentityEvidence(unauthenticated, now).status, 'unverified');
});

test('malformed runtime evidence fails closed without throwing', () => {
  const malformed = [null, undefined, [], 'evidence', 42, {}, {...validEvidence(), identity:null}, {...validEvidence(), identity:[]}];
  for (const evidence of malformed) {
    assert.doesNotThrow(() => evidenceModule.assessRouterIdentityEvidence(evidence, now));
    assert.equal(evidenceModule.assessRouterIdentityEvidence(evidence, now).status, 'unverified');
  }
});

test('inherited evidence and identity fields cannot authorize identity verification', () => {
  const inheritedEvidence = Object.assign(Object.create({source:'authenticated_router_api'}), validEvidence());
  delete inheritedEvidence.source;
  const inheritedIdentity = Object.assign(Object.create({manufacturer:'Huawei'}), validEvidence().identity);
  delete inheritedIdentity.manufacturer;
  const cases = [inheritedEvidence, {...validEvidence(), identity:inheritedIdentity}];
  for (const evidence of cases) {
    assert.doesNotThrow(() => evidenceModule.assessRouterIdentityEvidence(evidence, now));
    assert.equal(evidenceModule.assessRouterIdentityEvidence(evidence, now).status, 'unverified');
  }
});

test('throwing proxy evidence and invalid clocks fail closed', () => {
  const hostile = new Proxy(validEvidence(), {getPrototypeOf(){throw new Error('blocked');}});
  assert.doesNotThrow(() => evidenceModule.assessRouterIdentityEvidence(hostile, now));
  assert.equal(evidenceModule.assessRouterIdentityEvidence(hostile, now).status, 'unverified');
  assert.equal(evidenceModule.assessRouterIdentityEvidence(validEvidence(), Number.NaN).status, 'unverified');
});

test('identity evidence timestamps require strict timezone-qualified RFC3339 values', () => {
  const invalid = [
    '2026-12-22',
    '2026-12-22T11:59:00',
    '2026-12-22T11:59:00.000',
    '2026-02-30T11:59:00Z',
    '2026-13-01T11:59:00Z',
    '2026-12-22T24:00:00Z',
    '2026-12-22T11:60:00Z',
    'not-a-date'
  ];
  for (const timestamp of invalid) {
    assert.equal(
      evidenceModule.assessRouterIdentityEvidence({...validEvidence(), observedAt:timestamp}, now).status,
      'unverified',
      timestamp
    );
    assert.equal(
      evidenceModule.assessRouterIdentityEvidence({...validEvidence(), expiresAt:timestamp}, now).status,
      'unverified',
      timestamp
    );
  }
  for (const timestamp of ['2026-12-22T11:59:00Z','2026-12-22T16:59:00+05:00','2026-12-22T06:59:00-05:00']) {
    assert.equal(
      evidenceModule.assessRouterIdentityEvidence({...validEvidence(), observedAt:timestamp}, now).status,
      'verified',
      timestamp
    );
  }
});


test('router identity evidence rejects extra, symbol and non-enumerable fields', () => {
  const extraField = {...validEvidence(), credential: 'must-not-be-accepted'};
  const symbolField = validEvidence();
  symbolField[Symbol('hidden')] = true;
  const nonEnumerable = validEvidence();
  Object.defineProperty(nonEnumerable, 'hidden', {value: true});
  const identityExtra = {...validEvidence(), identity:{...validEvidence().identity, serialNumber:'unexpected'}};
  for (const evidence of [extraField, symbolField, nonEnumerable, identityExtra]) {
    assert.equal(evidenceModule.assessRouterIdentityEvidence(evidence, now).status, 'unverified');
  }
});

test('router identity evidence never invokes accessor properties', () => {
  let evidenceGetterCalled = false;
  const accessorEvidence = validEvidence();
  Object.defineProperty(accessorEvidence, 'source', {
    enumerable: true,
    get() { evidenceGetterCalled = true; return 'authenticated_router_api'; }
  });
  let identityGetterCalled = false;
  const accessorIdentity = validEvidence();
  Object.defineProperty(accessorIdentity.identity, 'manufacturer', {
    enumerable: true,
    get() { identityGetterCalled = true; return 'Huawei'; }
  });
  assert.equal(evidenceModule.assessRouterIdentityEvidence(accessorEvidence, now).status, 'unverified');
  assert.equal(evidenceModule.assessRouterIdentityEvidence(accessorIdentity, now).status, 'unverified');
  assert.equal(evidenceGetterCalled, false);
  assert.equal(identityGetterCalled, false);
});
