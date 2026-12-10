// -----------------------------------------------------------------------------
// Dashboard widget (SDK v0.14+, Gladys 5.1+): the state of the dispenser and
// shortcuts to boil water or prepare a drink.
//
// The content is declarative (no HTML): the core renders it with its own theme
// and translations. Live tiles follow the published device states; the
// connection row and the buttons are computed here, served from the core cache
// until the TTL, a nudge (refreshWidgets) or a tapped button.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { dispenser, FEATURE } from './devices/dispenser.js';
import { MESSAGES, describeError, drinkStarted } from './messages.js';
import { findDrink } from './scenes.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const DISPENSER_STATUS_WIDGET = 'dispenser_status';

// Keys of the `button` actions the content declares.
// Action keys are unique within a content: one `drink_<n>` key per drink button.
const ACTIONS = { BOIL: 'boil' };
const DRINK_ACTION = /^drink_\d$/;

// The widget shows at most 4 buttons: boiling and the first three drinks.
const MAX_DRINK_BUTTONS = 3;
const BUTTON_LABEL_MAX = 24;

const CONNECTION = {
  [DEVICE_TRANSPORTS.CLOUD]: {
    value: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [DEVICE_TRANSPORTS.UNREACHABLE]: {
    value: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
    color: WIDGET_COLORS.DANGER,
  },
};

const LABELS = {
  filter: {
    en: 'Filter, days left',
    fr: 'Filtre : jours restants',
    de: 'Filter: Tage übrig',
    es: 'Filtro: días restantes',
  },
  uv: {
    en: 'UV lamp, days left',
    fr: 'UV : jours restants',
    de: 'UV: Tage übrig',
    es: 'UV: días restantes',
  },
  liters: {
    en: 'Filtered water',
    fr: 'Eau filtrée',
    de: 'Gefiltertes Wasser',
    es: 'Agua filtrada',
  },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  boil: { en: 'Boil water', fr: "Chauffer l'eau", de: 'Wasser erhitzen', es: 'Calentar agua' },
};

export const WIDGETS = {
  [DISPENSER_STATUS_WIDGET]: {
    async get(gladys, { runtime }) {
      logger.debug(`onWidgetGet <- ${DISPENSER_STATUS_WIDGET}`);
      let status;
      try {
        status = await runtime.client.getStatus();
      } catch (err) {
        // A readable reason on the dashboard instead of an empty card.
        return {
          ttl_seconds: 60,
          components: [{ type: 'text', variant: 'body', text: describeError(err) }],
        };
      }
      const ids = gladys.externalIds(dispenser.key, status.psn);
      const { transport } = dispenser.transport(status);
      const drinkButtons = status.drinks.slice(0, MAX_DRINK_BUTTONS).map((drink, index) => ({
        type: 'button',
        label: drink.name.slice(0, BUTTON_LABEL_MAX),
        icon: 'coffee',
        style: 'secondary',
        // `params` are declared here and sent back as-is: never user input.
        action: { key: `drink_${index + 1}`, params: { drink: drink.id } },
      }));
      return {
        // Live tiles need no TTL; the connection row is refreshed by a nudge
        // after every poll (see refreshWidgets), the TTL is a safety net.
        ttl_seconds: 300,
        components: [
          {
            type: 'value',
            label: LABELS.filter,
            icon: 'filter',
            device_feature: ids.feature(FEATURE.FILTER_DAYS),
          },
          {
            type: 'value',
            label: LABELS.uv,
            icon: 'sun',
            device_feature: ids.feature(FEATURE.UV_DAYS),
          },
          {
            type: 'value',
            label: LABELS.liters,
            icon: 'droplet',
            device_feature: ids.feature(FEATURE.FILTER_LITERS),
          },
          {
            type: 'status',
            items: [{ label: LABELS.connection, icon: 'wifi', ...CONNECTION[transport] }],
          },
          {
            type: 'button',
            label: LABELS.boil,
            icon: 'thermometer',
            style: 'primary',
            confirm: true,
            action: { key: ACTIONS.BOIL },
          },
          ...drinkButtons,
        ],
      };
    },

    // Resolve a toast (multi-language object, ≤ 200 characters). Throwing acks
    // the action as failed: the message reaches the user.
    async action(gladys, { actionKey, params, runtime }) {
      logger.info(`onWidgetAction <- ${DISPENSER_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.BOIL) {
        const started = await runtime.client.boilWater();
        return started ? MESSAGES.boilStarted : MESSAGES.alreadyBoiling;
      }
      if (DRINK_ACTION.test(actionKey)) {
        const status = await runtime.client.getStatus();
        const drink = findDrink(status, params.drink);
        if (!drink) {
          throw new Error(`Unknown drink: ${params.drink}`);
        }
        await runtime.client.prepareDrink(drink.id);
        return drinkStarted(drink.name);
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of
 * waiting for the content TTL. Fire-and-forget, rate-limited core-side, and
 * dropped while disconnected: call it after every poll and (re)connection.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
