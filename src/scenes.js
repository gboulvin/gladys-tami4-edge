// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+): what a scene can ask the dispenser.
//
// Each one is declared in the manifest `scene_actions` and handled here by the
// same `key`. Fields arrive resolved; the resolved object holds the declared
// `outputs` (scalars). Throwing fails this action only. The triggers are the
// other direction, see src/devices/dispenser.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { dispenser } from './devices/dispenser.js';

const logger = createLogger({ name: 'scenes' });

/**
 * Find a drink by its name (case-insensitive) or by its Tami4 id.
 * @returns {{ id: string, name: string } | undefined}
 */
export function findDrink(status, wanted) {
  const text = String(wanted ?? '')
    .trim()
    .toLowerCase();
  return status.drinks.find(
    (drink) => drink.id.toLowerCase() === text || drink.name.toLowerCase() === text,
  );
}

export const SCENE_ACTIONS = {
  async prepare_drink(gladys, { fields, runtime }) {
    const status = await runtime.client.getStatus();
    const drink = findDrink(status, fields.drink);
    if (!drink) {
      const known = status.drinks.map((d) => d.name).join(', ') || 'none';
      throw new Error(`Unknown drink "${fields.drink}". Known drinks: ${known}`);
    }
    logger.info(`Scene action prepare_drink <- ${drink.name}`);
    await runtime.client.prepareDrink(drink.id);
    return { prepared: true, drink: drink.name };
  },

  async boil_water(gladys, { runtime }) {
    logger.info('Scene action boil_water');
    const started = await runtime.client.boilWater();
    return { started };
  },

  async refresh_status(gladys, { runtime }) {
    const status = await dispenser.refresh(gladys, runtime);
    return {
      connected: status.connected,
      filter_days_left: status.filter.daysLeft,
      uv_days_left: status.uv.daysLeft,
    };
  },
};
