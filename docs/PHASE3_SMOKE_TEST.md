# Faza 3 — Smoke test (tasks 3.9–3.10)

**Data:** 2026-05-27  
**Tasks:** 3.9 — `popup.html` script order; 3.10 — phase closure + re-run automated checks  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`

---

## popup.html script order (3.9)

All runtime scripts load **after** full DOM (toast, modals, ZB widget, bottom nav).

| Layer | Order |
|-------|--------|
| Utils | `config` → `storage` → `extractor` → `verifier` → `basic-email-check` → `exporter` → `deduplicator` → `subscription` → `referral` |
| Detectors | 8 detectors → `detectorEngine` |
| Outreach | `opportunityScorer` → config/templates/generators → `outreachBuilder` |
| Modules | `core` → `onboarding` → `lead-meta` → `recent-activity` → **`history-bridge`** → `export-ui` → `stats` → `scan` → `csv-bulk` → `gmaps` → `outreach-ui` → `account` |
| Orchestrator | `popup.js` (last) |

`history-bridge` loads before feature modules that call `_appendSession` / `_saveToHistory` at runtime.

---

## Automated checks (PASS)

| Check | Result |
|-------|--------|
| `npm run lint` | ✅ 0 errors, 44 warnings (baseline) |
| `node --check` | ✅ `popup.js`, all 12 `popup/modules/*.js`, `background.js` |
| `popup/popup.html` script refs | ✅ 57/57 exist on disk |
| `popup.js` size | ✅ ~246 lines (orchestrator only) |
| Module total | ~7.1k lines across `popup/modules/*` |

---

## Faza 0 smoke test (manual in Chrome)

Reload extensie → side panel → Scan Page → Export CSV → History tab in panel → Settings (external tab).

| # | Test | Static prep | Manual |
|---|------|-------------|--------|
| 1 | Reload extensie | manifest + SW syntax OK | ⬜ user |
| 2 | Side panel open/close | `side_panel.default_path` | ⬜ user |
| 3 | Scan Page | `window.Scan` in `modules/scan.js` | ⬜ user |
| 4 | Export CSV | `window.ExportUI` | ⬜ user |
| 5 | History (side panel) | `window.HistoryBridge` | ⬜ user |
| 6 | Settings tab | `pages/settings.html` | ⬜ user |
| 7 | Console errors | Inspect side panel | ⬜ user |

> **Quick manual run (~5 min):** `chrome://extensions/` → Reload → icon → scan `/contact` page → Export → History → Account (settings).

---

## Notes

- `theme-init.js` stays in `<head>` (FOUC prevention).
- No ES modules — `window.*` pattern unchanged (Faza 4 optional bundler).
