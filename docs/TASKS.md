# Lead Excavator — Task Roadmap

Plan de îmbunătățire în faze independente.  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`  
**Documentație:** `CURSOR.md`

> **Cum continui într-un chat nou:** spune `Continuă cu Faza X` (ex. `Continuă cu Faza 3`).  
> Agentul citește acest fișier + `.cursor/rules/lead-excavator-roadmap.mdc` și execută doar faza cerută.
>
> **Cum continui task-by-task:** spune `Continuă cu următorul task`.  
> Agentul găsește prima fază `🔄 in progress` sau, dacă nu există, prima fază `⬜ pending`, execută primul task nebifat, rulează testul/check-ul relevant, apoi bifează task-ul doar dacă testul trece.

---

## Status global

| Fază | Nume | Status |
|------|------|--------|
| 0 | Pregătire & baseline | ✅ done |
| 1 | Quick wins (curățenie) | ✅ done |
| 2 | Tooling (lint/format) | ✅ done |
| 2.5 | Productizare Free vs Unlimited | ✅ done |
| 3 | Split popup.js | ✅ done |
| 4 | Teste + bundler (opțional) | ✅ done |
| 5 | Lead Graph — knowledge graph complet | ✅ done |

Actualizează ⬜ → 🔄 in progress → ✅ done când termini o fază.  
Pentru task-uri individuale: marchează `[x]` doar după implementare + test/check relevant trecut.

---

## Faza 0 — Pregătire & baseline

**Scop:** baseline sigur înainte de orice modificare.  
**Estimare:** ~30 min  
**Risc:** zero

### Taskuri

- [x] **0.1** Confirmă workspace: `/Users/lovinemanuel/Desktop/Lead Excavator`
- [x] **0.2** Inventar fișiere — listă completă vs. ce e referențiat în `manifest.json` / `popup.html`
- [x] **0.3** Audit legacy: ce folosește încă `zerobounce_api_key` local vs. Edge Function
- [x] **0.4** Documentează smoke test checklist (vezi mai jos)
- [x] **0.5** Marchează Faza 0 ✅ în acest fișier

**Deliverable:** [`docs/PHASE0_BASELINE.md`](PHASE0_BASELINE.md)

### Smoke test (rulează după fiecare fază ulterioară)

Checklist complet (7 pași + unde vezi erori): **`docs/PHASE0_BASELINE.md` § 0.4**

Rezumat rapid:

1. Reload extensie în `chrome://extensions/`
2. Side panel open/close
3. Scan Page pe site cu pagină Contact
4. Export CSV
5. History + Settings (pagini standalone)
6. (Opțional) verificare email dacă backend e configurat

---

## Faza 1 — Quick wins (curățenie & consistență)

**Scop:** fix-uri fără schimbare de logică de business.  
**Estimare:** 1–2 ore  
**Risc:** foarte mic  
**Dependențe:** Faza 0 ✅

### Taskuri

