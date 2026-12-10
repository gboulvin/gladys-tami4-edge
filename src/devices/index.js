// -----------------------------------------------------------------------------
// Device registry: the Tami4 Edge dispenser, and the poll throttle.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { dispenser } from './dispenser.js';

export const DEVICE_BLUEPRINTS = [dispenser];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/**
 * Build the discovery payload for Gladys. The external id comes from the
 * serial number of the dispenser, known only once the cloud has answered.
 */
export function buildDiscoveredDevices(gladys, status) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys, status));
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the poll throttle: Gladys polls at most once a minute, the user picks
 * a slower refresh interval (`poll_frequency`, seconds) in the config.
 * Resolves `true` when `read` ran, `false` when the poll was skipped. A read
 * that throws is retried at the next poll.
 */
export function createPoller() {
  let lastRead;
  return async function poll(config, read) {
    const now = Date.now();
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await read();
    lastRead = now;
    return true;
  };
}
