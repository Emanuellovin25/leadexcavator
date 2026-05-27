/* Load popup modules bundle + minimal globals for smoke test */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadScript(relativePath) {
  const code = fs.readFileSync(path.join(root, relativePath), 'utf8');
  // eslint-disable-next-line no-eval
  eval(code);
}

global.chrome = {
  storage: {
    local: {
      get: vi.fn((keys, cb) => cb({})),
      set: vi.fn((_obj, cb) => cb?.()),
      remove: vi.fn((_keys, cb) => cb?.()),
    },
    onChanged: { addListener: vi.fn() },
  },
  runtime: {
    connect: vi.fn(),
    onMessage: { addListener: vi.fn() },
    getURL: vi.fn(p => `chrome-extension://test/${p}`),
  },
  tabs: { query: vi.fn((_q, cb) => cb([])), create: vi.fn() },
  identity: { getProfileUserInfo: vi.fn() },
};

global.window.Config = {
  FREE_SCAN_MONTH_LIMIT: 25,
  FREE_BULK_MONTH_LIMIT: 10,
  FREE_GMAPS_MONTH_LIMIT: 25,
  FREE_OUTREACH_MONTH_LIMIT: 25,
  EMAIL_VERIF_PAID_LIMIT: 250,
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
};

global.window.Subscription = {
  STORAGE_KEYS: ['le_plan'],
  computeAccess: () => ({ hasAccess: false, isPremium: false }),
  getHistoryRetentionDays: () => 14,
  filterSessionsByRetention: (s) => s,
};

global.window.Storage = {
  get: (keys) => Promise.resolve(Object.fromEntries(keys.map(k => [k, undefined]))),
  set: () => Promise.resolve(),
};

loadScript('utils/config.js');
loadScript('popup/modules.bundle.js');
