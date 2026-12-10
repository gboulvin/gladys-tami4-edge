import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  CONNECTION_CHANGED_TRIGGER,
  REPLACEMENT_DUE_TRIGGER,
  dispenser,
} from '../src/devices/dispenser.js';
import { createFakeCloud, createRuntime } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((e) => e.key === key);

test('replacement_due fires once per part under the alert, with the days left', async () => {
  const cloud = createFakeCloud({ filterDays: 10, uvDays: 200 });
  const runtime = createRuntime({ cloud, config: { alert_days: 14 } });
  const gladys = createFakeGladys();
  await dispenser.refresh(gladys, runtime);
  await dispenser.refresh(gladys, runtime);
  const events = eventsOf(gladys, REPLACEMENT_DUE_TRIGGER);
  assert.equal(events.length, 1, 'one event, not one per poll');
  assert.deepEqual(events[0].data, {
    device: gladys.externalIds('dispenser', 'PSN123').device,
    part: 'filter',
    days_left: 10,
  });
});

test('replacement_due re-arms after the part is replaced, and survives a restart', async () => {
  const cloud = createFakeCloud({ uvDays: 3 });
  const runtime = createRuntime({ cloud });
  const gladys = createFakeGladys();
  await dispenser.refresh(gladys, runtime);
  // A restart: same store, fresh memory. No second alert.
  await dispenser.refresh(gladys, { ...runtime, memory: {} });
  assert.equal(eventsOf(gladys, REPLACEMENT_DUE_TRIGGER).length, 1);
  // The lamp is replaced, then wears out again.
  cloud.uvDays = 365;
  await dispenser.refresh(gladys, runtime);
  cloud.uvDays = 5;
  await dispenser.refresh(gladys, runtime);
  assert.equal(eventsOf(gladys, REPLACEMENT_DUE_TRIGGER).length, 2);
});

test('connection_changed fires on a transition only, never on the first read', async () => {
  const cloud = createFakeCloud();
  const runtime = createRuntime({ cloud });
  const gladys = createFakeGladys();
  await dispenser.refresh(gladys, runtime);
  assert.equal(eventsOf(gladys, CONNECTION_CHANGED_TRIGGER).length, 0);
  cloud.connected = false;
  await dispenser.refresh(gladys, runtime);
  await dispenser.refresh(gladys, runtime);
  cloud.connected = true;
  await dispenser.refresh(gladys, runtime);
  const states = eventsOf(gladys, CONNECTION_CHANGED_TRIGGER).map((e) => e.data.state);
  assert.deepEqual(states, ['offline', 'online']);
});

test('the event data only carries keys the triggers declare, as primitives', async () => {
  const cloud = createFakeCloud({ filterDays: 1 });
  const runtime = createRuntime({ cloud });
  const gladys = createFakeGladys();
  await dispenser.refresh(gladys, runtime);
  cloud.connected = false;
  await dispenser.refresh(gladys, runtime);
  assert.ok(gladys.fake.sceneEvents.length >= 2);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((t) => t.key === key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.notEqual(typeof value, 'object');
    }
    // Filter options must contain the value actually sent.
    for (const field of trigger.fields.filter((f) => f.options)) {
      const sent = data[field.key];
      assert.ok(
        field.options.some((o) => o.value === sent),
        `${key}.${field.key}: ${sent}`,
      );
    }
  }
});

test('a part that is not installed never raises an alert', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  const status = { ...(await runtime.client.getStatus()), uv: { installed: false, daysLeft: 0 } };
  await dispenser.fireTriggers(gladys, { status, store: runtime.store, config: runtime.config });
  assert.equal(eventsOf(gladys, REPLACEMENT_DUE_TRIGGER).length, 0);
});
