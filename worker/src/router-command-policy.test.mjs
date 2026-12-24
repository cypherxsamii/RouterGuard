import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizeRouterCommand,routerCommandActionNames} from './router-command-policy.mjs';

const base={routerProfileId:'profile_123',gateway:'192.168.100.1',integrationId:'huawei-hg8546m',action:'read_status',ownerConfirmed:false};
const trusted={plan:'basic',integrationId:'huawei-hg8546m',adapterVerified:true,capabilityVerified:true,routerIdentityVerified:true,routerSideAuthorizationVerified:true};

test('only explicitly allowlisted router actions are recognized',()=>{
  const names=routerCommandActionNames();
  assert.ok(names.includes('read_status'));
  assert.ok(names.includes('read_clients'));
  assert.ok(names.includes('block_device'));
  assert.equal(authorizeRouterCommand({...base,action:'shell_exec'},trusted).code,'unsupported_action');
  assert.equal(authorizeRouterCommand({...base,action:'factory_reset'},trusted).code,'unsupported_action');
  for (const action of ['constructor','toString','valueOf','hasOwnProperty','__proto__']) {
    assert.equal(authorizeRouterCommand({...base,action},trusted).code,'unsupported_action',action);
  }
});

test('rejects malformed profile IDs, public gateways and non-private addresses',()=>{
  assert.equal(authorizeRouterCommand({...base,routerProfileId:'short'},trusted).code,'invalid_profile');
  for(const gateway of [
    '8.8.8.8',
    '127.0.0.1',
    '169.254.1.1',
    '100.64.0.1',
    '172.15.255.1',
    '172.32.0.1',
    '192.0.2.1',
    '198.18.0.1',
    '224.0.0.1',
    '192.168.100.999',
    '192.168.100.01',
    '192.168.100.1.1',
    '192.168.100',
    'localhost',
    '::1',
    ''
  ]){
    assert.equal(authorizeRouterCommand({...base,gateway},trusted).code,'invalid_gateway',gateway);
  }
});

test('requires command identity and action fields to be own properties',()=>{
  const inherited = Object.create({ routerProfileId: base.routerProfileId });
  Object.assign(inherited, { gateway: base.gateway, integrationId: base.integrationId, action: base.action });
  assert.equal(authorizeRouterCommand(inherited, trusted).code, 'invalid_request');
  const missingAction = { routerProfileId: base.routerProfileId, gateway: base.gateway, integrationId: base.integrationId };
  assert.equal(authorizeRouterCommand(missingAction, trusted).code, 'invalid_request');
});

test('rejects unknown input fields so credentials cannot be smuggled into commands',()=>{
  assert.equal(authorizeRouterCommand({...base,password:'secret'},trusted).code,'unexpected_field');
  assert.equal(authorizeRouterCommand({...base,cookie:'session'},trusted).code,'unexpected_field');
  assert.equal(authorizeRouterCommand({...base,authorizationToken:'token'},trusted).code,'unexpected_field');
});

test('requires server-trusted plan, adapter and capability evidence',()=>{
  assert.equal(authorizeRouterCommand(base,{...trusted,plan:'basic',adapterVerified:false}).code,'capability_unverified');
  assert.equal(authorizeRouterCommand(base,{...trusted,capabilityVerified:false}).code,'capability_unverified');
  assert.equal(authorizeRouterCommand({...base,action:'read_counters'},{...trusted,plan:'basic'}).code,'plan_required');
  assert.equal(authorizeRouterCommand({...base,action:'read_counters'},{...trusted,plan:'advanced'}).allowed,true);
});

test('write actions require explicit owner confirmation and a recovery path',()=>{
  const write={...base,action:'block_device'};
  assert.equal(authorizeRouterCommand(write,{...trusted,plan:'advanced'}).code,'owner_confirmation_required');
  assert.equal(authorizeRouterCommand({...write,ownerConfirmed:true},{...trusted,plan:'advanced'}).code,'recovery_required');
  const inheritedRecovery = Object.create({ recoveryPrepared: true });
  Object.assign(inheritedRecovery, { ...trusted, plan: 'advanced' });
  assert.equal(authorizeRouterCommand({...write,ownerConfirmed:true}, inheritedRecovery).code, 'recovery_required');
  const allowed=authorizeRouterCommand({...write,ownerConfirmed:true},{...trusted,plan:'advanced',recoveryPrepared:true});
  assert.equal(allowed.allowed,true);
  assert.equal(allowed.write,true);
});

