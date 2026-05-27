# Phase 7 — Bulk CSV Smoke Test

Checklist după implementarea parity cu Scan Page (Faza 7).

## Pregătire

1. `npm run build:popup`
2. Reload extensia în `chrome://extensions/`

## Teste manuale

### 1. Hint setări shared

1. Deschide **Upload CSV**
2. Verifică textul: „Uses your Scan Page crawl depth…”
3. Click **Change in Scan Page** → navighează la ecranul Scan Page

### 2. Crawl depth (Smart)

1. Cont Free sau PRO — notează modul activ (Free = Smart, PRO = Full)
2. Upload CSV cu 1 URL unde telefonul e doar pe `/contact` (homepage fără telefon)
3. Verifică card final: telefon găsit (nu doar homepage)

### 3. Stop mid-run

1. Upload CSV cu 5+ URL-uri
2. Click **Stop** în timpul procesării
3. Primele URL-uri completate rămân pe carduri; restul marcate Aborted

### 4. Incremental card

1. Pe un site cu contact pe sub-pagini, observă cardul care se îmbogățește în timpul crawl-ului (spinner → contacte parțiale)

### 5. Contact page only

1. După bulk, expand un card cu URL
2. Click **Scan contact page only**
3. Contactele se actualizează fără full site crawl

### 6. Deep scan (opțional)

1. Scan Page → activează **Deep scan (images & PDFs)**
2. Upload CSV cu site cu email în PDF/imagine
3. Verifică extragere cu Deep ON

### 7. Toasts finale

1. CSV mix: 1 URL blocked + 1 fără contacte
2. La final: toast-uri pentru blocked / zero contacts (dacă aplicabil)

## Automated

```bash
npm test
npm run lint
npm run build:popup
```

Toate trebuie să treacă.

## Faza 0 smoke

Rulează checklist scurt din `docs/PHASE0_BASELINE.md` § 0.4 (reload, side panel, scan page, export).
