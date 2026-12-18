import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

function luminance(hex) {
  const value = hex.replace('#', '');
  const channels = value.length === 3
    ? value.split('').map((part) => parseInt(part + part, 16))
    : [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
  const linear = channels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function declarationFor(selector, property) {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  let value = null;
  for (const rule of rules) {
    const selectors = rule[1].trim().split(',').map((item) => item.trim());
    if (!selectors.includes(selector)) continue;
    const match = rule[2].match(new RegExp('(?:^|;)\\s*' + property + '\\s*:\\s*([^;]+)', 'i'));
    if (match) value = match[1].trim();
  }
  return value;
}

const palettes = [
  { name: 'app light primary heading text on canvas', selector: '.app.light .heading h1', backgroundSelector: '.app.light main', foreground: '#172334', background: '#f4f7fb', fgProperty: 'color', bgProperty: 'background' },
  { name: 'app light secondary text on white surface', selector: '.app.light .panel p', backgroundSelector: '.app.light .panel', foreground: '#52647a', background: '#fff', fgProperty: 'color', bgProperty: 'background' },
  { name: 'app light warning text on warning surface', selector: '.app.light .warning', foreground: '#754f10', background: '#fff8e8', fgProperty: 'color', bgProperty: 'background' },
  { name: 'app light safe text on safe surface', selector: '.app.light .safe', foreground: '#245b48', background: '#edf8f2', fgProperty: 'color', bgProperty: 'background' },
  { name: 'app light form input text on input surface', selector: '.app.light .field input', foreground: '#24364b', background: '#f8fafc', fgProperty: 'color', bgProperty: 'background' },
  { name: 'admin light primary text on canvas', selector: '.admin-portal-shell.light', foreground: '#172334', background: '#f4f7fb', fgProperty: 'color', bgProperty: 'background' },
  { name: 'admin light secondary text on white surface', selector: '.admin-portal-shell.light .admin-console p', backgroundSelector: '.admin-portal-shell.light .admin-console .defaults-group', foreground: '#52647a', background: '#ffffff', fgProperty: 'color', bgProperty: 'background' },
  { name: 'admin login light body text on card', selector: '.admin-login-screen.admin-light .portal-card>p', backgroundSelector: '.admin-login-screen.admin-light .portal-card', foreground: '#52647a', background: '#ffffff', fgProperty: 'color', bgProperty: 'background' },
  { name: 'dark app primary text on canvas', selector: ':root', foreground: '#e7edf7', background: '#080e19', fgProperty: 'color', bgProperty: 'background' },
  { name: 'dark app secondary text on panel', selector: '.capability>p', backgroundSelector: '.panel', foreground: '#899bb1', background: '#0d1726', fgProperty: 'color', bgProperty: 'background' },
];

test('core dark and light theme text pairs meet WCAG AA normal-text contrast', () => {
  for (const palette of palettes) {
    const ratio = contrastRatio(palette.foreground, palette.background);
    assert.ok(ratio >= 4.5, palette.name + ' contrast was ' + ratio.toFixed(2) + ':1');
  }
});

test('light theme selectors retain their audited foreground and surface colors', () => {
  for (const palette of palettes.filter((item) => item.selector.includes('.light'))) {
    const foreground = declarationFor(palette.selector, palette.fgProperty);
    const background = declarationFor(palette.backgroundSelector || palette.selector, palette.bgProperty);
    assert.ok(foreground, 'Missing foreground declaration for ' + palette.name);
    assert.ok(background, 'Missing surface declaration for ' + palette.name);
    assert.equal(foreground.toLowerCase(), palette.foreground);
    assert.ok(background.toLowerCase().includes(palette.background), 'Unexpected surface color for ' + palette.name);
  }
});
