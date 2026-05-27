# Lead Excavator — Project Guide

Extensie Chrome (Manifest V3) pentru extragerea de lead-uri: emailuri, telefoane, rețele sociale și adrese de pe site-uri web și Google Maps. Include verificare email (ZeroBounce), export CSV/HubSpot/Google Sheets, istoric local, outreach AI, abonament Stripe și sistem de referral.

---

## Arhitectură

```
┌─────────────────────────────────────────────────────────────────┐
│  Chrome Extension (client)                                      │
│                                                                 │
│  popup/          Side panel UI (popup.html + popup.js)          │
│  content/        Content script — snapshot DOM pe pagini web    │
│  background/     Service worker — fetch, notificări, side panel │
│  utils/          Logică de business (extractor, export, plans)  │
│  pages/          Pagini standalone (history, settings, stats)   │
│  libs/           Dependențe vendored (Tesseract OCR, D3)        │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTPS (fetch)
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  Supabase Edge Functions (backend)                              │
│  referral · verify-email · create-checkout · stripe-webhook     │
│  verify-session · cancel-subscription · create-topup-session    │
│  export-verifications                                           │
└───────────────────────────┬─────────────────────────────────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
        PostgreSQL                    Stripe + ZeroBounce
     (referral_users, etc.)         (plăți + verificări email)
```

### Flux principal de scan

1. Utilizatorul deschide **Side Panel** (click pe iconița extensiei).
2. **Scan Page**: `popup.js` trimite `EXTRACT_PAGE` către `content/content.js` → primește HTML/text.
3. Opțional: crawl multi-pagină — `background.js` face `FETCH_URL` (fără restricții CORS ale popup-ului).
4. `utils/extractor.js` (`LeadExtractor`) parsează emailuri, telefoane, social links, adresă.
5. Rezultatele apar în UI; pot fi exportate (`utils/exporter.js`) sau salvate în istoric (`pages/history.js` → `le_history` în `chrome.storage.local`).

### Moduri de extragere

| Mod | Descriere |
|-----|-----------|
| **Scan Page** | Crawl site curent (pagină + pagini relevante: /contact, /about, etc.) |
| **Upload CSV** | Bulk scan URL-uri din CSV (`BulkExtractor`) |
| **Google Maps** | Extrage business-uri din rezultatele Maps (DOM scraping + scan website) |

---

## Cum se rulează

### Cerințe

- Google Chrome ≥ 114 (Manifest V3 + Side Panel API)
- Cont Supabase configurat (Edge Functions deployate)
- Opțional: Stripe + ZeroBounce pentru plăți și verificări email

### Instalare locală (development)

1. Clonează repository-ul.
2. Deschide Chrome → `chrome://extensions/`
3. Activează **Developer mode**
4. Click **Load unpacked** → selectează rădăcina proiectului (folderul cu `manifest.json`)
5. Click pe iconița extensiei → se deschide Side Panel-ul

### Configurare backend

1. Rulează schema SQL: `supabase/schema.sql` în Supabase Dashboard → SQL Editor
2. Setează secretele Supabase (Stripe, ZeroBounce):
   ```bash
   supabase secrets set STRIPE_SECRET_KEY=sk_test_...
   supabase secrets set STRIPE_PRICE_ID=price_...
   supabase secrets set ZEROBOUNCE_API_KEY=...
   # etc. — vezi header-ele din fiecare funcție din supabase/functions/
   ```
3. Deploy Edge Functions:
   ```bash
   supabase functions deploy referral
   supabase functions deploy verify-email
   supabase functions deploy create-checkout
   supabase functions deploy stripe-webhook
   supabase functions deploy verify-session
   supabase functions deploy cancel-subscription
   supabase functions deploy create-topup-session
   supabase functions deploy export-verifications
   ```
4. Verifică `utils/config.js` — `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `WEBSITE_URL`

### Fără build step

Proiectul **nu are** `package.json`, bundler sau TypeScript. Fișierele JS sunt încărcate direct prin `<script>` tags. Modifică codul → reîncarcă extensia din `chrome://extensions/` (butonul ↻).

---

## Fișiere și roluri

### Rădăcină

| Fișier | Rol |
|--------|-----|
| `manifest.json` | Manifest MV3: permisiuni, OAuth2 Google, content scripts, side panel |
| `utils/config.js` | **Single source of truth** pentru URL-uri Supabase, limite plan, prețuri |
| `.gitignore` | Exclude `.DS_Store`, `graphify-out/`, `.env*` |

### `background/`

| Fișier | Rol |
|--------|-----|
| `background.js` | Service worker: toggle side panel, `FETCH_URL`, notificări bulk CSV, referral capture, progres bulk |

### `content/`

| Fișier | Rol |
|--------|-----|
| `content.js` | Snapshot DOM (details open, shadow DOM, lazy-load scroll, MutationObserver) |

### `popup/` (Side Panel UI)

| Fișier | Rol |
|--------|-----|
| `popup.html` | UI complet (~1100 linii) + încarcă ~40 scripturi din `utils/` |
| `popup.js` | **Controller principal UI** (~6400 linii): navigare, scan, CSV, Maps, stats, outreach |
| `popup.css` | Stiluri side panel + shared cu settings |
| `theme-init.js` | Aplică tema dark/light înainte de paint |

