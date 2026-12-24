import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('production operations dispatcher is restricted to the owner and control issue', async () => {
  const workflow = await readFile(new URL('../.github/workflows/production-ops-dispatch.yml', import.meta.url), 'utf8');
  assert.match(workflow, /github\.event\.issue\.number == 391/);
  assert.match(workflow, /github\.event\.issue\.pull_request == null/);
  assert.match(workflow, /github\.event\.comment\.user\.login == 'cypherxsamii'/);
});

test('production operations dispatcher exposes only fixed migration, status and deploy commands', async () => {
  const workflow = await readFile(new URL('../.github/workflows/production-ops-dispatch.yml', import.meta.url), 'utf8');
  assert.match(workflow, /github\.event\.comment\.body == '\/migrate-production'/);
  assert.match(workflow, /github\.event\.comment\.body == '\/migration-status'/);
  assert.match(workflow, /github\.event\.comment\.body == '\/deploy-production'/);
  assert.match(workflow, /\/migration-status\)\s+workflow="d1-migration-status\.yml"\s+input=""/);
  assert.match(workflow, /\/migrate-production\)\s+workflow="d1-migrations\.yml"\s+input="confirm_database=routerguard-auth"/);
  assert.match(workflow, /\/deploy-production\)\s+workflow="deploy-worker\.yml"\s+input="confirm_deploy=deploy-routerguard"/);
  assert.match(workflow, /echo "Command not allowlisted\."/);
  assert.doesNotMatch(workflow, /workflow run "\$\{?[^"]*\}?"|workflow_dispatch.*inputs/i);
});
