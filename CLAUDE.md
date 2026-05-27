# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Lead Excavator is a Chrome Extension (Manifest V3) that extracts emails, phones, and social links from Google Maps and any website. It uses Supabase for auth/data, Stripe for payments, and ZeroBounce for email verification. No build system — plain JS loaded directly by Chrome.

## Development & Loading

There is no build step. To test changes:
1. Open `chrome://extensions/`
2. Enable Developer Mode
3. Click "Load unpacked" → select this folder
4. After edits, click the reload (↺) button on the extension card

To reload just the side panel: close it and reopen by clicking the extension icon.

## Architecture

### Entry Points
- **`manifest.json`** — `side_panel.default_path: "popup/popup.html"` (not a popup — a side panel)
- **`background/background.js`** — Service Worker; opens the side panel on icon click, relays `PAGE_CHANGED` messages, handles Chrome notifications, bulk CSV progress persistence, and referral attribution
- **`content/content.js`** — Injected into all URLs; responds to `EXTRACT_PAGE` messages by expanding hidden elements and returning page HTML
- **`content/gmaps-content.js`** — Injected into Google Maps; handles the full GMaps crawl (scroll, open listings, extract contacts, watchdog, deduplication)

### Side Panel UI (`popup/`)
- `popup.html` — all screens (main, gmaps, bulk, history, settings, etc.) in one HTML file
- `popup.js` — screen navigation, modals, ZeroBounce widget, filter tabs, copy, `PAGE_CHANGED` listener
- `popup.css` — dark/light theme via `data-theme` attribute on `<html>`; design tokens in `:root`
- `theme-init.js` — inline script loaded before CSS to prevent FOUC; reads `chrome.storage` and sets `data-theme` immediately

### Sub-pages (`pages/`)
Opened as `chrome.tabs.create` (not inside the side panel):
- `dashboard.html/js/css` — stats, lead graph, usage
- `history.html/js/css` — extracted leads table with filters
- `settings.html/js/css` — account, plan, ZeroBounce credits, referral

### Message Flow
```
icon click → background.js → chrome.sidePanel.open()
tab navigate → background.js → { type: 'PAGE_CHANGED' } → popup.js
popup scan → content.js (EXTRACT_PAGE) → popup.js parses HTML
gmaps scan → gmaps-content.js ↔ popup.js (GMAPS_* messages)
popup fetch → background.js (FETCH_URL) → returns HTML (bypasses CSP)
```

### Storage Keys
All keys are prefixed `le_`. Key ones:
- `le_user`, `le_plan` — Supabase auth session and plan tier
- `le_leads_*` — extracted leads per hostname
- `le_bulk_progress` — interrupted bulk CSV state
- `le_referred_by`, `le_referred_by_pending` — referral attribution
- `le_verif_*` — ZeroBounce credits cache

### External Services
- **Supabase** — auth, leads storage, referral tracking; URL/key in popup.js near top
- **Stripe** — payments; webhook on Supabase Edge Function; see `STRIPE_SETUP.md`
- **ZeroBounce** — email verification; API key stored per user in Supabase; see `ZEROBOUNCE_SETUP.md`

## Extraction Pipeline (Performance-Critical)

Three extraction flows share the same `LeadExtractor` engine (`utils/extractor.js`):

### Scan Page (`_startManualScan` in popup.js:5000)
1. **Phase A — sync scan** (instant): `extractor.scanPage(doc, html)` — 20+ scanners run synchronously on a DOMParser doc. Results appear in UI immediately.
2. **Phase B — async enrichment** (background): `scanPageAsync()` — PDF fetch + Tesseract OCR. Non-blocking.
3. **Discovery**: `discoverAllPages()` — fetches sitemap.xml, robots.txt, probes ~20 contact/about paths, crawls links. Returns up to 150 pages. Network-bound.
4. **Multi-page scan**: `_scanAdditionalPages()` — fetches discovered pages in parallel (CONCURRENCY=8), merges contacts into one result set. Level-2 crawl for sub-links (L2_CAP=20).

### Bulk CSV (`_startBulkExtraction` in popup.js:607)
- `BulkExtractor.processUrls()` — batches of CONCURRENCY=5, **800ms delay between batches**.
- Each URL: fetch homepage → `scanPage()` → discover up to 2 sub-pages → scan those.
- Cards rendered live as each URL completes (`_csvUpdateCardDone`).

### Google Maps (`gmaps-content.js`)
- **Phase 1**: Scroll feed to load all results (500ms per scroll tick, up to 90s).
- **Phase 2**: Parallel fetch ALL place pages (BATCH=8, 9s timeout each), parse HTML for phone/website/email/address.
- **Phase 3**: Click fallback for missing phone OR website (sequential DOM interaction, 60s budget).
- After all businesses collected, **Phase 3 website crawl** in popup.js (CONCURRENCY=4 sites, CRAWL_CAP=30 pages/site, PAGE_BATCH=5).

### Where Time Goes
- `LeadExtractor.scanPage()` itself is instant (~5-50ms). Bottleneck is always network I/O.
- `content.js` waits up to 1000ms for DOM stability (SPA hydration) before returning HTML.
- `discoverAllPages()` probes ~30 URLs (sitemaps + paths) — runs ~10 at a time via `Promise.allSettled`.
- Bulk CSV 800ms inter-batch delay is the main artificial throttle.

## Key Constraints
- MV3 service workers cannot use `XMLHttpRequest` or `window`; use `fetch()` and `chrome.*` APIs only
- CSP in `manifest.json` blocks inline scripts and `eval` in extension pages — no eval, no remote scripts
- `FETCH_URL` messages must go through `background.js` because content scripts can't fetch cross-origin URLs and the side panel is subject to stricter CSP
- `chrome.storage.local` is the only persistent store available in extension context (no `localStorage` in service workers)
- Increasing network concurrency beyond ~8 parallel fetches risks Chrome throttling connections per host and may trigger WAF/rate-limiting on target sites
