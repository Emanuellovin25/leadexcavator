# Faza 0 — Baseline & inventar

**Data:** 2026-05-27  
**Workspace:** `/Users/lovinemanuel/Desktop/Lead Excavator`  
**Versiune extensie:** 1.0.0 (`manifest.json`)

---

## 0.1 Workspace

| Verificare | Rezultat |
|------------|----------|
| Path confirmat | ✅ `/Users/lovinemanuel/Desktop/Lead Excavator` |
| `manifest.json` prezent | ✅ |
| Chrome MV3 + Side Panel | ✅ `side_panel.default_path: popup/popup.html` |
| `popup/popup.js` | **6453 linii** (monolit — țintă Faza 3) |

---

## 0.2 Inventar fișiere

### Entry points extensie (runtime)

| Rol | Fișier | Cum se încarcă |
|-----|--------|----------------|
| Service worker | `background/background.js` | `manifest.json` → `background.service_worker` |
| Content script (web) | `content/content.js` | `manifest.json` → `content_scripts` (`<all_urls>`) |
| Content script (Maps) | `content/gmaps-content.js` | Injectat dinamic via `chrome.scripting.executeScript` din `popup.js` |
| Side panel UI | `popup/popup.html` + `popup.js` | `manifest.json` → `side_panel` |
| Pagini standalone | `pages/history.html`, `pages/settings.html`, `pages/dashboard.html`, `pages/graphify.html` | `chrome.tabs.create` din popup / web_accessible |

### Scripturi încărcate de `popup/popup.html` (67 referințe)

- **Popup:** `theme-init.js`, `popup.css`, `popup.js`
- **Utils core:** `config.js`, `storage.js`, `extractor.js` (+ `BulkExtractor` inline), `verifier.js`, `exporter.js`, `deduplicator.js`, `subscription.js`, `referral.js`
- **Detectors:** 8 fișiere + `detectorEngine.js`
- **Outreach:** ~24 fișiere (config, templates, generators, builders)
- **Libs (web_accessible):** Tesseract OCR (4 fișiere), D3

Toate referințele din `popup.html` **există pe disk**, cu o excepție (vezi mai jos).

### Scripturi `pages/*.html`

| Pagină | Scripts |
|--------|---------|
| `settings.html` | `config.js`, `storage.js`, `subscription.js`, `referral.js`, `verifier.js`, `settings.js` |
| `history.html` | `exporter.js`, `deduplicator.js`, `history.js` |
| `dashboard.html` | `dashboard.js` (fără `config.js`) |
| `graphify.html` | `d3.min.js`, `graphify.js` |

### Validare referințe manifest + popup

| Categorie | Count |
|-----------|-------|
| Referințe totale (manifest icons + WAR + popup scripts/css) | 67 |
| **Lipsă pe disk** | **1** — vezi issue #1 |

#### Issue #1 — path Tesseract LICENSE

- `manifest.json` → `web_accessible_resources` listează `libs/tesseract/LICENSE`
- Pe disk există `libs/tesseract/LICENSE.md` și `libs/tesseract/core/LICENSE`
- **Impact:** posibil 404 dacă ceva cere explicit `LICENSE`; OCR folosește `.min.js` + `.wasm.js` + `eng.traineddata` — probabil inofensiv
- **Acțiune recomandată:** Faza 1 sau fix punctual — aliniază path-ul în manifest

### Fișiere din repo **neincluse** în manifest/popup (așteptat)

| Grup | Exemple | Notă |
|------|---------|------|
| Marketing / site | `index.html`, `landing.html`, `admin.html`, `dashboard.html` (root) | Nu fac parte din extensia Chrome |
| CMS | `utils/cms.js` | Folosit probabil de pagini web, nu extensie |
| Backend | `supabase/schema.sql`, `supabase/functions/*` | Deploy separat |
| Netlify | `netlify/functions/save.js` | Hosting landing |
| Tooling / cache | `graphify-out/**` | Output analiză cod, nu runtime |
| Docs | `docs/*`, `CURSOR.md`, `*.md` setup | Documentație |

### Constante duplicate (notă pentru Faza 1)

| Constantă | Locație actuală | Țintă |
|-----------|-----------------|-------|
| `HISTORY_FREE_DAYS` / `HISTORY_PAID_DAYS` | `pages/history.js` (7 / 90) | `window.Config` |
| `FREE_MONTHLY_LIMIT` | `utils/config.js` (`999999`) | Clarificare Faza 1.3 |
| Limite plan settings | `pages/settings.js` (`FREE_LIMIT`, verif limits) | `window.Config` |

---

