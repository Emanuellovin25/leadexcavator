import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

if (!globalThis.LPN) {
  globalThis.LPN = { parsePhoneNumberFromString };
}
if (typeof globalThis.window !== 'undefined') {
  globalThis.window.LPN = globalThis.LPN;
}

const code = readFileSync(join(root, 'utils/extractor.js'), 'utf8');

if (!globalThis.LeadExtractor) {
  // eslint-disable-next-line no-eval
  (0, eval)(code);
}
