import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS, findDrink } from '../src/scenes.js';
import { createFakeCloud, createRuntime } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const assertOutputsDeclared = (key, outputs) => {
  const declared = keysOf(manifest.scene_actions.find((a) => a.key === key).outputs);
  for (const name of Object.keys(outputs)) {
    assert.ok(declared.includes(name), `output "${name}" of ${key} is not declared`);
  }
};

test('prepare_drink finds the drink by name, whatever the case, and starts it', async () => {
  const runtime = createRuntime();
  const outputs = await SCENE_ACTIONS.prepare_drink(createFakeGladys(), {
    fields: { drink: ' sparkling ' },
    runtime,
  });
  assert.deepEqual(outputs, { prepared: true, drink: 'Sparkling' });
  assertOutputsDeclared('prepare_drink', outputs);
  assert.ok(runtime.cloud.calls.some((c) => c.pathname === '/api/v1/device/7/prepareDrink/d2'));
});

test('prepare_drink also accepts the Tami4 drink id', async () => {
  const runtime = createRuntime();
  const outputs = await SCENE_ACTIONS.prepare_drink(createFakeGladys(), {
    fields: { drink: 'D1' },
    runtime,
  });
  assert.equal(outputs.drink, 'Tea');
});

test('prepare_drink fails on an unknown drink and names the known ones', async () => {
  const runtime = createRuntime();
  await assert.rejects(
    SCENE_ACTIONS.prepare_drink(createFakeGladys(), { fields: { drink: 'Soup' }, runtime }),
    /Unknown drink "Soup".*Tea, Sparkling/,
  );
  assert.equal(findDrink({ drinks: [] }, undefined), undefined);
});

test('boil_water reports whether the heating started', async () => {
  const started = await SCENE_ACTIONS.boil_water(createFakeGladys(), { runtime: createRuntime() });
  assert.deepEqual(started, { started: true });
  assertOutputsDeclared('boil_water', started);
  const busy = await SCENE_ACTIONS.boil_water(createFakeGladys(), {
    runtime: createRuntime({ cloud: createFakeCloud({ boilStatus: 502 }) }),
  });
  assert.deepEqual(busy, { started: false });
});

test('refresh_status reads the dispenser and returns the declared outputs', async () => {
  const gladys = createFakeGladys();
  const outputs = await SCENE_ACTIONS.refresh_status(gladys, { runtime: createRuntime() });
  assert.deepEqual(outputs, { connected: true, filter_days_left: 100, uv_days_left: 200 });
  assertOutputsDeclared('refresh_status', outputs);
  assert.ok(gladys.fake.states.length > 0, 'the states are published too');
});
