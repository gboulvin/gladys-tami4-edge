import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeCloud, createRuntime } from './helpers.js';
import { ERROR_CODES, Tami4Error } from '../src/tami4.js';

test('getStatus reads the dispenser, its drinks, filter and UV lamp', async () => {
  const { client } = createRuntime();
  const status = await client.getStatus();
  assert.equal(status.psn, 'PSN123');
  assert.equal(status.name, 'Kitchen');
  assert.equal(status.connected, true);
  assert.deepEqual(status.drinks, [
    { id: 'd1', name: 'Tea' },
    { id: 'd2', name: 'Sparkling' },
  ]);
  assert.equal(status.filter.daysLeft, 100);
  assert.equal(status.filter.liters, 123);
  assert.equal(status.uv.daysLeft, 200);
});

test('a status read is cached for a few seconds unless forced', async () => {
  const { client, cloud } = createRuntime();
  await client.getStatus();
  await client.getStatus();
  const pages = () => cloud.calls.filter((c) => c.pathname.includes('mainPage')).length;
  assert.equal(pages(), 1);
  await client.getStatus({ force: true });
  assert.equal(pages(), 2);
});

test('the access token is renewed once and sent as a bearer', async () => {
  const { client, cloud } = createRuntime();
  await client.getStatus();
  await client.prepareDrink('d1');
  assert.equal(cloud.calls.filter((c) => c.pathname.includes('token/refresh')).length, 1);
  const authed = cloud.calls.filter((c) => !c.pathname.includes('token/refresh'));
  assert.ok(authed.every((c) => c.headers.authorization.startsWith('Bearer h.')));
});

test('a rotated refresh token is stored, and a new configured token replaces it', async () => {
  const cloud = createFakeCloud({ rotateTo: 'refresh-2' });
  const { client, store } = createRuntime({ cloud });
  await client.getStatus();
  assert.equal(store.get('refreshToken'), 'refresh-2');
  // Same configured token: the rotated one is kept.
  client.useConfiguredToken('refresh-1');
  assert.equal(store.get('refreshToken'), 'refresh-2');
  // The user pastes another one: it wins.
  client.useConfiguredToken('refresh-9');
  assert.equal(store.get('refreshToken'), 'refresh-9');
});

test('without a token the client says so', async () => {
  const { client } = createRuntime({ token: '' });
  assert.equal(client.isConfigured(), false);
  await assert.rejects(client.getStatus(), { code: ERROR_CODES.NOT_CONFIGURED });
});

test('a refused refresh token is an auth error', async () => {
  const { client } = createRuntime({ cloud: createFakeCloud({ refreshStatus: 400 }) });
  await assert.rejects(
    client.getStatus(),
    (err) => err instanceof Tami4Error && err.code === 'auth',
  );
});

test('a network failure is reported as such, without the token', async () => {
  const { client } = createRuntime({
    cloud: {
      calls: [],
      fetch: async () => {
        throw new Error('boom');
      },
    },
  });
  await assert.rejects(client.getStatus(), (err) => {
    assert.equal(err.code, ERROR_CODES.NETWORK);
    assert.ok(!err.message.includes('refresh-1'));
    return true;
  });
});

test('boilWater resolves false while the water is already boiling (HTTP 502)', async () => {
  const { client } = createRuntime({ cloud: createFakeCloud({ boilStatus: 502 }) });
  assert.equal(await client.boilWater(), false);
  const ok = createRuntime();
  assert.equal(await ok.client.boilWater(), true);
});