test('read-only operations do not require write confirmation or recovery evidence',()=>{
  const result=authorizeRouterCommand(base,trusted);
  assert.equal(result.allowed,true);
  assert.equal(result.write,false);
});

test('account-profile attestation alone cannot authorize a router command',()=>{
  const profileOnly={plan:'basic',integrationId:'huawei-hg8546m',adapterVerified:true,capabilityVerified:true,routerIdentityVerified:false,routerSideAuthorizationVerified:true,profileAttestationValid:true};
  assert.equal(authorizeRouterCommand(base,profileOnly).code,'router_identity_unverified');
});
test('verified router identity still requires router-side authorization',()=>{
  const noRouterConsent={...trusted,routerSideAuthorizationVerified:false};
  assert.equal(authorizeRouterCommand(base,noRouterConsent).code,'router_side_authorization_required');
});
test('invalid or missing trusted plan evidence fails closed',()=>{
  assert.equal(authorizeRouterCommand(base,{}).code,'plan_required');
  assert.equal(authorizeRouterCommand(base,{...trusted,plan:'enterprise'}).code,'plan_required');
});

test('malformed trusted policy evidence fails closed without throwing',()=>{
  for (const evidence of [null, [], 'trusted', 42]) {
    const result=authorizeRouterCommand(base,evidence);
    assert.equal(result.allowed,false);
    assert.equal(result.code,'plan_required');
  }
});


test('command requests reject inherited fields and custom prototypes', () => {
  const inherited = Object.create(base);
  assert.equal(authorizeRouterCommand(inherited, trusted).code, 'invalid_request');
  const custom = Object.assign(Object.create({ extra: true }), base);
  assert.equal(authorizeRouterCommand(custom, trusted).code, 'invalid_request');
});


test('trusted policy evidence cannot inherit required authorization flags', () => {
  const inherited = Object.create(trusted);
  inherited.plan = 'basic';
  assert.equal(authorizeRouterCommand(base, inherited).code, 'plan_required');
  const missing = { ...trusted };
  delete missing.routerSideAuthorizationVerified;
  assert.equal(authorizeRouterCommand(base, missing).code, 'plan_required');
});


test('write confirmation must be an own request property', () => {
  const write = { ...base, action: 'block_device' };
  delete write.ownerConfirmed;
  Object.prototype.ownerConfirmed = true;
  try {
    assert.equal(authorizeRouterCommand(write, { ...trusted, plan: 'advanced', recoveryPrepared: true }).code, 'owner_confirmation_required');
  } finally {
    delete Object.prototype.ownerConfirmed;
  }
  assert.equal(authorizeRouterCommand({ ...write, ownerConfirmed: true }, { ...trusted, plan: 'advanced', recoveryPrepared: true }).allowed, true);
});


test('verified adapter evidence must match the selected router integration', () => {
  assert.equal(authorizeRouterCommand(base, { ...trusted, integrationId: 'tp-link-archer' }).code, 'integration_mismatch');
  assert.equal(authorizeRouterCommand({ ...base, integrationId: 'tp-link-archer' }, trusted).code, 'integration_mismatch');
  assert.equal(authorizeRouterCommand(base, trusted).allowed, true);
});

test('accepts only private IPv6 ULA gateways for command policy evaluation',()=>{
  for(const gateway of ['fc00::1','fd00::1','fd12:3456:789a::1']){
    assert.equal(authorizeRouterCommand({...base,gateway},trusted).allowed,true,gateway);
  }
  for(const gateway of ['::1','fe80::1','2001:4860:4860::8888','fd00::1%eth0','::ffff:192.168.1.1']){
    assert.equal(authorizeRouterCommand({...base,gateway},trusted).code,'invalid_gateway',gateway);
  }
});
