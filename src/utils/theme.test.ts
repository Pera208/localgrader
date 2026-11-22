import test from 'node:test';
import assert from 'node:assert/strict';
import { getThemeOption, parseThemeId, THEME_OPTIONS } from './theme';

test('THEME_OPTIONS exposes Default Graphite, Catppuccin Mocha, and Rosé Pine', () => {
  const ids = THEME_OPTIONS.map((t) => t.id);
  assert.deepEqual(ids, ['default', 'catppuccin-mocha', 'rose-pine']);
  for (const option of THEME_OPTIONS) {
    assert.equal(option.swatches.length, 4);
    assert.ok(option.name.length > 0);
    assert.ok(option.metaThemeColor.startsWith('#'));
  }
});

test('parseThemeId validates known themes and falls back safely to default', () => {
  assert.equal(parseThemeId('default'), 'default');
  assert.equal(parseThemeId('catppuccin-mocha'), 'catppuccin-mocha');
  assert.equal(parseThemeId('rose-pine'), 'rose-pine');
  assert.equal(parseThemeId('unknown-theme'), 'default');
  assert.equal(parseThemeId(null), 'default');
  assert.equal(parseThemeId(undefined), 'default');
});

test('getThemeOption returns exact official palette swatches', () => {
  const mocha = getThemeOption('catppuccin-mocha');
  assert.equal(mocha.name, 'Catppuccin Mocha');
  assert.ok(mocha.swatches.includes('#1e1e2e'));
  assert.ok(mocha.swatches.includes('#cba6f7'));

  const rosePine = getThemeOption('rose-pine');
  assert.equal(rosePine.name, 'Rosé Pine');
  assert.ok(rosePine.swatches.includes('#191724'));
  assert.ok(rosePine.swatches.includes('#ebbcba'));
});
