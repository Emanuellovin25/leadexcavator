import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function loadScript(relativePath) {
  const code = readFileSync(join(root, relativePath), 'utf8');
  // eslint-disable-next-line no-eval
  (0, eval)(code);
}

if (!globalThis.Subscription) {
  if (!globalThis.Config) loadScript('utils/config.js');
  loadScript('utils/subscription.js');
}
