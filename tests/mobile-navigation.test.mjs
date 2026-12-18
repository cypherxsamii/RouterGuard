import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('workspace navigation exposes accessible labels and current-page state', () => {
  assert.ok(app.includes('aria-label="Workspace navigation"'));
  assert.ok(app.includes('aria-label={name}'));
  assert.ok(app.includes("aria-current={active===name?'page':undefined}"));
  assert.ok(app.includes('title={name}'));
});

test('mobile navigation toggle reports its state and controls the navigation', () => {
  assert.ok(app.includes('aria-controls="workspace-navigation"'));
  assert.ok(app.includes('aria-expanded={mobileNavOpen}'));
  assert.ok(app.includes('mobileNavOpen?\'Close navigation\':\'Open navigation\''));
});

test('mobile drawer closes after selection, backdrop click, and Escape', () => {
  assert.ok(app.includes('setActive(name);setMobileNavOpen(false)'));
  assert.ok(app.includes('className="mobile-nav-backdrop"'));
  assert.ok(app.includes("event.key==='Escape')setMobileNavOpen(false)"));
});

test('mobile drawer styling is restricted to narrow viewports', () => {
  assert.ok(styles.includes('.mobile-nav-toggle{display:none'));
  assert.ok(styles.includes('@media(max-width:700px)'));
  assert.ok(styles.includes('.side.mobile-open{position:absolute'));
  assert.ok(styles.includes('.side.mobile-open .nav{font-size:12px'));
});
