// -----------------------------------------------------------------------------
// Tiny JSON persistence under /data, the only writable volume of the container.
//
// It keeps what must survive a restart: the Tami4 refresh token (the cloud may
// rotate it at every renewal, the old one then stops working) and the
// "already alerted" flags of the replacement triggers.
// -----------------------------------------------------------------------------

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'store' });

export const DATA_DIR = process.env.TAMI4_DATA_DIR ?? '/data';

/**
 * @param {string} [file] path of the JSON file
 * @returns {{ get(key: string): unknown, set(key: string, value: unknown): void }}
 */
export function createStore(file = join(DATA_DIR, 'tami4.json')) {
  let data = {};
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // First start, or an unreadable file: begin empty.
  }
  return {
    get: (key) => data[key],
    set(key, value) {
      data = { ...data, [key]: value };
      try {
        mkdirSync(dirname(file), { recursive: true });
        // Write then rename: a crash never leaves a half-written token file.
        writeFileSync(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 });
        renameSync(`${file}.tmp`, file);
      } catch (err) {
        // The value stays in memory: the integration keeps working until restart.
        logger.error(`Could not write ${file}: ${err.message}`);
      }
    },
  };
}
