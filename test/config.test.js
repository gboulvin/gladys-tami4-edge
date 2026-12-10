import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults, with an empty token, when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, refresh_token: '' });
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ alert_days: '30', poll_frequency: '600' });
  assert.equal(config.alert_days, 30);
  assert.equal(config.poll_frequency, 600);
});

test('normalizeConfig keeps numbers inside the manifest range and falls back on garbage', () => {
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ alert_days: 9999 }).alert_days, 365);
  assert.equal(normalizeConfig({ alert_days: 'abc' }).alert_days, DEFAULT_CONFIG.alert_days);
});

test('normalizeConfig trims the refresh token', () => {
  assert.equal(normalizeConfig({ refresh_token: '  abc \n' }).refresh_token, 'abc');
});
