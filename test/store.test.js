import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';

const tempFile = () => join(mkdtempSync(join(tmpdir(), 'tami4-store-')), 'sub', 'tami4.json');

test('a value written to the store survives a restart', () => {
  const file = tempFile();
  createStore(file).set('refreshToken', 'abc');
  assert.equal(createStore(file).get('refreshToken'), 'abc');
});

test('the store file is readable by its owner only', () => {
  const file = tempFile();
  createStore(file).set('refreshToken', 'abc');
  assert.equal(statSync(file).mode & 0o077, 0);
});

test('an unreadable file starts an empty store, and an unwritable path keeps the value in memory', () => {
  const file = tempFile();
  // A regular file as the parent directory makes every write fail (ENOTDIR).
  // Never use a /proc path: mkdirSync({ recursive: true }) there never returns.
  const blocker = join(mkdtempSync(join(tmpdir(), 'tami4-store-')), 'not-a-dir');
  writeFileSync(blocker, '');
  const store = createStore(join(blocker, 'tami4.json'));
  store.set('k', 'v');
  assert.equal(store.get('k'), 'v');
  const dir = mkdtempSync(join(tmpdir(), 'tami4-store-'));
  writeFileSync(join(dir, 'bad.json'), '{not json');
  assert.equal(createStore(join(dir, 'bad.json')).get('k'), undefined);
  assert.equal(createStore(file).get('k'), undefined);
});
