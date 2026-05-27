import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

if (!globalThis.ContactReveal) {
  const code = readFileSync(join(root, 'utils/contact-reveal.js'), 'utf8');
  // eslint-disable-next-line no-eval
  (0, eval)(code);
}