### `utils/` (logică reutilizabilă)

| Fișier | Rol | API global |
|--------|-----|------------|
| `config.js` | Config runtime | `window.Config` |
| `storage.js` | Wrapper Promise pentru `chrome.storage.local` | `window.Storage` |
| `extractor.js` | Motor extragere email/phone/social (~2400 linii) | `window.LeadExtractor`, `window.BulkExtractor` |
| `verifier.js` | Verificare email via Edge Function (ZeroBounce) | `window.Verifier` |
| `exporter.js` | Export CSV, HubSpot, Google Sheets | `window.Exporter` |
| `deduplicator.js` | Detectare duplicate cross-session | `window.DuplicateDetector` |
| `subscription.js` | Logică acces Premium (Stripe + referral) | `window.Subscription` |
| `referral.js` | Tracking referral, stats, install ID | funcții interne + apeluri API |
| `detectors/` | Detectoare probleme site (SEO, UX, CTA, HTTPS, etc.) | `window.DetectorEngine` |
| `outreach/` | Generator mesaje outreach contextuale | `window.OutreachBuilder`, etc. |

### `pages/` (pagini extension standalone)

| Fișier | Rol |
|--------|-----|
| `history.html` + `history.js` | Istoric sesiuni scan; `window.HistoryStorage` |
| `settings.html` + `settings.js` | Cont, OAuth Google, temă, blacklist, plan |
| `dashboard.html` + `dashboard.js` | Dashboard usage (canvas charts, fără deps externe) |
| `graphify.html` + `graphify.js` | Knowledge graph D3 din istoric lead-uri |

### `supabase/`

| Path | Rol |
|------|-----|
| `schema.sql` | Schema PostgreSQL: `referral_users`, `referral_events`, `email_verifications` |
| `functions/referral/` | Register, trackInstall, getStats, checkPlan |
| `functions/verify-email/` | Verificare ZeroBounce + credit system |
| `functions/create-checkout/` | Stripe Checkout subscription |
| `functions/stripe-webhook/` | Lifecycle Stripe + referral rewards |
| `functions/verify-session/` | Sync plan după checkout success |
| `functions/cancel-subscription/` | Anulare la period end |
| `functions/create-topup-session/` | Top-up credite verificare (+500) |
| `functions/export-verifications/` | Export CSV istoric verificări |

### `libs/`

| Path | Rol |
|------|-----|
| `tesseract/` | OCR pentru emailuri din imagini |
| `d3/` | Force-directed graph în graphify |

### `assets/`

Iconițe extensie (`icon16.png`, `icon48.png`, `icon128.png`).

---

## Storage keys importante

Prefixul `le_` este standard pentru toate cheile din `chrome.storage.local`:

| Key | Conținut |
|-----|----------|
| `le_install_id` | UUID persistent per instalare |
| `le_history` | Array sesiuni scan (history) |
| `le_plan` | `'free'` \| `'unlimited'` \| `'unlimited_paid'` |
| `le_plan_expires` | Expirare bonus referral |
| `le_subscription_status` | Status Stripe |
| `le_bulk_interrupted` | Progres bulk CSV neterminat |
| `le_theme` | `'dark'` \| `'light'` |
| `le_verif_used` / `le_verif_limit` | Cache usage verificări email |

---

## Probleme identificate & îmbunătățiri recomandate

### Organizare & mentenabilitate

1. **`popup.js` are ~6400 linii** — god file. Recomandare: split pe module (`scan.js`, `gmaps.js`, `csv.js`, `stats.js`, `outreach-ui.js`) încărcate în ordine din `popup.html`.
2. **Fără README anterior** — acest fișier acoperă gap-ul.
3. **Naming inconsistent**: „Lead Extractor" vs „Lead Excavator" în `<title>`, comentarii, `background.js` header. Standardizează pe **Lead Excavator**.
4. **Pattern `window.*` globals** — funcționează în MV3 fără bundler, dar ordinea scripturilor din `popup.html` este fragilă. Orice modul nou trebuie adăugat **înainte** de `popup.js`.
5. **Helpers storage duplicați** — `_storageGet`, `storageGet`, `_get` apar în multe fișiere. Centralizează pe `window.Storage`.

### Best practices lipsă

6. **Teste unitare** — Vitest + jsdom: `npm test` (46 tests pe extractor, subscription, deduplicator). Vezi `docs/PHASE4_TESTS.md`.
7. **Linter/formatter** — ESLint + Prettier (`npm run lint`, `npm run format`).
8. **CI** — `.github/workflows/lint.yml` rulează `npm run lint` + `npm test` pe push/PR către `main`.
9. **`package.json`** — dev tooling (lint, test); extensia Chrome încă se încarcă fără build.
10. **Constante duplicate** — `HISTORY_FREE_DAYS`, limite plan apar în `config.js`, `history.js`, `settings.js`. Citește doar din `window.Config`.

### Cod legacy / confuzie

