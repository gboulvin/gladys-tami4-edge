// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of the manifest. This
// module provides the defaults and normalizes the received object, so the rest
// of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Days left before a filter or UV lamp replacement under which the
  // `replacement_due` trigger fires.
  alert_days: 14,
  // Seconds between two reads of the dispenser. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (see createPoller).
  poll_frequency: 900,
};

const toNumber = (value, fallback, min, max) => {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    refresh_token: typeof raw.refresh_token === 'string' ? raw.refresh_token.trim() : '',
    // Force the types: config may arrive as strings from a form.
    alert_days: toNumber(raw.alert_days, DEFAULT_CONFIG.alert_days, 0, 365),
    poll_frequency: toNumber(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency, 60, 3600),
  };
}
