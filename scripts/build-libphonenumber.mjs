#!/usr/bin/env node
/* Bundle libphonenumber-js/min → utils/lpn.js (IIFE on window.LPN) */
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = join(root, 'utils/lpn.js');

await build({
  entryPoints: [join(root, 'scripts/libphonenumber-entry.js')],
  bundle: true,
  format: 'iife',
  globalName: 'LPN',
  outfile,
  minify: true,
  banner: { js: '/* Lead Excavator — utils/lpn.js (generated; npm run build:lpn) */' },
});

console.log(`Built ${outfile}`);