## 0.3 Audit ZeroBounce — local vs Edge Function

### Flux activ (production)

```
popup.js / settings.js
    → window.Verifier (utils/verifier.js)
        → POST Supabase Edge Function /verify-email
            → ZeroBounce API (cheie: secret ZEROBOUNCE_API_KEY pe server)
```

| Componentă | Folosește cheie locală? | Folosește Edge Function? |
|------------|-------------------------|--------------------------|
| `utils/verifier.js` | ❌ | ✅ `Config.VERIFY_EMAIL_URL` |
| `popup.js` (widget ZB, auto-verify) | ❌ | ✅ via `Verifier` |
| `pages/settings.js` (widget ZB, topup, export CSV) | ❌ | ✅ via `Verifier` |
| `supabase/functions/verify-email/index.ts` | ❌ (server secret) | ✅ |
| `supabase/functions/export-verifications/index.ts` | ❌ | ✅ |

### Legacy mort (de curățat în Faza 1.4)

| Artefact | Fișier | Status |
|----------|--------|--------|
| `KEYS.ZB_KEY = 'zerobounce_api_key'` | `pages/settings.js:23` | **Definit, niciodată citit/scris** |
| `ZEROBOUNCE_CREDITS` URL direct ZB API | `pages/settings.js:43` | **Definit, niciodată apelat** |
| Comentariu „ZeroBounce API key + test” | `pages/settings.js` header | **Outdated** — UI actual e widget usage/topup |
| Storage key `zerobounce_api_key` | — | **Nu e referențiat** în niciun `get`/`set` activ |

### UI ZeroBounce rămas (valid — nu e legacy)

- `pages/settings.html` — widget `#zb-widget` (toggle auto, bară usage, topup Stripe, export CSV)
- `popup/popup.js` — widget similar în side panel
- Ambele folosesc **`Verifier` + Edge Function**, nu cheie locală

**Concluzie:** Verificarea email e 100% server-side. Codul legacy local (`zerobounce_api_key`, `getcredits` direct) poate fi șters în siguranță în Faza 1.

---

## 0.4 Smoke test checklist

Rulează **după fiecare fază** care atinge cod runtime. Pași manuali în Chrome:

### Pregătire (o singură dată)

1. `chrome://extensions/` → Developer mode ON
2. **Load unpacked** → `/Users/lovinemanuel/Desktop/Lead Excavator`
3. Confirmă extensia „Lead Excavator" v1.0.0 apare fără erori

### Checklist (bifează la fiecare fază)

| # | Test | Pași | Așteptat | Faza 0 |
|---|------|------|----------|--------|
| 1 | Reload extensie | ↺ Reload pe card extensie | Fără erori service worker | ⬜ user |
| 2 | Side panel | Click iconiță extensie | Panel se deschide, meniul principal vizibil | ⬜ user |
| 3 | Scan Page | Deschide site cu `/contact`, apasă **Scan Page** | Apare cel puțin 1 email/telefon | ⬜ user |
| 4 | Export CSV | După scan → Export → CSV | Fișier descărcat, conține date | ⬜ user |
| 5 | History | Bottom nav → History | Pagina se deschide, fără erori consolă | ⬜ user |
| 6 | Settings | Bottom nav → Account | Pagina settings, widget ZB vizibil | ⬜ user |
| 7 | Email verify *(opțional)* | Toggle auto-verify + scan | Badge valid/invalid pe email (necesită Supabase deploy) | ⬜ skip dacă fără backend |

> **Faza 0** nu modifică cod runtime — smoke test-ul de mai sus confirmă doar baseline-ul curent. Bifează coloana „Faza 0" după ce rulezi manual testele 1–6.

### Unde vezi erori

- Side panel: click dreapta în panel → **Inspect**
- Service worker: `chrome://extensions/` → **Service worker** link pe card
- Pagini `pages/*`: Inspect pe tab-ul deschis

---

## Naming inconsistent (notă Faza 1.1)

| Fișier | Text vechi |
|--------|------------|
| `popup/popup.html` | `<title>Lead Extractor</title>` |
| `pages/settings.html` | titlu / label „Lead Extractor" |
| `pages/history.html` | titlu „Lead Extractor" |

---

## Rezumat acțiuni viitoare

| Prioritate | Fază | Acțiune |
|------------|------|---------|
| Următorul pas | **1** | Quick wins: naming, Config, ZB legacy cleanup, README |
| Mic fix | 1 | `libs/tesseract/LICENSE` → `LICENSE.md` în manifest |
| Mare refactor | **3** | Split `popup.js` (6453 linii → module) |
