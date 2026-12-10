// -----------------------------------------------------------------------------
// Device type: TAMI4 EDGE DISPENSER (cloud).
//
// One dispenser per account (like the official app and Home Assistant). Its
// external id is built from the serial number the cloud reports (`psn`), never
// from its name. Features:
//   - boil water      : a switch (the cloud does not report the heating state,
//                       so no feedback: it is a command, like a button);
//   - filter days     : days before the filter replacement;
//   - UV lamp days    : days before the UV lamp replacement;
//   - filtered liters : water that went through the current filter.
//
// It also fires two scene triggers: `replacement_due` and `connection_changed`.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
  DEVICE_TRANSPORTS,
} from '@gladysassistant/integration-sdk';
import { connectionOk, describeError } from '../messages.js';

const DEVICE_TYPE = 'dispenser';

const logger = createLogger({ name: DEVICE_TYPE });

export const FEATURE = {
  BOIL: 'boil',
  FILTER_DAYS: 'filter-days',
  UV_DAYS: 'uv-days',
  FILTER_LITERS: 'filter-liters',
};

// Scene trigger keys, as declared in the manifest. Keys are forever.
export const REPLACEMENT_DUE_TRIGGER = 'replacement_due';
export const CONNECTION_CHANGED_TRIGGER = 'connection_changed';

// The parts that wear out: the `part` values of the replacement trigger.
export const PARTS = ['filter', 'uv'];

const MAX_DAYS = 3650;
const HEARTBEAT_MS = 6 * 60 * 60 * 1000;

const durationFeature = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.DURATION,
  type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
  unit: DEVICE_FEATURE_UNITS.DAYS,
  min: 0,
  max: MAX_DAYS,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

export const dispenser = {
  key: DEVICE_TYPE,

  // Scene triggers this device fires (checked against the manifest by the tests).
  sceneTriggers: [REPLACEMENT_DUE_TRIGGER, CONNECTION_CHANGED_TRIGGER],

  deviceExternalId(gladys, status) {
    return gladys.externalIds(DEVICE_TYPE, status.psn).device;
  },

  buildDevice(gladys, status) {
    const ids = gladys.externalIds(DEVICE_TYPE, status.psn);
    return {
      name: status.name,
      external_id: ids.device,
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        {
          name: 'Boil water',
          external_id: ids.feature(FEATURE.BOIL),
          category: DEVICE_FEATURE_CATEGORIES.SWITCH,
          type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
          min: 0,
          max: 1,
          read_only: false,
          // The cloud never says whether the water is heating.
          has_feedback: false,
          keep_history: false,
        },
        durationFeature(ids, FEATURE.FILTER_DAYS, 'Days before filter replacement'),
        durationFeature(ids, FEATURE.UV_DAYS, 'Days before UV lamp replacement'),
        {
          name: 'Filtered water',
          external_id: ids.feature(FEATURE.FILTER_LITERS),
          category: DEVICE_FEATURE_CATEGORIES.VOLUME_SENSOR,
          type: DEVICE_FEATURE_TYPES.VOLUME_SENSOR.INTEGER,
          unit: DEVICE_FEATURE_UNITS.LITER,
          min: 0,
          max: 100000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  /** Transport badge: the cloud, or unreachable when the dispenser is offline. */
  transport(status) {
    return {
      transport: status.connected ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
    };
  },

  /**
   * Read the dispenser, publish its states and transport, and fire the
   * triggers. `store` remembers which parts were already alerted, `memory`
   * (in memory only) the last connection state seen by a refresh.
   */
  async refresh(gladys, { client, store, config, memory }) {
    const status = await client.getStatus({ force: true });
    const ids = gladys.externalIds(DEVICE_TYPE, status.psn);
    await gladys.publishChangedStates(
      [
        {
          device_feature_external_id: ids.feature(FEATURE.FILTER_DAYS),
          state: status.filter.daysLeft,
        },
        { device_feature_external_id: ids.feature(FEATURE.UV_DAYS), state: status.uv.daysLeft },
        {
          device_feature_external_id: ids.feature(FEATURE.FILTER_LITERS),
          state: status.filter.liters,
        },
      ],
      { heartbeat: HEARTBEAT_MS },
    );
    await gladys.publishTransports([{ external_id: ids.device, ...dispenser.transport(status) }]);
    const previousConnected = memory.connected;
    memory.connected = status.connected;
    await dispenser.fireTriggers(gladys, { status, store, config, previousConnected });
    return status;
  },

  async fireTriggers(gladys, { status, store, config, previousConnected }) {
    const device = gladys.externalIds(DEVICE_TYPE, status.psn).device;

    // One event per TRANSITION, never on the first read (nothing to compare).
    if (previousConnected !== undefined && previousConnected !== status.connected) {
      await gladys.publishSceneEvent(CONNECTION_CHANGED_TRIGGER, {
        device,
        state: status.connected ? 'online' : 'offline',
      });
    }

    // One event per part when the days left drop under the alert. The flag
    // survives restarts and re-arms once the part is replaced (days left rise
    // above the alert again).
    const alerted = { ...(store.get('alerted') ?? {}) };
    let changed = false;
    for (const part of PARTS) {
      const info = status[part];
      const due = info.installed && info.daysLeft <= config.alert_days;
      if (due && !alerted[part]) {
        await gladys.publishSceneEvent(REPLACEMENT_DUE_TRIGGER, {
          device,
          part,
          days_left: info.daysLeft,
        });
        alerted[part] = true;
        changed = true;
      } else if (!due && alerted[part]) {
        delete alerted[part];
        changed = true;
      }
    }
    if (changed) {
      store.set('alerted', alerted);
    }
  },

  async onSetValue(gladys, { client }, { feature, value }) {
    if (!feature.external_id.endsWith(FEATURE.BOIL)) {
      throw new Error(`Feature ${feature.external_id} cannot be controlled`);
    }
    if (value !== 1) {
      // Boiling cannot be cancelled from the cloud: only "on" does something.
      return;
    }
    logger.info('Boil water command');
    await client.boilWater();
  },

  // Manifest actions (Configuration screen).
  actions: {
    async test_connection(gladys, { client }) {
      try {
        return connectionOk(await client.getStatus({ force: true }));
      } catch (err) {
        logger.error(`Connection test failed: ${err.message}`);
        return describeError(err);
      }
    },
  },
};
