// -----------------------------------------------------------------------------
// Entry point of the Tami4 Edge integration.
//
// SDK wiring only: the Tami4 cloud client lives in src/tami4.js, the device in
// src/devices/. The handlers are registered BEFORE connect().
//
// The Gladys supervisor provides GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR: `new GladysIntegration()` reads them.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { dispenser } from './src/devices/dispenser.js';
import { buildDiscoveredDevices, createPoller } from './src/devices/index.js';
import { MESSAGES, describeError } from './src/messages.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { createStore } from './src/store.js';
import { createTami4Client } from './src/tami4.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// What every handler needs. `config` is hot-reloaded by onConfigUpdated.
const store = createStore();
const runtime = {
  client: createTami4Client({ store }),
  store,
  config: normalizeConfig(),
  // Last connection state seen by a refresh (for the connection trigger).
  memory: {},
};

function applyConfig(raw) {
  runtime.config = normalizeConfig(raw);
  // A token pasted by the user replaces the stored (rotated) one.
  runtime.client.useConfiguredToken(runtime.config.refresh_token);
}

// Read the dispenser and publish it: the one place a device is (re)published.
async function publishDispenser() {
  const status = await runtime.client.getStatus({ force: true });
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, status));
  try {
    // Not yet added by the user: Gladys may refuse the states until then.
    await dispenser.refresh(gladys, runtime);
  } catch (err) {
    logger.warn(`First refresh skipped: ${err.message}`);
  }
  refreshWidgets(gladys);
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the dispenser');
  const status = await runtime.client.getStatus({ force: true });
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, status));
});

// --- Command: the user acts on a controllable feature ------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await dispenser.onSetValue(gladys, runtime, { device, feature, value });
});

// --- Polling: Gladys asks to refresh a device --------------------------------
// Gladys polls at most once a minute, the poller reads at the interval the
// user chose in the config.
const poll = createPoller();
gladys.onPoll(async (device) => {
  const read = await poll(runtime.config, async () => {
    try {
      await dispenser.refresh(gladys, runtime);
      await gladys.setConnectionStatus(true);
    } catch (err) {
      await gladys.setConnectionStatus(false, describeError(err)).catch(() => {});
      throw err;
    }
    refreshWidgets(gladys);
  });
  if (!read) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(dispenser.actions)) {
  gladys.onAction(actionKey, () => handler(gladys, runtime));
}

// --- Scene actions -----------------------------------------------------------
// Scene TRIGGERS need no handler: the device fires them (see dispenser.js).
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, runtime }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, runtime }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, runtime }),
    );
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  applyConfig(newConfig);
  await initialize();
});

// --- Connection lifecycle ----------------------------------------------------
async function initialize() {
  if (!runtime.client.isConfigured()) {
    await gladys.setConnectionStatus(false, MESSAGES.notConfigured);
    return;
  }
  try {
    await publishDispenser();
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error(`Initialization failed: ${err.message}`);
    await gladys.setConnectionStatus(false, describeError(err)).catch(() => {});
  }
}

gladys.on('connected', async () => {
  try {
    applyConfig(await gladys.getConfig());
    await initialize();
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys.setConnectionStatus(false, MESSAGES.initFailed).catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Tami4 Edge integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
