// Shared test helpers: a scripted fake Tami4 cloud, no network.

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import { createTami4Client } from '../src/tami4.js';
import { normalizeConfig } from '../src/config.js';

const DAY = 24 * 60 * 60 * 1000;

// An unsigned JWT: the client only reads its `exp` claim.
export const makeJwt = (expSeconds) =>
  `h.${Buffer.from(JSON.stringify({ exp: expSeconds })).toString('base64url')}.s`;

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

/**
 * A fake cloud. `state` can be changed between calls; `calls` records requests.
 */
export function createFakeCloud(overrides = {}) {
  const cloud = {
    calls: [],
    refreshStatus: 200,
    rotateTo: undefined,
    connected: true,
    filterDays: 100,
    uvDays: 200,
    boilStatus: 200,
    drinks: [
      { id: 'd1', name: 'Tea' },
      { id: 'd2', name: 'Sparkling' },
    ],
    ...overrides,
  };
  cloud.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url);
    cloud.calls.push({
      method: init.method ?? 'GET',
      pathname,
      headers: init.headers,
      body: init.body,
    });
    if (pathname === '/api/v1/auth/token/refresh') {
      if (cloud.refreshStatus !== 200) return json({}, cloud.refreshStatus);
      return json({
        accessToken: makeJwt(Math.floor(Date.now() / 1000) + 3600),
        refreshToken: cloud.rotateTo ?? null,
      });
    }
    if (pathname === '/api/v1/device') {
      return json([
        {
          id: 7,
          name: 'Kitchen',
          connected: cloud.connected,
          psn: 'PSN123',
          deviceFirmware: '1.2',
        },
      ]);
    }
    if (pathname === '/api/v3/customer/mainPage/PSN123') {
      return json({
        drinks: cloud.drinks.map((d) => ({ ...d, settings: [], vessel: 'cup' })),
        dynamicData: {
          filterInfo: {
            installed: true,
            upcomingReplacement: Date.now() + cloud.filterDays * DAY - 1000,
            milliLittersPassed: 123456,
          },
          uvInfo: { installed: true, upcomingReplacement: Date.now() + cloud.uvDays * DAY - 1000 },
        },
      });
    }
    if (pathname === '/api/v1/device/7/startBoiling') return json({}, cloud.boilStatus);
    if (pathname.startsWith('/api/v1/device/7/prepareDrink/')) return json({});
    return json({}, 404);
  };
  return cloud;
}

/** A runtime like index.js builds it, wired to a fake cloud and a temp store. */
export function createRuntime({
  cloud = createFakeCloud(),
  config = {},
  token = 'refresh-1',
} = {}) {
  const store = createStore(join(mkdtempSync(join(tmpdir(), 'tami4-')), 'tami4.json'));
  const client = createTami4Client({ store, fetchImpl: cloud.fetch });
  const normalized = normalizeConfig({ refresh_token: token, ...config });
  client.useConfiguredToken(normalized.refresh_token);
  return { cloud, client, store, config: normalized, memory: {} };
}
