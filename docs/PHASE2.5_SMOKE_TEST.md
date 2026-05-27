# Faza 2.5 — Smoke test & audit

**Data:** 2026-05-27  
**Task:** 2.5.18  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`

---

## Automated checks (PASS)

| Check | Result |
|-------|--------|
| `npm run lint` | ✅ 0 errors, 22 warnings (baseline) |
| JS syntax (`node --check`) | ✅ `popup.js`, `settings.js`, `history.js`, `subscription.js`, `config.js`, `basic-email-check.js`, `background.js` |
| `popup/popup.html` script refs | ✅ 45/45 exist on disk |
| `pages/*.html` script refs | ✅ settings, history, dashboard — 0 missing |
| `manifest.json` | ✅ Valid MV3, side panel, LICENSE.md path aligned |
| `Subscription.capExportContacts()` | ✅ Free caps at 25 rows; Unlimited exports all |
| `Subscription.getHistoryRetentionDays()` | ✅ Free = 14, Unlimited = 0 (no day cap) |

---

## Faza 0 smoke test (manual in Chrome)

Reload extensie → side panel → Scan Page → Export CSV → History → Settings.

| # | Test | Static prep | Manual |
|---|------|-------------|--------|
| 1 | Reload extensie | manifest + SW syntax OK | ⬜ user |
| 2 | Side panel | `side_panel.default_path` set | ⬜ user |
| 3 | Scan Page | quota + crawl code in `popup.js` | ⬜ user |
| 4 | Export CSV | `capExportContacts` + exporter status cols | ⬜ user |
| 5 | History | `filterSessionsByRetention`, 14-day banner | ⬜ user |
| 6 | Settings | ZB widget, founder FOMO, pricing from Config | ⬜ user |
| 7 | Email verify (optional) | Edge Function URLs in Config | ⬜ skip if no backend |

> **Quick manual run (~5 min):** `chrome://extensions/` → Reload → icon → scan a `/contact` page → Export → History → Settings.

---

## Faza 2.5 feature checklist — static verification

| Feature | Code verified | Manual UI |
|---------|---------------|-----------|
| Free counters start at zero | ✅ month keys reset (`le_*_month`) | ⬜ |
| Scan Page 25/mo + crawl | ✅ `_checkScanQuota`, `FREE_SCAN_MONTH_LIMIT` | ⬜ |
| Outreach 25/mo | ✅ `_checkOutreachQuota`, lockout overlay | ⬜ |
| Bulk 10 URLs/mo | ✅ cap upload, resume, mid-scan stop | ⬜ |
| Google Maps 25/mo | ✅ partial save + lockout | ⬜ |
| CSV Free max 25 rows | ✅ `capExportContacts` unit test | ⬜ |
| Sheets Free preview lock | ✅ `_refreshExportModalUI` locked state | ⬜ |
| History Free 14 days | ✅ `HISTORY_FREE_DAYS`, filter helper | ⬜ |
| Unlimited lifts limits | ✅ `Subscription.isUnlimited` / `hasAccess` | ⬜ |
| Basic email check | ✅ `basic-email-check.js`, distinct statuses | ⬜ |
| ZeroBounce manual + confirm | ✅ widget Selected/Unverified/All, confirm modal | ⬜ |
| Top-up +500 | ✅ `create-topup-session`, usage widget | ⬜ |
| Verification CSV export | ✅ `export-verifications` URL + settings handler | ⬜ |
| PRO $19.99 / $149 annual | ✅ Config + checkout tiers in settings | ⬜ |
| Early adopter 250 cap | ✅ `_refreshEarlyAdopterStatus`, FOMO bar | ⬜ |
| Dashboard no email classification | ✅ no generic/personal/role filters | ⬜ |
| Settings consistency | ✅ plan badge, ZB, founder, export | ⬜ |

---

## Audit erori (static)

| Item | Result |
|------|--------|
| Limite duplicate hardcodate | ✅ Runtime limits read from `window.Config`; HTML fallbacks only in static copy / comments |
| Storage keys vechi ZB | ✅ `zerobounce_api_key` removed — docs only |
| Copy înșelător Free (unlimited, verified, ZB, Sheets) | ✅ Free Sheets = preview lock; ZB widget locked; copy uses `COPY_*` constants |
| Pricing inconsistent | ✅ Single source: `Config.PRO_*`, `EARLY_ADOPTER_*`, derived savings labels |
| Email classification rămas | ✅ Removed from UI/export/history/dashboard; outreach “generic” = problem type, not email class |
| Console errors | ⬜ Requires manual Inspect on panel + pages |
| Edge cases (offline, mid-bulk, sold-out checkout) | ⬜ Requires manual / staging |

### Notes (non-blocking, out of scope Faza 2.5)

- `EMAIL_VERIF_FREE_LIMIT: 50` in Config marked legacy; unused in settings UI (Free gets 0 ZB credits).
- `pages/settings.js:41` — `EMAIL_VERIF_FREE_LIMIT` assigned but unused (lint warning).
- Landing pages (`index.html`, `landing.html`) have static “25/mo” — marketing site, not extension runtime.

---

## Verdict

**Automated + static audit: PASS** — implementation matches Faza 2.5 product model.  
**Manual Chrome smoke (Faza 0 steps 1–6):** recommended once before marking Faza 2.5 ✅ complete in production.
