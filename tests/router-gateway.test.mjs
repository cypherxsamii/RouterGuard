import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../src/routerGateway.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const gateway=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));

test('accepts canonical RFC1918 private IPv4 gateways',()=>{
  for(const value of ['10.0.0.1','10.255.255.254','172.16.0.1','172.31.255.254','192.168.0.1','192.168.1.254']) {
    assert.equal(gateway.isPrivateGateway(value),true,value);
  }
});

test('rejects public, loopback, link-local and non-RFC1918 gateways',()=>{
  for(const value of ['8.8.8.8','127.0.0.1','169.254.1.1','172.15.0.1','172.32.0.1','192.167.1.1','192.169.1.1','100.64.0.1']) {
    assert.equal(gateway.isPrivateGateway(value),false,value);
  }
});

test('rejects non-canonical and malformed IPv4 strings',()=>{
  for(const value of ['010.0.0.1','192.168.001.1','192.168.1.01','192.168.1.256','192.168.1.-1','192.168.1','192.168.1.1.2','192.168.1.1/24',' 192.168.1.1','192.168.1.1 ','']) {
    assert.equal(gateway.isPrivateGateway(value),false,value);
  }
});

test('rejects non-string gateway values without throwing',()=>{
  for(const value of [null,undefined,{},[],42]) {
    assert.equal(gateway.isPrivateGateway(value),false);
  }
});

test('accepts private IPv6 unique-local gateways only',()=>{
  for(const value of ['fc00::1','fd00::1','fd12:3456:789a::1','fdff:ffff:ffff:ffff::1']) {
    assert.equal(gateway.isPrivateGateway(value),true,value);
  }
  for(const value of ['::1','fe80::1','2001:4860:4860::8888','::ffff:192.168.1.1','fd00::1%eth0','fd00::zz','']) {
    assert.equal(gateway.isPrivateGateway(value),false,value);
  }
});
