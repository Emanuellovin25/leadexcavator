# Lead Excavator

Chrome extension (Manifest V3) that extracts emails, phone numbers, social links, and addresses from websites and Google Maps. Includes bulk CSV processing, email verification (ZeroBounce via Supabase), CSV/HubSpot/Google Sheets export, scan history, and Stripe subscriptions.

**Full architecture and development guide:** [`CURSOR.md`](CURSOR.md)

## Requirements

- Google Chrome ≥ 114 (Side Panel API)
- Optional: Supabase project with Edge Functions deployed (auth, payments, email verification)

## Install (local development)

There is no build step — the extension loads plain JavaScript directly.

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

Optional Node.js dev dependencies for lint and format (the extension itself has no build step):

```bash
npm install          # once — installs eslint + prettier
npm run lint         # check for errors
npm run lint:fix     # auto-fix safe issues (prefer-const, etc.)
npm run format       # format tracked source with Prettier (run on changed files)
```

Lint covers extension source under `popup/`, `background/`, `content/`, `utils/`, and `pages/` — vendored `libs/` is excluded.

## Roadmap

Improvement phases and task checklist: [`docs/TASKS.md`](docs/TASKS.md)
