import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, createPoller } from '../src/devices/index.js';
import { dispenser, FEATURE } from '../src/devices/dispenser.js';
import { normalizeConfig } from '../src/config.js';
import { createFakeCloud, createRuntime } from './helpers.js';

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does (prefix, known
  // category/type/unit, poll_frequency, columns Gladys stores NOT NULL).
  const { client } = createRuntime();
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, await client.getStatus()));
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the external id comes from the serial number, never from the name', async () => {
  const { client, cloud } = createRuntime();
  const gladys = createFakeGladys();
  const before = buildDiscoveredDevices(gladys, await client.getStatus())[0];
  assert.equal(before.external_id, gladys.externalIds('dispenser', 'PSN123').device);
  // Renaming the dispenser in the Tami4 app keeps the same device.
  const renamed = { ...(await client.getStatus()), name: 'Office' };
  assert.equal(buildDiscoveredDevices(gladys, renamed)[0].external_id, before.external_id);
  assert.ok(cloud);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const { client } = createRuntime();
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, await client.getStatus());
  assert.equal(device.features.length, 4);
  for (const feature of device.features) {
    const where = `${device.name} / ${feature.name}`;
    assert.ok(feature.name, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min`);
    assert.ok(Number.isFinite(feature.max), `${where}: max`);
    assert.ok(feature.min <= feature.max, `${where}: min <= max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
  }
});

test('the device is polled every minute and the poll is throttled by the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { client } = createRuntime();
  const [device] = buildDiscoveredDevices(createFakeGladys(), await client.getStatus());
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(device.should_poll, true);

  const poll = createPoller();
  const config = normalizeConfig({ poll_frequency: 300 });
  let reads = 0;
  const read = async () => {
    reads += 1;
  };
  assert.equal(await poll(config, read), true, 'the first poll reads');
  for (let minute = 1; minute < 5; minute += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await poll(config, read), false, `skipped at ${minute} min`);
  }
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await poll(config, read), true, 'read again at 5 min');
  assert.equal(reads, 2);
});

test('a failed read is retried at the next poll', async () => {
  const poll = createPoller();
  const config = normalizeConfig();
  await assert.rejects(
    poll(config, async () => {
      throw new Error('cloud down');
    }),
    /cloud down/,
  );
  assert.equal(await poll(config, async () => {}), true);
});

test('refresh publishes the states and the cloud transport', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  await dispenser.refresh(gladys, runtime);
  const ids = gladys.externalIds('dispenser', 'PSN123');
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.FILTER_DAYS)), 100);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.UV_DAYS)), 200);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.FILTER_LITERS)), 123);
  assert.equal(dispenser.transport({ connected: true }).transport, DEVICE_TRANSPORTS.CLOUD);
  assert.equal(dispenser.transport({ connected: false }).transport, DEVICE_TRANSPORTS.UNREACHABLE);
});

test('the boil switch asks the cloud to heat, and ignores "off"', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  const feature = { external_id: gladys.externalIds('dispenser', 'PSN123').feature(FEATURE.BOIL) };
  await dispenser.onSetValue(gladys, runtime, { feature, value: 0 });
  assert.equal(runtime.cloud.calls.filter((c) => c.pathname.endsWith('startBoiling')).length, 0);
  await dispenser.onSetValue(gladys, runtime, { feature, value: 1 });
  assert.equal(runtime.cloud.calls.filter((c) => c.pathname.endsWith('startBoiling')).length, 1);
  await assert.rejects(
    dispenser.onSetValue(gladys, runtime, {
      feature: { external_id: 'x:filter-days' },
      value: 1,
    }),
    /cannot be controlled/,
  );
});

test('the test_connection action answers in four languages', async () => {
  const gladys = createFakeGladys();
  const ok = await dispenser.actions.test_connection(gladys, createRuntime());
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.match(ok[lang], /Kitchen/);
  }
  const noToken = await dispenser.actions.test_connection(gladys, createRuntime({ token: '' }));
  assert.ok(noToken.fr && noToken.de && noToken.es);
  const refused = await dispenser.actions.test_connection(
    gladys,
    createRuntime({ cloud: createFakeCloud({ refreshStatus: 400 }) }),
  );
  assert.match(refused.en, /refused/);
});
