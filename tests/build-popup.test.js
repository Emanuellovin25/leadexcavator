import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundlePath = join(root, 'popup/modules.bundle.js');

describe('popup modules bundle (4.4)', () => {
  it('builds via npm run build:popup', () => {
    execSync('npm run build:popup', { cwd: root, stdio: 'pipe' });
    expect(existsSync(bundlePath)).toBe(true);
    const bundle = readFileSync(bundlePath, 'utf8');
    expect(bundle).toContain('window.Scan');
    expect(bundle).toContain('function _storageGet');
    expect(bundle).toContain('function showToast');
  });
});