11. **`settings.js` referă `zerobounce_api_key` local** — verificarea reală e via Edge Function (`verifier.js`). Curăță UI/settings dacă cheia locală nu mai e folosită.
12. **`FREE_MONTHLY_LIMIT: 999999`** în config — efectiv unlimited; redenumește sau documentează intenția.
13. **Comentarii mix EN/RO** — alege o limbă (EN recomandat pentru cod open-source).

### Securitate & permisiuni

14. **`host_permissions: ["<all_urls>"]`** + content script pe toate URL-urile — necesar pentru scraper, dar documentează în privacy policy.
15. **OAuth `client_id` în manifest** — normal pentru extensii Chrome; nu muta în `.env` (MV3 nu suportă env vars la runtime).
16. **Supabase anon key în `config.js`** — acceptabil (RLS + Edge Functions); nu expune niciodată `SERVICE_ROLE_KEY` în extensie.

### UX tehnic

17. **Reîncărcare manuală** — după orice edit, developer trebuie să dea reload la extensie. Consideră un script `npm run watch` cu copy/reload dacă se adaugă tooling.
18. **`popup.html` încarcă 40+ scripturi** — timp de load side panel. Un bundler (esbuild) ar reduce la 2-3 fișiere fără a schimba arhitectura MV3.

---

## Reguli specifice pentru acest proiect

> Pentru agenți AI (Cursor) și contribuitori.

### Înainte de orice modificare

1. **Citește `utils/config.js`** — nu hardcoda URL-uri Supabase, limite sau prețuri în alte fișiere.
2. **Respectă pattern-ul MV3 fără ES modules** — exportă pe `window.NumeModul` în IIFE; nu adăuga `import/export` fără a introduce un bundler.
3. **Ordinea scripturilor contează** — dependențele se încarcă în `popup.html` (config → storage → extractor → … → popup.js).
4. **Nu sparge CSP** — `extension_pages` permite doar `'self'`. Fără inline script noi în HTML (except theme-init existent).
5. **Service worker e ephemeral** — nu stoca state în variabile globale; folosește `chrome.storage.local`.

### Convenții de cod

- `'use strict';` la începutul fiecărui fișier JS.
- Prefix storage keys cu `le_`.
- Comentarii header block (`/* ═══ ... ═══ */`) pentru fișiere noi — match stilul existent.
- Funcții pure pentru logică de business (vezi `Subscription.computeAccess`).
- Erori non-critice (referral, stats cache) → fail silently + retry, nu bloca UX-ul.

### Ce NU face

- **Nu commita** `.env`, chei Stripe live, `SERVICE_ROLE_KEY`.
- **Nu modifica** `manifest.json` permissions fără motiv clar.
- **Nu adăuga** dependențe npm grele fără discuție (proiectul e vanilla JS by design).
- **Nu refactoriza** `popup.js` masiv într-un singur PR — split incremental.

### Testare manuală minimă

După modificări la extragere/UI:

1. Reload extensie în `chrome://extensions/`
2. Deschide un site cu pagină Contact → **Scan Page** → verifică email/phone
3. Testează export CSV
4. Dacă ai atins backend: verifică un email (Free plan) + check referral register în Network tab

### Backend

- Edge Functions: Deno, nu Node. Import din `esm.sh` / `deno.land`.
- Deploy separat per funcție; verifică secretele în Supabase Dashboard.
- Păstrează sincronizate constantele produs (`REFERRAL_BONUS_DAYS`, limite verificare) între `config.js` și Edge Functions.

### Fișiere sensibile

| Fișier | Notă |
|--------|------|
| `utils/config.js` | Anon key public, dar nu modifica fără motiv |
| `manifest.json` | OAuth client_id legat de Google Cloud Console |
| `supabase/schema.sql` | Migrări manuale — nu rula destructive pe producție |

---

## Structură directoare (rezumat)

```
Lead Excavator/
├── manifest.json
├── CURSOR.md                 ← acest fișier
├── assets/                   ← iconițe
├── background/
│   └── background.js
├── content/
│   └── content.js
├── popup/
│   ├── popup.html
│   ├── popup.js
│   ├── popup.css
│   └── theme-init.js
├── pages/
│   ├── history.html / history.js
│   ├── settings.html / settings.js
│   ├── dashboard.html / dashboard.js
│   └── graphify.html / graphify.js / graphify.css
├── utils/
│   ├── config.js
│   ├── extractor.js
│   ├── exporter.js
│   ├── verifier.js
│   ├── subscription.js
│   ├── referral.js
│   ├── storage.js
│   ├── deduplicator.js
│   ├── detectors/
│   └── outreach/
├── libs/
│   ├── tesseract/
│   └── d3/
└── supabase/
    ├── schema.sql
    └── functions/
        ├── referral/
        ├── verify-email/
        ├── create-checkout/
        ├── stripe-webhook/
        ├── verify-session/
        ├── cancel-subscription/
        ├── create-topup-session/
        └── export-verifications/
```

---

## Link-uri utile

- Site: [leadexcavator.com](https://leadexcavator.com)
- Supabase project: URL din `utils/config.js`
- Chrome Side Panel API: [developer.chrome.com/docs/extensions/reference/api/sidePanel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
