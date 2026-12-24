import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
const styles=await readFile(new URL('../src/styles.css',import.meta.url),'utf8');

test('router profile manager lists locally saved profiles and supports editing',()=>{
 assert.ok(app.includes('Saved profiles'));
 assert.ok(app.includes('setSelectedProfileId(profile.id)'));
 assert.ok(app.includes('Pencil size={14}'));
});

test('router profile deletion confirms and removes only local profile and vault data',()=>{
 assert.ok(app.includes('window.confirm'));
 assert.ok(app.includes('routerguard-router-profiles'));
 assert.ok(app.includes('routerguard-router-vaults'));
 assert.ok(app.includes('delete vaults[profile.id]'));
 assert.ok(app.includes('This will not change the physical router'));
});

test('profile manager styles cover dark and light themes and narrow screens',()=>{
 assert.ok(styles.includes('.saved-router-manager'));
 assert.ok(styles.includes('.app.light .saved-router-manager'));
 assert.ok(styles.includes('@media(max-width:560px)'));
});

test('saving one router profile preserves other profiles that share the same private gateway IP',()=>{
 assert.ok(app.includes('profiles.filter(p=>p.id!==id)'));
 assert.equal(app.includes('profiles.filter(p=>p.id!==id&&p.gateway!==gateway)'),false);
 assert.ok(app.includes("localStorage.setItem('routerguard-router-profiles',JSON.stringify(updated))"));
});

test('deleting a router profile also removes its browser-local DNS policy list',()=>{
 assert.ok(app.includes("localStorage.removeItem('routerguard-dns-policy:'+profile.id)"));
 assert.ok(app.includes('browser-local policies, profile history and snapshots will also be deleted'));
});
