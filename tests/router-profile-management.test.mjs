import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
const styles=await readFile(new URL('../src/styles.css',import.meta.url),'utf8');

test('router profile manager lists locally saved profiles and supports edit',()=>{
 assert.match(app,/Saved profiles/);
 assert.match(app,/Edit \\{profile\\.model/);
 assert.match(app,/setSelectedProfileId\\(profile\\.id\\)/);
});

test('router profile deletion asks for confirmation and removes only local profile data',()=>{
 assert.match(app,/window\\.confirm/);
 assert.match(app,/routerguard-router-profiles/);
 assert.match(app,/routerguard-router-vaults/);
 assert.match(app,/delete vaults\\[profile\\.id\\]/);
 assert.match(app,/This will not change the physical router/);
});

test('profile manager styles cover dark and light themes and narrow screens',()=>{
 assert.match(styles,/\\.saved-router-manager/);
 assert.match(styles,/\\.app\\.light \\.saved-router-manager/);
 assert.match(styles,/@media\\(max-width:560px\\)\\{\\.saved-router-item/);
});
