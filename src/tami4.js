// -----------------------------------------------------------------------------
// Tami4 cloud client.
//
// Same endpoints as the Python library behind the Home Assistant integration
// (https://github.com/Guy293/Tami4EdgeAPI). There is no local API: everything
// goes through the Tami4 cloud, authenticated with a refresh token.
//
// The SMS login of Tami4 needs a Google reCAPTCHA that a container cannot
// solve, so the user generates the refresh token once (see docs) and pastes it
// in the configuration. The cloud may hand out a new refresh token at every
// renewal: the latest one is kept in the store (/data) and never logged.
// -----------------------------------------------------------------------------

const API_URL = 'https://swelcustomers.strauss-water.com';
const AUTH_URL = 'https://authentication-prod.strauss-group.com';
// Public application key sent by the official app and by the Python library.
const AUTH_API_KEY = '96787682-rrzh-0995-v9sz-cfdad9ac7072';

const REQUEST_TIMEOUT_MS = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A status read newer than this is served from memory (poll, widget, scene).
const STATUS_CACHE_MS = 20_000;
// Renew the access token this long before it expires.
const TOKEN_MARGIN_MS = 60_000;

export const ERROR_CODES = {
  NOT_CONFIGURED: 'not_configured',
  AUTH: 'auth',
  NETWORK: 'network',
  API: 'api',
};

export class Tami4Error extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'Tami4Error';
    this.code = code;
  }
}

// Expiry (ms since epoch) of a JWT access token, without checking its signature.
function tokenExpiry(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
    return Number(payload.exp) * 1000;
  } catch {
    return 0;
  }
}

// Whole days between now and a replacement date (ms), never below zero.
function daysLeft(upcomingReplacement, now) {
  return Math.max(0, Math.ceil((Number(upcomingReplacement) - now) / DAY_MS));
}

export function createTami4Client({ store, fetchImpl = (...args) => globalThis.fetch(...args) }) {
  let accessToken = null;
  let expiresAt = 0;
  let metadata = null;
  let status = null;
  let statusAt = 0;

  async function call(url, { method = 'GET', headers = {}, body } = {}) {
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      // The message of a fetch error never carries the request headers.
      throw new Tami4Error(ERROR_CODES.NETWORK, `Request failed: ${err.message}`);
    }
    return response;
  }

  async function renewAccessToken() {
    const refreshToken = store.get('refreshToken');
    if (!refreshToken) {
      throw new Tami4Error(ERROR_CODES.NOT_CONFIGURED, 'No refresh token configured');
    }
    const response = await call(`${AUTH_URL}/api/v1/auth/token/refresh`, {
      method: 'POST',
      headers: { 'X-Api-Key': AUTH_API_KEY },
      body: { refreshToken },
    });
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Tami4Error(ERROR_CODES.AUTH, `Token refresh refused (HTTP ${response.status})`);
    }
    let json;
    try {
      json = await response.json();
    } catch {
      throw new Tami4Error(ERROR_CODES.API, 'Token refresh: unreadable answer');
    }
    if (!json?.accessToken) {
      throw new Tami4Error(ERROR_CODES.AUTH, 'Token refresh: no access token in the answer');
    }
    accessToken = json.accessToken;
    expiresAt = tokenExpiry(accessToken);
    // Keep the old refresh token unless the cloud sent a new one.
    if (json.refreshToken && json.refreshToken !== refreshToken) {
      store.set('refreshToken', json.refreshToken);
    }
  }

  async function authorized(path, options = {}) {
    if (!accessToken || expiresAt - TOKEN_MARGIN_MS <= Date.now()) {
      await renewAccessToken();
    }
    const response = await call(`${API_URL}${path}`, {
      ...options,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (response.status === 401 || response.status === 403) {
      accessToken = null;
      throw new Tami4Error(ERROR_CODES.AUTH, `Tami4 refused the request (HTTP ${response.status})`);
    }
    return response;
  }

  // The device list also carries the `connected` flag: a status read always
  // reloads it, the commands reuse the last one (the ids do not change).
  async function getMetadata({ fresh = false } = {}) {
    if (metadata && !fresh) {
      return metadata;
    }
    const response = await authorized('/api/v1/device');
    if (!response.ok) {
      throw new Tami4Error(ERROR_CODES.API, `Device list: HTTP ${response.status}`);
    }
    const [first] = await response.json();
    if (!first) {
      throw new Tami4Error(ERROR_CODES.API, 'No Tami4 dispenser on this account');
    }
    // Like the official app and Home Assistant: the first dispenser only.
    metadata = first;
    return metadata;
  }

  return {
    /**
     * Give the client the refresh token of the configuration. A token pasted
     * by the user replaces the stored one (which may be an older rotation).
     */
    useConfiguredToken(token) {
      const wanted = typeof token === 'string' ? token.trim() : '';
      if (wanted === (store.get('configuredToken') ?? '')) {
        return;
      }
      store.set('configuredToken', wanted);
      store.set('refreshToken', wanted);
      accessToken = null;
      expiresAt = 0;
      metadata = null;
      status = null;
    },

    isConfigured() {
      return Boolean(store.get('refreshToken'));
    },

    /** The last status read, or null. */
    get lastStatus() {
      return status;
    },

    /**
     * Read the dispenser: identity, connection, drinks, filter and UV lamp.
     * @param {{ force?: boolean }} [options] skip the short in-memory cache
     */
    async getStatus({ force = false } = {}) {
      if (!force && status && Date.now() - statusAt < STATUS_CACHE_MS) {
        return status;
      }
      const device = await getMetadata({ fresh: true });
      const response = await authorized(`/api/v3/customer/mainPage/${device.psn}`);
      if (!response.ok) {
        throw new Tami4Error(ERROR_CODES.API, `Main page: HTTP ${response.status}`);
      }
      const page = await response.json();
      const now = Date.now();
      const filter = page.dynamicData?.filterInfo ?? {};
      const uv = page.dynamicData?.uvInfo ?? {};
      status = {
        id: device.id,
        psn: String(device.psn),
        name: device.name || 'Tami4 Edge',
        connected: Boolean(device.connected),
        firmware: device.deviceFirmware ?? null,
        drinks: (page.drinks ?? []).map((drink) => ({ id: String(drink.id), name: drink.name })),
        filter: {
          installed: filter.installed !== false,
          daysLeft: daysLeft(filter.upcomingReplacement, now),
          liters: Math.round((Number(filter.milliLittersPassed) || 0) / 1000),
        },
        uv: { installed: uv.installed !== false, daysLeft: daysLeft(uv.upcomingReplacement, now) },
      };
      statusAt = now;
      return status;
    },

    async prepareDrink(drinkId) {
      const device = await getMetadata();
      const response = await authorized(
        `/api/v1/device/${device.id}/prepareDrink/${encodeURIComponent(drinkId)}`,
        { method: 'POST' },
      );
      if (!response.ok) {
        throw new Tami4Error(ERROR_CODES.API, `Prepare drink: HTTP ${response.status}`);
      }
    },

    /** Start heating the water. Resolves false when it is already boiling. */
    async boilWater() {
      const device = await getMetadata();
      const response = await authorized(`/api/v1/device/${device.id}/startBoiling`, {
        method: 'POST',
      });
      // The cloud answers 502 while the water is already boiling.
      if (response.status === 502) {
        return false;
      }
      if (!response.ok) {
        throw new Tami4Error(ERROR_CODES.API, `Boil water: HTTP ${response.status}`);
      }
      return true;
    },
  };
}
