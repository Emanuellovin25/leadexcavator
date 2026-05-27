#!/usr/bin/env node
/* Bundle popup/modules/* → popup/modules.bundle.js (ordered concat, same scope as separate <script> tags) */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const modulesDir = join(root, 'popup/modules');

/** Order must match popup.html script tags (before popup.js). */
const MODULE_FILES = [
  'core.js',
  'quota-ux.js',
  'onboarding.js',
  'lead-meta.js',
  'recent-activity.js',
  'history-bridge.js',
  'export-ui.js',
  'stats.js',
  'scan.js',
  'csv-bulk.js',
  'gmaps.js',
  'outreach-ui.js',
  'account.js',
];

const parts = MODULE_FILES.map((name) => {
  const src = readFileSync(join(modulesDir, name), 'utf8');
  return `/* ── popup/modules/${name} ── */\n${src}`;
});

const banner = `/* Lead Excavator — popup/modules.bundle.js (generated; npm run build:popup) */\n`;
const outfile = join(root, 'popup/modules.bundle.js');
const bundle = banner + parts.join('\n\n');

writeFileSync(outfile, bundle);

const required = [
  'function _storageGet',
  'function showToast',
  'window.Scan',
  'window.QuotaUX',
  'window.Account',
];
const missing = required.filter((token) => !bundle.includes(token));
if (missing.length) {
  throw new Error(`Bundle missing expected symbols: ${missing.join(', ')}`);
}

console.log(`Built ${outfile} (${(bundle.length / 1024).toFixed(0)} KB, ${MODULE_FILES.length} modules)`);
