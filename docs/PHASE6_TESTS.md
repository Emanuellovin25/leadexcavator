# Faza 6 — Unit tests (task 6.51)

**Data:** 2026-05-27  
**Task:** 6.51 — Vitest pentru acuratețe scan (entity, split DOM, profile.php, early-exit, libphonenumber)  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`

---

## Command

```bash
npm test
```

Expected: all test files pass (250+ tests, no network).

---

## Phase 6 accuracy anchors (`tests/phase6-accuracy.test.js`)

Regression suite added for task **6.51** — one focused block per feature area:

| Area | What it verifies |
|------|------------------|
| **Entity decode** | Chained `&#64;`, `&#x2e;`, `&#46;` in plain text → valid email |
| **Split DOM email** | Span-split address in `.email` container → `fragmented-dom` source |
| **profile.php** | Numeric `profile.php?id=` stored; one Facebook slot per page (first match wins) |
| **Early exit** | `seedEarlyExitState` / `updateEarlyExitState` / `shouldEarlyExitCrawl` on score ≥8 URLs |
| **libphonenumber** | `.de` TLD → German E.164; RO local + international deduped to one E.164 |
| **Combined fixture** | Single contact page: entity email + split phone + tel + profile.php |

---

## Related suites (tasks 6.18–6.50)

| File | Tests | Phase 6 focus |
|------|-------|---------------|
| `tests/extractor.test.js` | 144+ | Entity (6.28), homoglyph (6.29), forms (6.32), split DOM (6.33), punycode (6.34), phone LPN (6.18–6.27), social (6.36–6.42), profile.php (6.37) |
| `tests/scan-discovery.test.js` | 24 | Discovery cache, probe skip, early-exit helpers (6.4–6.8) |
| `tests/scan-config.test.js` | 10 | Scan modes, plan caps (6.10, 6.17) |
| `tests/scan-progress.test.js` | 2 | Real progress % (6.44) |
| `tests/scan-feedback.test.js` | 8 | Granular toasts (6.46) |
| `tests/scan-contact-urls.test.js` | 5 | Contact-page-only rescan (6.47) |
| `tests/fetch-guard.test.js` | 6 | Tab fallback 403/WAF (6.43) |
| `tests/fetch-queue.test.js` | 3 | Prioritized FETCH_URL queue (6.49) |
| `tests/contact-reveal.test.js` | 6 | Click-to-reveal (6.31) |

Setup: `tests/setup/load-extractor.js` loads `utils/extractor.js` and `libphonenumber-js/min` as `globalThis.LPN`.

---

## After changing scan code

1. `npm test`
2. If `popup/modules/*` changed: `npm run build:popup`
3. Reload extension + manual checks from [`PHASE6_SMOKE_TEST.md`](PHASE6_SMOKE_TEST.md) before task **6.53**
