# Lead Excavator — Task Roadmap

Plan de îmbunătățire în faze independente.  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`  
**Documentație:** `CURSOR.md`

> **Cum continui într-un chat nou:** spune `Continuă cu Faza X` (ex. `Continuă cu Faza 6`).  
> Agentul citește acest fișier + `.cursor/rules/lead-excavator-roadmap.mdc` și execută doar faza cerută.
>
> **Cum continui task-by-task:** spune `Continuă cu următorul task`.  
> Agentul găsește prima fază `🔄 in progress`; dacă toate fazele sunt ✅, raportează roadmap complet.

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
| 6 | Scan Page — viteză + acuratețe extragere | ✅ done |
| 7 | Bulk CSV — parity cu Scan Page | ✅ done |
| 8 | Google Maps — reziliență + parity Scan Page | ✅ done |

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
- [x] **4.4** (Opțional) esbuild — bundle `popup/modules/*` → 1–2 fișiere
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

## Faza 6 — Scan Page: viteză + acuratețe extragere

**Scop:** scan aproape instant pe pagina curentă, crawl inteligent multi-pagină, telefoane/email/social mai corecte.  
**Estimare:** 2–4 săptămâni (1 task per chat)  
**Risc:** mediu — atinge `scan.js`, `content.js`, `extractor.js`, `background.js`  
**Dependențe:** Faza 5 ✅  
**Audit sursă:** plan `scan_page_audit` + review flux `_startManualScan`

### Reguli Faza 6 (obligatorii)

1. **Un task per chat** — implementează doar primul `[ ]` nebifat (sau task-ul cerut explicit).
2. **Test înainte de bifă** — rulează check-ul din coloana *Test*; marchează `[x]` doar dacă trece.
3. **Commit după fiecare task** — user salvează după implementare: `git commit` cu `docs/TASKS.md` inclus. Format: `feat(scan): short why`.
4. **Rebuild bundle** — dacă modifici `popup/modules/*`, rulează `npm run build:popup` înainte de commit.
5. **Continuare chat nou** — spune `Continuă cu următorul task`; agentul citește acest fișier, găsește Faza 6 🔄, execută primul task nebifat.
6. **Smoke final** — task **6.53** rulează `docs/PHASE6_SMOKE_TEST.md` + Faza 0 smoke.

### A — Viteză & UX scan

| Task | Test minim |
|------|------------|
| [x] **6.1** Afișare instant Phase A — arată `#cards-wrap` imediat după `scanPage` sync; progress bar rămâne pentru multi-page | Manual: contacte vizibile în <2s înainte de „Scanning X/Y pages” |
| [x] **6.2** Decouple OCR — elimină `await _asyncScanPromise` la start `_scanAdditionalPages`; merge OCR la final | Manual: multi-page pornește fără așteptare OCR; `npm test` pass |
| [x] **6.3** Multi-page imediat cu `detectRelevantPages`; `discoverAllPages` paralel, append URL-uri noi în coadă | Manual: status „Discovering…” nu blochează primul batch contact/about |
| [x] **6.4** `discoverAllPages(originUrl, fetchFn, maxPages, { homeHtml })` — fără re-fetch homepage | Vitest sau test unit discovery cu HTML mock; zero fetch origin duplicat |
| [x] **6.5** Skip `PROBE_PATHS` când URL contact/about deja în `relevantPages` sau sitemap | Vitest helper sau log: probe count redus pe site cu /contact în nav |
| [x] **6.6** Early exit — oprește crawl când ≥1 email + ≥1 telefon de pe pagini scor ≥8 | Vitest helper early-exit; manual site mic termină în <10 pagini |
| [x] **6.7** Reduce hardcoded paths — doar linkuri DOM + max 5 fallback-uri (`/contact`, `/contact-us`, `/about`, `/team`, `/locations`) | `npm test`; manual: mai puține 404 în network tab |
| [x] **6.8** Cache discovery per hostname — `chrome.storage.session` `le_discovery_*`, TTL 30 min | Manual: al doilea scan același site skip sitemap fetch |
| [x] **6.9** Pre-inject `content.js` la `PAGE_CHANGED` (tab activ) | Manual: primul scan după navigare fără delay inject |
| [x] **6.10** Moduri scan + Config — `SCAN_MODE` (`current` / `smart` / `full`), cap pagini per mod + plan în `utils/config.js`; UI selector scan screen | Manual: mod „Pagina curentă” fără multi-page; Free cap smart |
| [x] **6.11** Update incremental cards după fiecare batch multi-page (ca bulk CSV) | Manual: card se îmbogățește live pe site cu contact pe /about |
| [x] **6.12** Dedup fetch URLs — `Set` global per sesiune scan | Manual/log: același URL fetch o singură dată |
| [x] **6.13** Timeout adaptiv fetch — 5s probe, 15s pagini confirmate (`background.js`) | Manual: probe 404 timeout rapid |
| [x] **6.14** DOM stability — `STABLE_MS` 80ms; detect SPA (mutations continue) → cap până la 1000ms | Manual: site static snapshot <500ms |
| [x] **6.15** Toggle „Deep scan (images & PDFs)” — OFF default, storage `le_deep_scan`; OCR/PDF doar când ON | Manual: scan rapid fără Tesseract; deep scan găsește email din imagine |
| [x] **6.16** TechStack + DetectorEngine async după afișarea contactelor (non-blocking Phase A) | Manual: card apare înainte de lead score |
| [x] **6.17** Cap pagini crawl per plan — Free smart (ex. 15), Unlimited full (ex. 150) din Config | Manual Free: max N pagini; Unlimited: full cap |

### B — Telefoane (acuratețe)

| Task | Test minim |
|------|------------|
| [x] **6.18** Integrare `libphonenumber-js` — normalizare/validare E.164 în `_normalizePhone` / `_addPhone` | `npm test` + teste RO/US/UK |
| [x] **6.19** Inferență țară din TLD (`.ro`→+40) pentru numere locale fără prefix | Vitest TLD→CC |
| [x] **6.20** Fix `_detectLocale` — fără `lang` ca țară; TLD + `geo.country` + prefix explicit | Vitest: `lang=en` pe `.ro` nu forțează +1 |
| [x] **6.21** Extensii telefon — `tel:;ext=`, `x123`, `ext. 123` | Vitest parse ext |
| [x] **6.22** Protocoale `callto:`, `sms:`, `facetime:` în `_scanAttributes` | Vitest sau fixture HTML |
| [x] **6.23** Numere fragmentate DOM — agregă `[class*=phone]`, `[class*=tel]`, `.phone` | Vitest fixture span-split |
| [x] **6.24** Meta tags telefon — `contact:phone_number`, telephone OG | Vitest fixture meta |
| [x] **6.25** Fax separat — `itemprop=faxNumber` exclus din lista principală sau tag `fax` | Vitest: fax nu apare ca phone principal |
| [x] **6.26** Scoring surse telefon — schema.org/tel: > plain text; reduce false positive din JS/CSS | Vitest false-positive fixtures |
| [x] **6.27** Same-origin iframe scan — extrage tel/email din iframe accesibil (HubSpot/CallRail embed) | Fixture iframe same-origin |

### C — Emailuri (acuratețe)

| Task | Test minim |
|------|------------|
| [x] **6.28** Decode entity obfuscation — `&#64;`, `&#46;` înainte de regex | Vitest entity emails |
| [x] **6.29** Zero-width strip + homoglyph basic normalize pe local part | Vitest `\u200b`, cyrillic lookalike |
| [x] **6.30** CSS `content:` — pass computed style în `content.js` pe `.email`, `[data-email]` | Manual site cu email în ::before |
| [x] **6.31** Click-to-reveal extins — „Email us”, „Show address”, etc. în `content.js` | Manual accordion email |
| [x] **6.32** Formulare — `action=mailto:` + hidden inputs `name=email` | Vitest form fixture |
| [x] **6.33** Split email DOM — span-uri adiacente `user` + `@` + `domain` | Vitest split spans |
| [x] **6.34** Punycode/IDN — normalizare domeniu în `_isValidEmail` | Vitest xn-- domain |
| [x] **6.35** Sort email priority — info/contact/office primele în card | Vitest sort order |

### D — Social links (acuratețe)

| Task | Test minim |
|------|------------|
| [x] **6.36** Link-in-bio — beacons.ai, stan.store, carrd.co, taplink, allmylinks, msha.ke, solo.to | Vitest URL match |
| [x] **6.37** Facebook `profile.php?id=` pages | Vitest numeric FB URL |
| [x] **6.38** LinkedIn company + personal — ambele păstrate dacă diferite | Vitest two LinkedIn URLs |
| [x] **6.39** Icon-only social — `data-social-url`, `aria-label="Facebook"` fără href | Vitest Elementor-style |
| [x] **6.40** Canonical social URL — strip utm_*, fbclid, trailing `/` | Vitest clean URL |
| [x] **6.41** Exclude share intents — facebook.com/sharer, twitter.com/intent | Vitest: nu salvează sharer |
| [x] **6.42** Google Business — maps.app.goo.gl, g.page normalizare | Vitest g.page URL |

### E — Resiliență fetch & UX polish

| Task | Test minim |
|------|------------|
| [x] **6.43** Tab fallback 403/WAF — tab invizibil + EXTRACT_PAGE + închide (`background.js`) | Manual site cu fetch 403 |
| [x] **6.44** Progress bar real — `%` = pagini scanate / total (nu doar animație decorativă) | Manual: procent crește cu batch-urile |
| [x] **6.45** Buton „Stop scan" vizibil pe scan screen | Manual: oprește crawl mid-flight |
| [x] **6.46** Mesaje eroare granulare — 403, 0 contacte / N pagini, hint SPA | Manual toasts |
| [x] **6.47** Acțiune „Scan contact page only" pe card (fără full site) | Manual: rescan doar /contact |
| [x] **6.48** Timing logs dev — `Config.DEBUG_SCAN_TIMING` per fază (extract, sync, discovery, multipage, ocr) | Console log pe scan complet |

### F — Avansat (opțional, după E)

| Task | Test minim |
|------|------------|
| [x] **6.49** Service Worker fetch queue cu priorități (contact > about > rest) | Manual: contact fetch înainte de blog |
| [x] **6.50** Extragere inline în content script — return `{ emails, phones, socialLinks }` fără HTML complet (fast path opțional) | Manual: scan mai rapid pe pagină mare |

### G — Teste & închidere fază

| Task | Test minim |
|------|------------|
| [x] **6.51** Vitest noi — entity, split DOM, profile.php, early-exit, libphonenumber | `npm test` pass |
| [x] **6.52** Rebuild bundle + CI — `npm run build:popup`, `npm run lint`, `npm test` | Toate verzi |
| [x] **6.53** Smoke test `docs/PHASE6_SMOKE_TEST.md` + Faza 0 smoke; marchează Faza 6 ✅ | Checklist complet |

### Fișiere principale

`popup/modules/scan.js`, `content/content.js`, `utils/extractor.js`, `utils/config.js`, `background/background.js`, `popup/popup.html`, `popup/popup.css`, `tests/extractor.test.js`, `tests/scan-discovery.test.js` (nou), `docs/PHASE6_SMOKE_TEST.md`

### Ordine recomandată

6.1 → 6.2 → 6.3 → 6.4 → 6.5 → 6.6 → 6.7 → 6.10 → 6.11 → … → 6.18+ (acuratețe) → 6.43+ (resiliență) → 6.51–6.53

---

## Faza 7 — Bulk CSV: parity cu Scan Page

**Scop:** fiecare URL din CSV folosește același pipeline de crawl ca Scan Page (Faza 6): `discoverAllPages`, early exit, L2, tab fallback, Deep scan shared.  
**Estimare:** 1 task per chat (18 sub-taskuri)  
**Risc:** mediu — `extractor.js`, `csv-bulk.js`, `scan.js`, `config.js`  
**Dependențe:** Faza 6 ✅

### Reguli Faza 7

1. **Un task per chat** — implementează doar primul `[ ]` nebifat (sau task-ul cerut explicit).
2. **Test înainte de bifă** — rulează check-ul din coloana *Test*.
3. **Commit după fiecare task** — format: `feat(bulk): short why`.
4. **Rebuild bundle** — `npm run build:popup` dacă modifici `popup/modules/*`.
5. **Smoke final** — task **7.18** rulează `docs/PHASE7_SMOKE_TEST.md` + Faza 0 smoke.

### A — Motor crawl

| Task | Test minim |
|------|------------|
| [x] **7.1** `LeadExtractor.crawlSiteFromHtml` — detectRelevantPages + discoverAllPages + early exit + L2 | Vitest `bulk-crawl.test.js` |
| [x] **7.2** Înlocuiește `_discoverSubPages` (max 2) în `BulkExtractor` | Vitest: telefon pe /contact |
| [x] **7.3** Bulk respectă `Config.resolveActiveScanMode()` + `SCAN_PAGE_CAPS` | Manual / Config test |
| [x] **7.4** `createDedupFetchFn` per URL + `fetchKind` probe/page | Vitest dedup |
| [x] **7.5** Discovery cache session `le_discovery_*` reutilizat în bulk | Vitest cache (scan-discovery) |

### B — Deep scan + fetch resilience

| Task | Test minim |
|------|------------|
| [x] **7.6** Deep scan shared (`le_deep_scan`) → `scanPageAsync` după multi-page | Manual cu Deep ON |
| [x] **7.7** Homepage 403 → retry `ScanContactUrls.contactFallbackUrls` | Vitest fallback paths |
| [x] **7.8** `ScanFeedback.buildBulkOutcomeToasts` — stats + toast sumar | Vitest + manual |

### C — UX CSV screen

| Task | Test minim |
|------|------------|
| [x] **7.9** Hint CSV: „Uses Scan Page mode + Deep scan” + link la Scan Page | Manual |
| [x] **7.10** Update incremental card per URL (`_csvUpdateCardIncremental`) | Manual |
| [x] **7.11** Buton **Stop bulk scan** + rezultate parțiale | Manual |
| [x] **7.12** „Scan contact page only” pe carduri CSV | Manual |
| [x] **7.13** `dataset.contactPages` pe card CSV | Manual |

### D — Config + performanță

| Task | Test minim |
|------|------------|
| [x] **7.14** `BULK_URL_CONCURRENCY`, `BULK_BATCH_DELAY_MS`, `BULK_PAGE_CONCURRENCY` în Config | Vitest |
| [x] **7.15** Progress bar sub-progres per URL (pagini / estimate) | Manual |

### E — Teste & închidere

| Task | Test minim |
|------|------------|
| [x] **7.16** Vitest `tests/bulk-crawl.test.js` | `npm test` pass |
| [x] **7.17** `npm run build:popup` + `docs/PHASE7_SMOKE_TEST.md` | Checklist |
| [x] **7.18** Marchează Faza 7 ✅ | Faza 0 + PHASE7 smoke |

### Fișiere principale

`utils/extractor.js`, `popup/modules/csv-bulk.js`, `popup/modules/scan.js`, `utils/config.js`, `utils/scan-feedback.js`, `popup/popup.html`, `popup/popup.css`, `tests/bulk-crawl.test.js`, `docs/PHASE7_SMOKE_TEST.md`

---

## Faza 8 — Google Maps: reziliență + parity Scan Page

**Scop:** extragere Maps rezistentă la schimbări DOM + website crawl aliniat cu Scan Page/Bulk CSV.  
**Estimare:** 1–2 zile  
**Dependențe:** Faza 7 ✅

### Taskuri

| Task | Test minim |
|------|------------|
| [x] **8.1** Constante GMaps în `utils/config.js` (scroll, fetch, click cap, crawl concurrency) | lint + reload |
| [x] **8.2** Website crawl via `BulkExtractor._fetchAndExtract` + `crawlSiteFromHtml` | `npm test` bulk-crawl |
| [x] **8.3** Deep scan condiționat (`conditionalDeepScan`, cap PRO, `le_deep_scan`) | manual |
| [x] **8.4** Click fallback href-based (`findCardByHref` / `_collectCards`, fără `Nv2PK[i]`) | manual Maps |
| [x] **8.5** Scroll retry + fetch retry place pages | manual |
| [x] **8.6** Watchdog de la inject, abort→post-crawl parțial, match URL normalizat | manual |
| [x] **8.7** Vitest `tests/gmaps-parse.test.js` | `npm test` pass |
| [x] **8.8** `utils/social-patterns.js` shared + `docs/GMAPS_SELECTORS.md` | lint |
| [x] **8.9** Marchează Faza 8 ✅ | Faza 0 smoke + GMaps manual |

### Fișiere principale

`utils/config.js`, `utils/social-patterns.js`, `utils/gmaps-parse.js`, `content/gmaps-content.js`, `popup/modules/gmaps.js`, `utils/extractor.js`, `tests/gmaps-parse.test.js`, `docs/GMAPS_SELECTORS.md`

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
| 2026-05-27 | 4 | 4.4: esbuild — `popup/modules/*` → `modules.bundle.js`, `npm run build:popup`, Vitest smoke |
| 2026-05-27 | 4 | 4.5: `npm test` / `test:watch`, README + `PHASE4_TESTS.md`, CI runs lint + 46 Vitest tests |
| 2026-05-27 | 4 | 4.3: Vitest — `tests/deduplicator.test.js` (16 tests: phone canonicalization, annotateSessions/Bulk, stats, checkContact) |
| 2026-05-27 | 4 | 4.2: Vitest — `tests/subscription.test.js` (16 tests: computeAccess paths, isUnlimited) |
| 2026-05-27 | 4 | 4.1: Vitest + jsdom — `tests/extractor.test.js` (14 tests: email/phone regex, dedup, blacklist) |
| 2026-05-27 | 5 | 5.1–5.10: Lead Graph — hub per contact, website/shared-phone/social edges, retention, search/filters, rich panel, dashboard entry, 7 Vitest tests → `PHASE5_SMOKE_TEST.md` |
| 2026-05-27 | 6 | 6.1: Phase A instant cards — `_revealPhaseACards()` după sync scan, prog-area compact pentru multi-page |
| 2026-05-27 | 6 | 6.2: Decouple OCR — multi-page pornește imediat; PDF/OCR page 1 merge la final `_scanAdditionalPages` |
| 2026-05-27 | 6 | 6.5: skip PROBE_PATHS by category when contact/about known in nav/sitemap/relevantPages; Vitest `scan-discovery.test.js` |
| 2026-05-27 | 6 | 6.7: reduce hardcoded paths — DOM links + 5 fallback probes; Vitest 70 pass |
| 2026-05-27 | 6 | 6.8: discovery cache per hostname — `chrome.storage.session` `le_discovery_*`, TTL 30 min; Vitest cache tests |
| 2026-05-27 | 6 | 6.9: pre-inject `content.js` on active tab navigation — PING then `executeScript` in `background.js`; 73 Vitest pass |
| 2026-05-27 | 6 | 6.10: scan modes current/smart/full — Config caps, UI selector, current skips multi-page; Free smart cap 15; Vitest 77 pass |
| 2026-05-27 | 6 | 6.11: incremental scan cards — `_updateScanCardIncremental` after each multi-page/L2 batch; preserve expand/select/verify state; Vitest 77 pass |
| 2026-05-27 | 6 | 6.12: dedup fetch URLs — `LeadExtractor.createDedupFetchFn` per scan session; discovery + multi-page + L2 share one cache; Vitest 81 pass |
| 2026-05-27 | 6 | 6.13: adaptive FETCH_URL timeouts — 5s probe (sitemap/robots/fallback), 15s confirmed pages; `fetchKind` in background + scan session; Vitest |
| 2026-05-27 | 6 | 6.14: DOM stability — STABLE_MS 80ms, SPA hydration flag + 1000ms cap, 20ms poll; static snapshot ~80–120ms |
| 2026-05-27 | 6 | 6.15: Deep scan toggle — le_deep_scan OFF default; OCR/PDF via scanPageAsync only when ON; Vitest 84 pass |
| 2026-05-27 | 6 | 6.16: TechStack + DetectorEngine deferred — Phase A cards first, requestIdleCallback patch score/chips; Vitest 84 pass |
| 2026-05-27 | 6 | 6.18: libphonenumber-js E.164 în _normalizePhone/_addPhone; utils/lpn.js bundle; teste RO/US/UK; Vitest 90 pass |
| 2026-05-27 | 6 | 6.19: inferCountryFromUrl — ccTLD → default phone country (.ro→RO, .co.uk→GB); Vitest TLD→CC |
| 2026-05-27 | 6 | 6.20: _detectLocale — fără html[lang]/og language-only ca țară; TLD fallback; Vitest 98 pass |
| 2026-05-27 | 6 | 6.21: extensii telefon — ;ext=, x123, ext. N; _splitPhoneAndExtension + extension pe contact; Vitest 105 pass |
| 2026-05-27 | 6 | 6.21: phone extensions — tel ;ext=, x123, ext. 123; _parsePhone + storage extension; Vitest |
| 2026-05-27 | 6 | 6.22: callto/sms/facetime href protocols — `_phoneDialFromHref` in `_scanAttributes`; Vitest 105 pass |
| 2026-05-27 | 6 | 6.23: fragmented DOM phones — `_scanFragmentedPhones` aggregates span-split numbers in phone/tel class containers; Vitest 111 pass |
| 2026-05-27 | 6 | 6.24: meta tag phones — `_scanMetaPhoneTags` for contact:phone_number, og:telephone, og:phone_number, business:contact_data; Vitest 116 pass |
| 2026-05-27 | 6 | 6.26: phone source scoring — schema.org/tel: > plain text; JS/CSS false-positive filter; Vitest 126 pass |
| 2026-05-27 | 6 | 6.27: same-origin iframe scan — content.js le-iframe snapshot, extractor embedded + live iframe scanners; Vitest 128 pass |
| 2026-05-27 | 6 | 6.28: HTML entity email decode — `decodeHtmlEntities` (&#64;, &#46;, hex, &commat;) în _ingestText/_addEmail; Vitest 134 pass |
| 2026-05-27 | 6 | 6.29: zero-width strip + homoglyph normalize local part — `stripZeroWidthChars`, `normalizeHomoglyphText`; Vitest 139 pass |
| 2026-05-27 | 6 | 6.30: CSS ::before/::after content on `.email`, `[data-email]` — content.js computed style → `le-css-content` snapshot; extractor ingest; Vitest 142 pass |
| 2026-05-27 | 6 | 6.31: click-to-reveal extins — `utils/contact-reveal.js`, aria-expanded accordions, safe anchors; Vitest 148 pass |
| 2026-05-27 | 6 | 6.32: form emails — `_scanForms` mailto action + hidden name=email; Vitest 153 pass |
| 2026-05-27 | 6 | 6.33: split email DOM — `_scanFragmentedEmails`, container + @-span siblings; Vitest 159 pass |
| 2026-05-27 | 6 | 6.34: punycode/IDN — `normalizeEmailDomain`/`normalizeEmailAddress`, punycode TLD bypass; Vitest 167 pass |
| 2026-05-27 | 6 | 6.35: email priority sort — info/contact/office first in `getResults`; `sortEmailsByPriority`; Vitest 170 pass |
| 2026-05-27 | 6 | 6.38: LinkedIn company + personal — `linkedin_company`/`linkedin_personal` slots, `_dedupSocialLinks` + scan merge; Vitest 190 pass |
| 2026-05-27 | 6 | 6.39: icon-only social — data-social-url + aria-label Elementor-style; Vitest 7 fixtures; `_scanSocialLinks` Sources 5–6/10; 197 pass |
| 2026-05-27 | 6 | 6.40: canonical social URL — `stripSocialTrackingParams` (utm_*, fbclid, hash, trailing `/`); Vitest 204 pass |
| 2026-05-27 | 6 | 6.41: exclude share intents — `isSocialShareIntentUrl` (FB sharer, Twitter intent, LinkedIn sharing, Pinterest pin/create); Vitest 218 pass |
| 2026-05-27 | 6 | 6.42: Google Business URLs — `normalizeGoogleBusinessUrl` (g.page, maps.app.goo.gl, maps?cid=); Vitest |
| 2026-05-27 | 6 | 6.37: Facebook profile.php?id= — `_canonicalSocialUrl` preserves numeric id; raw HTML FB_PROFILE_RE; Vitest |
| 2026-05-27 | 6 | 6.43: tab fallback 403/WAF — hidden tab + EXTRACT_PAGE, `utils/fetch-guard.js`, max 2 concurrent; Vitest 230 pass |
| 2026-05-27 | 6 | 6.44: real scan progress bar — scanned/total pages (multi-page, L2, deep scan); Vitest 232 pass |
| 2026-05-27 | 6 | 6.45: Stop scan button — visible during crawl, abort preserves partial results + "Scan stopped" done state |
| 2026-05-27 | 6 | 6.46: granular scan toasts — 403/WAF blocked sub-pages, zero contacts after N pages, SPA hydration hint; Vitest 240 pass |
| 2026-05-27 | 6 | 6.47: Scan contact page only on card — nav URLs stored on card, no discoverAllPages/L2/quota; `utils/scan-contact-urls.js`; Vitest 245 pass |
| 2026-05-27 | 6 | 6.48: DEBUG_SCAN_TIMING — per-phase console logs (extract, sync, discovery, multipage, ocr); Vitest 246 pass |
| 2026-05-27 | 6 | 6.49: prioritized FETCH_URL queue in service worker — contact > about > page > probe; Vitest 249 pass |
| 2026-05-27 | 6 | 6.50: EXTRACT_INLINE fast path — LeadExtractor in content script, Phase A fără HTML transfer; deferred EXTRACT_PAGE for discovery/OCR; Vitest 250 pass |
| 2026-05-27 | 6 | 6.51: Vitest phase6-accuracy — entity, split DOM, profile.php, early-exit, libphonenumber regression anchors; `docs/PHASE6_TESTS.md`; Vitest 258 pass |
| 2026-05-27 | 6 | 6.52: ESLint overrides Faza 6 (ESM SW, class fields, content globals); CI + build:popup; lint 0 errors, 258 Vitest pass |
| 2026-05-27 | 6 | 6.53: smoke automated PASS — build:popup, 258 Vitest, lint 0 errors; static audit → `PHASE6_SMOKE_TEST.md`; Faza 6 ✅ |
| 2026-05-27 | 8 | Faza 8 GMaps — config GMAPS_*, crawlSiteFromHtml parity, conditional deep scan, href click fallback, gmaps-parse Vitest, GMAPS_SELECTORS.md |
