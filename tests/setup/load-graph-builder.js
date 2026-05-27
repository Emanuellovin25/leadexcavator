import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const code = readFileSync(join(root, 'utils/graph-builder.js'), 'utf8');

if (!globalThis.GraphBuilder) {
  // eslint-disable-next-line no-eval
  (0, eval)(code);
}