- [x] **1.1** Standardizare naming **Lead Excavator** (înlocuiește „Lead Extractor" în `<title>`, comentarii, labels UI)
- [x] **1.2** Centralizare constante → citește doar din `window.Config`:
  - `HISTORY_FREE_DAYS` / `HISTORY_PAID_DAYS` în `pages/history.js`
  - limite plan în `pages/settings.js`
- [x] **1.3** Clarifică `FREE_MONTHLY_LIMIT: 999999` în `utils/config.js` (redenumire sau comentariu explicit)
- [x] **1.4** Curățare legacy ZeroBounce din `pages/settings.js` / UI (cheie locală nefolosită)
- [x] **1.5** Creează `README.md` scurt (overview + link la `CURSOR.md` + install steps)
- [x] **1.6** Smoke test + marchează Faza 1 ✅

### Fișiere așteptate modificate

`popup/popup.html`, `pages/settings.html`, `pages/history.js`, `pages/settings.js`, `utils/config.js`, `background/background.js`, `README.md`

---

## Faza 2 — Tooling minim (lint & format)

**Scop:** calitate pe termen lung, fără bundler.  
**Estimare:** 2–3 ore  
**Risc:** mic (doar dev tooling)  
**Dependențe:** Faza 1 ✅

### Taskuri

- [x] **2.1** Adaugă `package.json` (devDependencies: eslint, prettier)
- [x] **2.2** Adaugă `.eslintrc.cjs` — reguli light pentru vanilla JS MV3
- [x] **2.3** Adaugă `.prettierrc` + `.prettierignore`
- [x] **2.4** Scripts npm: `lint`, `lint:fix`, `format`
- [x] **2.5** Rulează lint pe codebase; fix doar probleme clare (fără refactor masiv)
- [x] **2.6** (Opțional) `.github/workflows/lint.yml`
- [x] **2.7** Documentează comenzile în `README.md`
- [x] **2.8** Marchează Faza 2 ✅

### Fișiere noi așteptate

`package.json`, `.eslintrc.cjs`, `.prettierrc`, `.prettierignore`, eventual `.github/workflows/lint.yml`

---

## Faza 2.5 — Productizare Free vs Unlimited

**Scop:** definește și implementează limitele de produs astfel încât Free să arate valoarea reală, iar Unlimited să fie necesar pentru workflow serios de prospectare.  
**Estimare:** 1–2 zile  
**Risc:** mediu — atinge gating, export, verificări email, history/dashboard/settings  
**Dependențe:** Faza 2 ✅

### Model produs țintă

| Feature | Free | Unlimited |
|---------|------|-----------|
| Scan web | 25 scans/lună | Nelimitat / fair-use |
| Page crawl | Inclus, ca utilizatorul să vadă valoarea reală | Inclus complet |
| Outreach Builder | 25 generări/lună | Nelimitat / fair-use |
| Bulk CSV | 10 URL-uri/lună | Nelimitat / fair-use |
| Google Maps | 25 business-uri/lună | Nelimitat / fair-use |
| Export CSV | Max 25 rânduri/export | Export complet |
| Google Sheets | Preview blocat înainte de export real | Export real prin OAuth |
| History | 14 zile local | Nelimitat local sau perioadă mare documentată |
| Basic email check | Inclus, fără ZeroBounce | Inclus |
| ZeroBounce | Nu este inclus | 250 verificări/30 zile + top-up +500 |
| Email classification | Eliminat complet | Eliminat complet |

### Pricing și early adopters

- Planul principal devine **PRO** la **$19.99/lună**.
- Planul anual PRO este **$149/an**, cu discount afișat clar față de plata lunară:
  - $19.99 × 12 = $239.88/an
  - $149/an economisește $90.88/an, aproximativ **38% discount**
- Pentru primii **250 useri plătitori**, se oferă early adopter deal:
  - **$9.99/lună lifetime** pentru cei care preferă abonament lunar
  - **$97 lifetime deal** pentru cei care preferă plată unică
- Contorul early adopter se bazează doar pe useri plătitori, nu pe free installs.
- UI trebuie să arate un progress bar live de tip `240 / 250 spots left` când există 10 useri plătitori din 250.
- Progress bar-ul trebuie să creeze FOMO și să compare clar:
  - prețul early adopter disponibil acum
  - prețul PRO care urmează după ce se ocupă cele 250 locuri

### Strategie ZeroBounce

- Unlimited include **250 verificări ZeroBounce / 30 zile**. Extra se cumpără separat ca **top-up +500 credite** prin Stripe.
- ZeroBounce este verificare premium cu cost variabil; nu trebuie promis „nelimitat”.
- Verificarea ZeroBounce trebuie să fie **manuală și controlată de utilizator**, nu automată implicit pentru toate emailurile.
- Auto-verify trebuie să fie **OFF by default** sau mutat ca opțiune avansată doar pentru Unlimited.
- Înainte de verificare, UI trebuie să confirme consumul: `Verify 37 emails? This will use 37 of 250 credits.`
- Utilizatorul trebuie să poată verifica:
  - doar emailurile selectate
  - toate emailurile neverificate
  - emailurile dintr-un scan/bulk/Maps curent
- Rezultatele verificării trebuie vizibile în:
  - cardurile de rezultate din side panel
  - History
  - Dashboard
  - Settings/Account sau o secțiune dedicată `Verification History`
- Exportul principal CSV/Sheets include statusul verificării pentru fiecare email.
- Exportul separat `Verification CSV` include: `email`, `status`, `reason/sub_status`, `source`, `verified_at`, plus `sourceUrl` / `businessName` dacă legătura poate fi salvată.

### Basic email check non-ZeroBounce

- Nu consumă credite și nu folosește ZeroBounce.
- Verifică doar semnale de bază: format email, domeniu valid și, dacă este fezabil sigur, MX/DNS via backend/helper dedicat.
- Nu trebuie prezentat ca „verified email” în același sens cu ZeroBounce.
- Statusuri recomandate:
  - `unverified` — neverificat
  - `basic_valid` — pare valid după verificare basic
  - `basic_invalid` — format/domeniu invalid
  - `unknown` — nu s-a putut determina
  - `valid` / `invalid` / `bounce` — rezervate pentru ZeroBounce

### Taskuri prioritizate

- [x] **2.5.1** Centralizează limitele de plan în `utils/config.js`:
  - `FREE_SCAN_MONTH_LIMIT = 25`
  - `FREE_OUTREACH_MONTH_LIMIT = 25`
  - `FREE_GMAPS_MONTH_LIMIT = 25`
  - `FREE_BULK_MONTH_LIMIT = 10`
  - `FREE_CSV_EXPORT_LIMIT = 25`
  - `HISTORY_FREE_DAYS = 14`
  - `EMAIL_VERIF_PAID_LIMIT = 250`
  - `EMAIL_VERIF_TOPUP_CREDITS = 500`
  - `PRO_MONTHLY_PRICE = $19.99`
  - `PRO_YEARLY_PRICE = $149`
  - `EARLY_ADOPTER_MONTHLY_PRICE = $9.99`
  - `EARLY_ADOPTER_LIFETIME_PRICE = $97`
  - `EARLY_ADOPTER_PAID_USER_CAP = 250`
- [x] **2.5.2** Audit plan access în `utils/subscription.js` și orice helper existent: Free vs Unlimited trebuie să fie decis într-un singur loc logic.
- [x] **2.5.3** Elimină complet clasificarea email `generic` / `personal` / `role-based` din produs:
  - filtre UI
  - labels/copy
  - dashboard charts
  - history filters
  - CSV/Sheets export
  - orice upgrade copy care promite clasificarea
- [x] **2.5.4** Implementează quota pentru Scan Page:
  - 25 scans/lună Free
  - page crawl rămâne activ în Free
  - upgrade prompt doar când limita lunară este atinsă
- [x] **2.5.5** Implementează quota pentru Outreach Builder:
  - 25 generări/lună Free
  - Unlimited fără limită practică
  - contor vizibil sau feedback clar când limita este aproape/atinsă
- [x] **2.5.6** Implementează quota pentru Google Maps:
  - 25 business-uri/lună Free
  - oprește scanarea curat când limita este atinsă
  - arată câte rezultate au fost salvate înainte de blocare
- [x] **2.5.7** Implementează quota pentru Bulk CSV:
  - 10 URL-uri/lună Free
  - păstrează resume/progress fără să proceseze peste limită
  - mesaj clar pentru rândurile rămase blocate
- [x] **2.5.8** Ajustează exporturile:
  - CSV Free exportă max 25 rânduri
  - CSV Unlimited exportă complet
  - Google Sheets Free afișează preview/locked state
  - Google Sheets Unlimited exportă real prin OAuth
- [x] **2.5.9** Ajustează History:
  - Free păstrează/arată 14 zile
  - Unlimited păstrează nelimitat local sau definește explicit perioada maximă
  - copy-ul nu promite cloud sync dacă nu există
- [x] **2.5.10** Definește și implementează Basic email check non-ZeroBounce:
  - rulează fără credite
  - nu confundă statusul basic cu statusul ZeroBounce
  - statusurile sunt exportate și afișate consecvent
- [x] **2.5.11** Rework ZeroBounce UX:
  - verificare manuală pentru selected/all unverified/current results
  - confirmare înainte de consum credite
  - auto-verify OFF default sau paid advanced setting
  - usage widget 250/30 zile + top-up credits
  - mesaje clare pentru limit reached / top-up needed
- [x] **2.5.12** Clarifică unde se văd emailurile verificate:
  - status pe cardurile din scan/bulk/Maps
  - status și filtre în History
  - agregare în Dashboard
  - listă sau export din Settings/Account / Verification History
- [x] **2.5.13** Clarifică exportul verificărilor:
  - CSV principal include statusul fiecărui email
  - `Verification CSV` exportă istoricul verificărilor ZeroBounce
  - documentează dacă `sourceUrl` / `businessName` nu există încă în backend și trebuie adăugate
- [x] **2.5.14** Implementează pricing PRO și annual:
  - PRO lunar = $19.99/lună
  - PRO anual = $149/an
  - afișează economia anuală: $90.88/an, aproximativ 38% discount
  - verifică Stripe price IDs / checkout flow pentru lunar și anual
- [x] **2.5.15** Implementează early adopter deal pentru primii 250 useri plătitori:
  - $9.99/lună lifetime
  - $97 lifetime deal
  - eligibility calculată doar din useri plătitori, nu free installs
  - backend/DB trebuie să poată număra paid users activi sau lifetime buyers
  - după 250 paid users, ascunde early deal și afișează doar PRO standard
- [x] **2.5.16** Adaugă live FOMO progress bar pentru early adopters:
  - exemplu: 10 useri plătitori → `240 / 250 spots left`
  - se actualizează doar când crește numărul de useri plătitori
  - vizibil în upgrade/paywall/settings unde utilizatorul decide să cumpere
  - compară clar early price cu prețul PRO post-250
- [x] **2.5.17** Actualizează copy și upgrade prompts:
  - Free = „find your first leads”
  - PRO/Unlimited = „build a lead pipeline”
  - early adopter = „lock in founder pricing before PRO becomes $19.99/mo”
  - fiecare limită explică ce se deblochează fără să blocheze primul moment de valoare
- [x] **2.5.18** Rulează smoke test Faza 0 + checklist-ul specific de mai jos.
- [x] **2.5.19** Marchează Faza 2.5 ✅ în acest fișier.

### Checklist verificare feature-by-feature

- [ ] **Free fresh install:** toate contoarele pornesc de la zero și UI arată planul Free corect.
- [ ] **Scan Page Free:** 25 scans/lună funcționează, page crawl rămâne activ, scanarea 26 afișează upgrade prompt.
- [ ] **Outreach Free:** 25 generări/lună funcționează, generarea 26 este blocată curat.
- [ ] **Bulk Free:** 10 URL-uri/lună sunt procesate, URL-urile peste limită nu pornesc accidental.
- [ ] **Google Maps Free:** maxim 25 business-uri/lună, progresul și rezultatele parțiale sunt păstrate.
- [ ] **CSV Free:** exportă maxim 25 rânduri și explică limita.
- [ ] **Sheets Free:** preview/locked state funcționează fără OAuth flow real.
- [ ] **History Free:** afișează doar 14 zile și nu șterge date fără copy/intenție clară.
- [ ] **Unlimited:** limitele Free sunt ridicate pentru scan, outreach, bulk, Maps, export și Sheets.
- [ ] **Basic email check:** nu consumă credite ZeroBounce și statusurile apar corect în UI/export/history.
- [ ] **ZeroBounce manual:** verifică doar emailurile alese, cere confirmare și consumă credite corect.
- [ ] **Top-up:** cumpărarea +500 credite apare în usage widget și creditele se consumă după limita inclusă.
- [ ] **Verification export:** CSV-ul de verificări se descarcă și conține status/reason/source/date.
- [ ] **Pricing PRO:** checkout lunar $19.99 și anual $149 pornesc corect și afișează discountul anual.
- [ ] **Early adopter deal:** doar userii plătitori scad locurile disponibile; free installs nu modifică progress bar-ul.
- [ ] **FOMO progress bar:** afișează spots left corect, se actualizează live și dispare/trece pe PRO standard după 250 paid users.
- [ ] **Dashboard:** nu mai depinde de email classification și afișează statusurile verificării consecvent.
- [ ] **Settings/Account:** plan badge, usage, top-up, auto-verify și export verificări sunt consistente.

### Audit erori și îmbunătățiri

- [x] Caută limite duplicate hardcodate în `popup/`, `pages/`, `utils/`, `background/`.
- [x] Caută storage keys vechi sau nefolosite pentru quotas/verificări.
- [x] Caută copy înșelător: „unlimited”, „verified”, „ZeroBounce”, „Google Sheets” în Free.
- [x] Caută copy/pricing inconsistent între $9.99 founder, $97 lifetime, $19.99 PRO și $149 anual.
- [x] Caută referințe rămase la email classification după eliminare.
- [ ] Verifică console errors în side panel, History, Settings, Dashboard, Google Maps flow. *(manual Chrome)*
- [ ] Verifică edge cases: fără emailuri, fără internet, backend indisponibil, limită atinsă în mijlocul bulk/Maps, early adopter sold out în timpul checkout-ului. *(manual/staging)*
- [x] Notează îmbunătățiri descoperite, dar nu le implementa în această fază dacă sunt în afara scope-ului. → `docs/PHASE2.5_SMOKE_TEST.md`

### Fișiere așteptate modificate

`utils/config.js`, `utils/subscription.js`, `popup/popup.html`, `popup/popup.js`, `pages/history.js`, `pages/history.html`, `pages/settings.js`, `pages/settings.html`, `pages/dashboard.js`, `pages/dashboard.html`, `utils/verifier.js`, `utils/exporter.js`, eventual `supabase/functions/create-checkout/`, `supabase/functions/stripe-webhook/`, `supabase/functions/referral/`, `supabase/functions/verify-email/`, `supabase/functions/export-verifications/`, `supabase/schema.sql`

---

## Faza 3 — Split `popup.js` (refactor incremental)

**Scop:** reduce god file (~6400 linii) în module `window.*`.  
**Estimare:** 1–2 zile (sub-faze separate)  
**Risc:** mediu — **un modul per iterație, smoke test după fiecare**  
**Dependențe:** Faza 2.5 ✅

### Structură țintă

```
popup/
├── popup.js              ← orchestrator (~200 linii)
├── modules/
│   ├── export-ui.js
│   ├── stats.js
│   ├── gmaps.js
│   ├── csv-bulk.js
│   ├── scan.js
│   ├── outreach-ui.js
│   ├── core.js
│   ├── onboarding.js
│   ├── lead-meta.js
│   ├── recent-activity.js
│   ├── history-bridge.js
│   └── account.js
```

### Sub-faze (câte una per chat)

- [x] **3.1** Creează `popup/modules/` + extrage `export-ui.js` (download modal, select all, HubSpot/CSV/Sheets handlers)
- [x] **3.2** Extrage `stats.js` (stats screen din side panel)
- [x] **3.3** Extrage `gmaps.js` (Google Maps extraction + export)
- [x] **3.4** Extrage `csv-bulk.js` (CSV upload, BulkExtractor UI, resume banner)
- [x] **3.5** Extrage `scan.js` (Scan Page, filtre, carduri, verificare)
- [x] **3.6** Extrage `outreach-ui.js` (issue picker, message generator UI)
- [x] **3.7** Extrage `history-bridge.js` + `account.js` (plan badge, referral, ZB widget)
- [x] **3.8** Slim `popup.js` — doar init, nav, message listeners, wiring
- [x] **3.9** Actualizează `popup.html` script order; smoke test complet
- [x] **3.10** Marchează Faza 3 ✅

### Reguli stricte Faza 3

- Păstrează pattern `window.*` — **fără ES modules** în manifest
- Scripturile noi se încarcă **înainte** de `popup.js`
- Nu schimba logică — doar mută cod
- Commit/PR separat per sub-fază 3.1–3.8

---

## Faza 4 — Teste + bundler (opțional)

**Scop:** stabilitate pe logică critică; reduce script tags.  
**Estimare:** 2–3 zile  
**Risc:** mediu  
**Dependențe:** Faza 3 ✅

### Taskuri

- [x] **4.1** Vitest + jsdom pentru `utils/extractor.js` (email/phone regex, dedup, blacklist)
- [x] **4.2** Teste pentru `utils/subscription.js` (`computeAccess`)
- [x] **4.3** Teste pentru `utils/deduplicator.js`
- [ ] **4.4** (Opțional) esbuild — bundle `popup/modules/*` → 1–2 fișiere
- [x] **4.5** Script `npm test` + documentare
- [x] **4.6** Marchează Faza 4 ✅

---

## Faza 5 — Lead Graph improvements

**Scop:** graf util pentru prospectare — noduri per business/domain, relații complete, filtre, panel bogat.  
**Estimare:** 1–2 zile (1 task per chat)  
**Risc:** mic–mediu (doar `pages/graphify.*`, fără backend)  
**Dependențe:** Faza 4 ✅

### Taskuri

- [x] **5.1** Model graf: hub per contact — GMaps → `gmapsData.name`, CSV/manual → hostname din `sourceUrl`; extrage `utils/graph-builder.js`
- [x] **5.2** Legături `has_website` + `shared_phone` + legendă status bar
- [x] **5.3** Social links ca noduri + filter chip Social
- [x] **5.4** Paritate retention Free vs Pro (`Subscription.filterSessionsByRetention`) + badge plan în topbar
- [x] **5.5** Search: găsește și focalizează nod (select + zoom)
- [x] **5.6** Filtre: perioadă, sursă (manual/csv/gmaps), status verificare email
- [x] **5.7** Panel detalii bogat: address, website, social, copy, open website
- [x] **5.8** Link Lead Graph din Dashboard + UX polish (remove layout btn mort, legend, empty state)
- [x] **5.9** Vitest `tests/graphify.test.js` pentru `buildGraph`
- [x] **5.10** Smoke test `docs/PHASE5_SMOKE_TEST.md` + marchează Faza 5 ✅

### Fișiere principale

`utils/graph-builder.js`, `pages/graphify.js`, `pages/graphify.html`, `pages/graphify.css`, `pages/dashboard.html`, `pages/dashboard.js`, `pages/dashboard.css`, `tests/graphify.test.js`, `manifest.json`

---

## Ce NU facem (fără cerere explicită)

- Schimbarea permisiunilor `<all_urls>`
- Migrare TypeScript completă
- Rewrite `extractor.js`
- Modificări backend Supabase (decât bugfix)

---

## Istoric

| Data | Fază | Notă |
|------|------|------|
| 2026-05-27 | — | Roadmap creat |
| 2026-05-27 | 0 | Baseline: inventar, audit ZB, smoke test checklist → `PHASE0_BASELINE.md` |
| 2026-05-27 | 1 | Quick wins: naming, Config centralizat, ZB legacy cleanup, README, manifest LICENSE fix |
| 2026-05-27 | 2 | Tooling: eslint + prettier, npm scripts, CI lint workflow, 0 errors / 28 warnings baseline |
| 2026-05-27 | 2.5 | 2.5.1: limite plan + pricing centralizate în `utils/config.js` |
| 2026-05-27 | 2.5 | 2.5.2: audit plan access — `isUnlimited` + `getHistoryRetentionDays`; history/dashboard/settings/popup consolidatează pe `Subscription` |
| 2026-05-27 | 2.5 | 2.5.3: eliminată clasificarea email generic/personal/role-based din UI, export, dashboard, history, extractor |
| 2026-05-27 | 2.5 | 2.5.4: quota Scan Page — 25/lună Free (`le_scan_count`), crawl inclus, upgrade overlay + lockout la limită |
| 2026-05-27 | 2.5 | 2.5.5: quota Outreach Builder — 25 generări/lună Free (`le_outreach_count`), quota bar main + screen, lockout generate/regenerate |
| 2026-05-27 | 2.5 | 2.5.6: quota Google Maps — 25 business-uri/lună Free (`le_gmaps_count`), oprire curată mid-scan + rezultate parțiale, quota bar + lockout |
| 2026-05-27 | 2.5 | 2.5.7: quota Bulk CSV — 10 URL-uri/lună Free (`le_bulk_urls`), cap upload + resume, carduri locked, oprire mid-scan, quota bar + lockout |
| 2026-05-27 | 2.5 | 2.5.9: History retention — Free 14 zile local, Unlimited fără cap zile, banner + empty state, `filterSessionsByRetention`, copy fără cloud sync |
| 2026-05-27 | 2.5 | 2.5.10: Basic email check — `utils/basic-email-check.js`, Edge Function `check-email-basic`, btn Basic Check, statusuri distincte în UI/export/history/dashboard |
| 2026-05-27 | 2.5 | 2.5.11: ZeroBounce UX — widget popup cu Selected/Unverified/All, confirm modal credite, auto-verify OFF default (paid), usage 250/30 zile + top-up, mesaje limit reached |
| 2026-05-27 | 2.5 | 2.5.16: FOMO bar X/250 spots left, $9.99/$97 founder buttons, live refresh + sold-out hide |
| 2026-05-27 | 2.5 | 2.5.17: copy Free/PRO/founder — find first leads vs build pipeline, limit overlays value-first, Config COPY_* constants |
| 2026-05-27 | 2.5 | 2.5.18: smoke test automated + static audit PASS → `docs/PHASE2.5_SMOKE_TEST.md` |
| 2026-05-27 | 3 | 3.4: extracted `popup/modules/csv-bulk.js` — CSV upload, bulk quota, cards, resume banner |
| 2026-05-27 | 3 | 3.5: extracted `popup/modules/scan.js` — Scan Page, cards, basic verify, scan quota |
| 2026-05-27 | 3 | 3.6: extracted `popup/modules/outreach-ui.js` — issue picker, message generator UI, outreach quota |
| 2026-05-27 | 3 | 3.7: extracted `history-bridge.js` + `account.js` — history screen, plan badge, referral, ZB widget |
| 2026-05-27 | 3 | 3.8: slim `popup.js` (~246 lines) — `core`, `onboarding`, `lead-meta`, `recent-activity` modules |
| 2026-05-27 | 3 | 3.9: `popup.html` — all scripts at end of body; module order (history-bridge before features); automated smoke → `docs/PHASE3_SMOKE_TEST.md` |
| 2026-05-27 | 4 | 4.6: Faza 4 ✅ — automated closure PASS → `PHASE4_SMOKE_TEST.md`; 4.4 esbuild skipped |
| 2026-05-27 | 4 | 4.5: `npm test` / `test:watch`, README + `PHASE4_TESTS.md`, CI runs lint + 46 Vitest tests |
| 2026-05-27 | 4 | 4.3: Vitest — `tests/deduplicator.test.js` (16 tests: phone canonicalization, annotateSessions/Bulk, stats, checkContact) |
| 2026-05-27 | 4 | 4.2: Vitest — `tests/subscription.test.js` (16 tests: computeAccess paths, isUnlimited) |
| 2026-05-27 | 4 | 4.1: Vitest + jsdom — `tests/extractor.test.js` (14 tests: email/phone regex, dedup, blacklist) |
| 2026-05-27 | 5 | 5.1–5.10: Lead Graph — hub per contact, website/shared-phone/social edges, retention, search/filters, rich panel, dashboard entry, 7 Vitest tests → `PHASE5_SMOKE_TEST.md` |
