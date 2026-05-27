# Lead Excavator

Chrome extension (Manifest V3) that extracts emails, phone numbers, social links, and addresses from websites and Google Maps. Includes bulk CSV processing, email verification (ZeroBounce via Supabase), CSV/HubSpot/Google Sheets export, scan history, and Stripe subscriptions.

**Full architecture and development guide:** [`CURSOR.md`](CURSOR.md)

## Requirements

- Google Chrome ≥ 114 (Side Panel API)
- Optional: Supabase project with Edge Functions deployed (auth, payments, email verification)

## Install (local development)

There is no build step required to load the extension — plain JavaScript runs directly. After editing files under `popup/modules/`, run `npm run build:popup` once to refresh `popup/modules.bundle.js` (see Development tooling).

1. Clone or download this repository.
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the project root (the folder containing `manifest.json`)
5. Click the extension icon to open the side panel

After code changes, click **Reload** (↺) on the extension card. To refresh only the side panel, close and reopen it.

## Configure backend

1. Set Supabase URL and anon key in `utils/config.js` (see comments in that file).
2. Deploy Edge Functions from `supabase/functions/` and set secrets (Stripe, ZeroBounce). See setup docs:
   - [`STRIPE_SETUP.md`](STRIPE_SETUP.md)
   - [`ZEROBOUNCE_SETUP.md`](ZEROBOUNCE_SETUP.md)

## Project layout

| Path | Role |
|------|------|
| `popup/` | Side panel UI (`popup.html`, `popup.js`) |
| `background/` | Service worker (fetch relay, notifications) |
| `content/` | Content scripts for web pages and Google Maps |
| `utils/` | Core logic (extractor, export, config, subscription) |
| `pages/` | Standalone tabs (history, settings, dashboard) |
| `supabase/` | Backend schema and Edge Functions |

## Development tooling

Optional Node.js dev dependencies (lint, format, unit tests, optional popup bundle). Reload in `chrome://extensions/` after edits; rebuild the popup module bundle when you change `popup/modules/*`.

```bash
npm install          # once — eslint, prettier, vitest, jsdom, esbuild
npm run lint         # check for errors
npm run lint:fix     # auto-fix safe issues (prefer-const, etc.)
npm run format       # format tracked source with Prettier (run on changed files)
npm run build:popup  # bundle popup/modules/* → popup/modules.bundle.js
npm test             # run unit tests once (CI uses this)
npm run test:watch   # re-run tests on file changes (local dev)
```

Lint covers extension source under `popup/`, `background/`, `content/`, `utils/`, and `pages/` — vendored `libs/` is excluded.

### Unit tests (Vitest)

Tests load extension scripts via `tests/setup/*.js` (same `window.*` globals as the extension) and run under **jsdom**. No Chrome required.

| Suite | File | Covers |
|-------|------|--------|
| Extractor | `tests/extractor.test.js` | Email/phone regex, dedup, blacklist, Phase 6 accuracy scanners |
| Phase 6 regression | `tests/phase6-accuracy.test.js` | Entity, split DOM, profile.php, early-exit, libphonenumber anchors |
| Scan discovery | `tests/scan-discovery.test.js` | Discovery cache, probe skip, early-exit helpers |
| Subscription | `tests/subscription.test.js` | `computeAccess`, `isUnlimited`, plan keys |
| Deduplicator | `tests/deduplicator.test.js` | Phone canonicalization, session/bulk annotate, stats |
| Popup bundle | `tests/build-popup.test.js` | esbuild bundles `popup/modules/*` with expected `window.*` exports |

Config: `vitest.config.js`. Phase 4 baseline: [`docs/PHASE4_TESTS.md`](docs/PHASE4_TESTS.md). Phase 6 scan tests: [`docs/PHASE6_TESTS.md`](docs/PHASE6_TESTS.md).

After changing `utils/extractor.js`, `utils/subscription.js`, or `utils/deduplicator.js`, run `npm test` before reloading the extension.

## Roadmap

Improvement phases and task checklist: [`docs/TASKS.md`](docs/TASKS.md)
