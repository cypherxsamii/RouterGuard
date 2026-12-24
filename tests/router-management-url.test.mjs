import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../src/routerManagementUrl.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const urls=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));

test('accepts blank or canonical TCP ports in range',()=>{
  for(const value of ['', '1', '80', '443', '65535']) assert.equal(urls.isValidRouterPort(value),true,value);
});
test('rejects zero, leading zero, out-of-range and malformed ports',()=>{
  for(const value of ['0','00','080','00080','65536','99999','-1','80.0',' 80','80 ','abc']) assert.equal(urls.isValidRouterPort(value),false,value);
});
test('builds a local HTTP or HTTPS management URL',()=>{
  assert.equal(urls.buildRouterManagementUrl('192.168.1.1','auto','',''), 'http://192.168.1.1/');
  assert.equal(urls.buildRouterManagementUrl('192.168.1.1','https','8443',''), 'https://192.168.1.1:8443/');
  assert.equal(urls.buildRouterManagementUrl('10.0.0.1','http','','/login'), 'http://10.0.0.1/login');
});
test('rejects external hosts, credentials, fragments and invalid ports',()=>{
  for(const value of [
    ['https://example.com/',''],
    ['http://user:pass@192.168.1.1/',''],
    ['/login#token',''],
    ['/login','65536'],
    ['http://192.168.1.1:8080/login','8443']
  ]) assert.equal(urls.buildRouterManagementUrl('192.168.1.1','https',value[1],value[0]),null, value[0]);
});
test('rejects non-private or malformed gateway addresses',()=>{
  for(const value of ['8.8.8.8','127.0.0.1','192.168.001.1','192.168.1.256','not-an-ip']) {
    assert.equal(urls.buildRouterManagementUrl(value,'http','',''),null,value);
  }
});

test('router login navigation uses the shared strict URL validator',async()=>{
  const assistant=await readFile(new URL('../src/RouterConnectionAssistant.tsx',import.meta.url),'utf8');
  assert.ok(assistant.includes("import {buildRouterManagementUrl,isValidRouterPort} from './routerManagementUrl';"));
  assert.ok(assistant.includes('const pageUrl=buildRouterManagementUrl(gateway,details.protocol,details.port,details.managementUrl);'));
  assert.ok(assistant.includes("if(pageUrl)window.open(pageUrl,'_blank','noopener,noreferrer')"));
  assert.ok(!assistant.includes('const defaultPageUrl='));
});

test('rejects unsupported protocols rather than silently downgrading to HTTP',()=>{
  for(const value of ['ftp','file','javascript:','snmp','api','AUTO','']) {
    if(value==='') continue;
    assert.equal(urls.buildRouterManagementUrl('192.168.1.1',value,'',''),null,value);
  }
});
test('rejects non-string runtime values for ports and management URLs',()=>{
  for(const value of [null,undefined,80,{},[]]) assert.equal(urls.isValidRouterPort(value),false);
  for(const value of [null,undefined,{},[],80]) assert.equal(urls.buildRouterManagementUrl('192.168.1.1','http','',value),null);
});

test('unimplemented API and SNMP selections fail closed without HTTP fallback', async () => {
  const assistant = await readFile(new URL('../src/RouterConnectionAssistant.tsx', import.meta.url), 'utf8');
  assert.ok(assistant.includes("if(protocolPreference==='api'||protocolPreference==='snmp')"));
  assert.ok(assistant.includes('No HTTP/HTTPS fallback or router request was made.'));
});

test('builds bracketed router management URLs for private IPv6 ULA gateways',()=>{
  assert.equal(urls.buildRouterManagementUrl('fd00::1','auto','',''),'http://[fd00::1]/');
  assert.equal(urls.buildRouterManagementUrl('fd12:3456:789a::1','https','8443','/login'),'https://[fd12:3456:789a::1]:8443/login');
});
test('rejects global, link-local, loopback and zone-scoped IPv6 gateways',()=>{
  for(const value of ['::1','fe80::1','2001:4860:4860::8888','fd00::1%eth0','::ffff:192.168.1.1']){
    assert.equal(urls.buildRouterManagementUrl(value,'http','',''),null,value);
  }
});
