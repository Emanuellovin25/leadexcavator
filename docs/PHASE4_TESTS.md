# Faza 4 — Unit tests (tasks 4.5–4.6)

**Data:** 2026-05-27  
**Tasks:** 4.5 — `npm test` + documentare; 4.6 — închidere fază ([`PHASE4_SMOKE_TEST.md`](PHASE4_SMOKE_TEST.md))  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`

---

## Commands

| Command | Purpose |
|---------|---------|
| `npm test` | Single run — used locally and in GitHub Actions |
| `npm run test:watch` | Watch mode while editing `utils/*` or `tests/*` |

Requires `npm install` once (Vitest + jsdom in devDependencies).

---

## How tests load extension code

Extension sources are not ES modules. Setup files read scripts from disk and evaluate them on `globalThis`:

| Setup | Loads |
|-------|--------|
| `tests/setup/load-extractor.js` | `utils/config.js` (if needed), `utils/extractor.js` → `LeadExtractor` |
| `tests/setup/load-subscription.js` | `utils/config.js`, `utils/subscription.js` → `Subscription` |
| `tests/setup/load-deduplicator.js` | `utils/deduplicator.js` → `DuplicateDetector` |

Order is defined in `vitest.config.js` → `test.setupFiles`.

---

## Suites

| File | Tests | Focus |
|------|-------|--------|
| `tests/extractor.test.js` | 14 | `_ingestText`, email validation, phone normalize, blacklist domains |
| `tests/subscription.test.js` | 16 | `computeAccess` (free, trial, paid, expired), `isUnlimited` |
| `tests/deduplicator.test.js` | 16 | `canonicalizePhone`, `annotateSessions` / bulk, `checkContact`, stats |

**Total:** 46 tests (no network, no Supabase).

---

## Automated check (4.5)

```bash
npm test
```

Expected: `Test Files  3 passed (3)`, `Tests  46 passed (46)`.

---

## Out of scope (Faza 4)

- Popup/UI integration tests (manual smoke: `docs/PHASE0_BASELINE.md` § 0.4)
- esbuild bundle (task 4.4) — `npm run build:popup` → `popup/modules.bundle.js`
