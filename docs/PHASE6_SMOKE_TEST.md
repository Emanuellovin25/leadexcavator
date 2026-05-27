# Faza 6 — Smoke test Scan Page

Rulează după task-urile majore (6.1–6.17, 6.43–6.45) și obligatoriu înainte de **6.53** (închidere fază).

## Automated checks (task 6.53 — 2026-05-27)

| Check | Result |
|-------|--------|
| `npm run build:popup` | ✅ 313 KB, 13 modules |
| `npm test` | ✅ 258 tests, 15 files |
| `npm run lint` | ✅ 0 errors, 47 warnings (baseline) |
| `tests/popup-bundle-smoke.test.js` | ✅ bundle exports scan helpers |
| `tests/phase6-accuracy.test.js` | ✅ entity, split DOM, profile.php, early-exit, LPN |
| `tests/scan-config.test.js` | ✅ scan modes + plan page caps |
| `tests/fetch-queue.test.js` | ✅ contact > about priority |
| `tests/fetch-guard.test.js` | ✅ tab fallback on 403/WAF |
| `tests/scan-contact-urls.test.js` | ✅ contact-only rescan URLs |
| `tests/scan-progress.test.js` | ✅ real % progress |
| `tests/scan-feedback.test.js` | ✅ granular toasts |

**Automated + static audit: PASS**

## Pregătire

1. `npm run build:popup` (dacă s-a modificat `popup/modules/*`)
2. `npm test` — toate testele Vitest verzi
3. Reload extensie în `chrome://extensions/`

## Viteză & UX

- [ ] **Pagina curentă instant:** mod „Pagina curentă” — contacte vizibile în <2s, fără multi-page
- [ ] **Phase A live:** mod „Site inteligent” — card cu contacte apare înainte de „Scanning X/Y”
- [ ] **OCR non-blocking:** multi-page pornește fără pauză lungă Tesseract (deep scan OFF)
- [ ] **Deep scan ON:** toggle activ → OCR/PDF adaugă contacte suplimentare
- [ ] **Early exit:** site mic cu /contact — scan termină după câteva pagini, nu 150
- [ ] **Progress real:** bara % urmărește paginile scanate
- [ ] **Stop scan:** buton oprește crawl mid-flight, păstrează rezultate parțiale
- [ ] **Free cap:** plan Free — max pagini smart respectat

## Acuratețe telefoane

- [ ] Site RO: mobil `07xx` + `+40` deduplicate la același număr
- [ ] Site US: `(NXX) NXX-XXXX` → E.164
- [ ] `tel:` link cu extensie extras corect
- [ ] Fax (`faxNumber`) nu apare ca telefon principal

## Acuratețe email

- [ ] `info@` / `contact@` apar primele în card
- [ ] Email obfuscat `name [at] domain [dot] com` extras
- [ ] Entity `&#64;` extras
- [ ] Fără false positive `logo@site.png`

## Social links

- [ ] Facebook `profile.php?id=` salvat
- [ ] Link-in-bio (linktr.ee / beacons.ai) extras
- [ ] URL share intent (facebook.com/sharer) **nu** salvat ca profil
- [ ] LinkedIn company + personal ambele dacă există

## Resiliență

- [ ] Site cu fetch 403 pe sub-page — tab fallback sau mesaj clar
- [ ] Site fără contacte — toast „0 contacte pe N pagini” + hint deep scan
- [ ] Re-scan „contact page only” funcționează

## Regresie (Faza 0)

- [ ] Side panel open/close
- [ ] Export CSV din scan
- [ ] Quota scan Free (25/lună) încă funcționează
- [ ] History salvează sesiunea scan

## Erori

- [ ] Console side panel: fără erori roșii în timpul scanului
- [ ] Service worker (`background.js`): fără erori la FETCH_URL

**PASS** = toate checkbox-urile relevante pentru task-urile implementate sunt bifate.

---

## Static verification (code paths)

| Area | Verified in code/tests | Manual Chrome |
|------|------------------------|---------------|
| Phase A instant cards | ✅ `_revealPhaseACards`, `EXTRACT_INLINE` | ⬜ |
| Scan modes current/smart/full | ✅ `Config.SCAN_MODES`, plan caps | ⬜ |
| OCR decoupled / deep scan toggle | ✅ `le_deep_scan`, async at end | ⬜ |
| Early exit crawl | ✅ `shouldEarlyExitCrawl`, Vitest | ⬜ |
| Real progress + stop scan | ✅ `scan-progress`, `_scanAborted` | ⬜ |
| Phone LPN + extensions + fax | ✅ `extractor.test.js` 144 tests | ⬜ |
| Email entity/split/priority | ✅ `phase6-accuracy`, extractor | ⬜ |
| Social canonical + share exclude | ✅ `isSocialShareIntentUrl`, g.page | ⬜ |
| Tab fallback 403 | ✅ `fetch-guard.js`, background | ⬜ |
| Contact page only rescan | ✅ `scan-contact-urls.js` | ⬜ |
| Faza 0 regresie | ✅ manifest, bundle, quota code intact | ⬜ |

## Rezultat

| Data | Tester | build | test | lint | Static | Manual Chrome |
|------|--------|-------|------|------|--------|---------------|
| 2026-05-27 | agent | PASS | PASS (258) | PASS | PASS | ⬜ recommended once |

> **Quick manual run (~10 min):** Reload extensie → Scan Page (current + smart) → Stop mid-crawl → Deep scan ON → Export CSV → History. Inspect console on side panel + service worker.
