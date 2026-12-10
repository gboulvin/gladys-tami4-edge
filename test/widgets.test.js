import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { DISPENSER_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { createFakeCloud, createRuntime } from './helpers.js';

const widget = WIDGETS[DISPENSER_STATUS_WIDGET];
const getContent = (gladys, runtime) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', runtime });

test('the content is rendered exactly as sent', async () => {
  // [] = nothing the core would drop, truncate or trim to the content budget.
  const content = await getContent(createFakeGladys(), createRuntime());
  assert.deepEqual(validateWidgetContent(content), []);
});

test('the live tiles reference features the integration publishes', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, await runtime.client.getStatus()).flatMap((d) =>
      d.features.map((f) => f.external_id),
    ),
  );
  const tiles = (await getContent(gladys, runtime)).components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 3);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('an offline dispenser shows in the connection row', async () => {
  const runtime = createRuntime({ cloud: createFakeCloud({ connected: false }) });
  const content = await getContent(createFakeGladys(), runtime);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'danger');
});

test('without a token, or when the cloud refuses it, the widget explains why', async () => {
  for (const runtime of [
    createRuntime({ token: '' }),
    createRuntime({ cloud: createFakeCloud({ refreshStatus: 400 }) }),
  ]) {
    const content = await getContent(createFakeGladys(), runtime);
    assert.deepEqual(validateWidgetContent(content), []);
    assert.equal(content.components[0].type, 'text');
    assert.ok(content.components[0].text.fr && content.components[0].text.de);
  }
});

test('long drink names fit the button label and at most 3 drinks get a button', async () => {
  const drinks = ['A very long drink name that does not fit', 'B', 'C', 'D'].map((name, i) => ({
    id: `x${i}`,
    name,
  }));
  const content = await getContent(
    createFakeGladys(),
    createRuntime({ cloud: createFakeCloud({ drinks }) }),
  );
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.filter((c) => c.type === 'button').length, 4);
});

test('every button action of the content is handled and answers a short toast', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  const buttons = (await getContent(gladys, runtime)).components.filter((c) => c.action);
  assert.equal(buttons.length, 3, 'boil + two drinks');
  for (const { action } of buttons) {
    const message = await widget.action(gladys, {
      actionKey: action.key,
      params: action.params ?? {},
      settings: {},
      runtime,
    });
    assert.ok(message.en && message.en.length <= 200);
    assert.ok(message.fr && message.de && message.es, 'four languages');
  }
  assert.ok(runtime.cloud.calls.some((c) => c.pathname.endsWith('startBoiling')));
  assert.ok(runtime.cloud.calls.some((c) => c.pathname.endsWith('prepareDrink/d1')));
});

test('unknown widget actions and drinks fail, so the user sees the error', async () => {
  const runtime = createRuntime();
  const gladys = createFakeGladys();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'nope', params: {}, settings: {}, runtime }),
    /Unknown widget action/,
  );
  await assert.rejects(
    widget.action(gladys, { actionKey: 'drink_1', params: { drink: 'zz' }, settings: {}, runtime }),
    /Unknown drink/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
