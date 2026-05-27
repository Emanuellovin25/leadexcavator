# Google Maps Flow — UX Copy & Stability Fixes

> Bazat pe codul real: `gmaps-content.js` (scroll + extragere listing-uri) și `popup.js` (orchestrare Phase 1–3 + email scan).

---

## 1. STATUS MESSAGES — TRANZIȚII EXACTE

### Inițializare (înainte de Phase 1)

```
_setGmapsPhase → "Scanning your search results…"
_setGmapsCounter → "" (ascuns)
```

---

### PHASE 1 — Scroll & încărcare listing-uri

**Primul mesaj (când feed-ul e detectat, count = 0):**
```
phaseEl:   "Loading all results — scrolling to the end…"
counterEl: "0 listings found so far"
bar:       8%
```

**Progress în timp real (la fiecare batch nou de carduri, `phase: 'scrolling'`):**
```
phaseEl:   "Loading all results — scrolling…"
counterEl: "{count} listings found so far"
bar:       10% (fix, indeterminate)
```

*Exemplu concret la count = 47:*
> "47 listings found so far"

**Tranziție spre Phase 2 (scroll stabilizat, toate cardurile încărcate):**
```
phaseEl:   "Found {total} businesses — starting detail extraction"
counterEl: "0 / {total} processed"
bar:       12%
```

*Exemplu cu 63 de listinguri:*
> "Found 63 businesses — starting detail extraction"

---

### PHASE 2 — Extragere detalii per listing (click + scrape)

**Per card procesat (`phase: 'extracting'`, live update):**
```
phaseEl:   "Opening → {name}"
counterEl: "{current} / {total} businesses processed · {websiteCount} with website"
bar:       10% + (current/total × 70%) → range 10–80%
```

*Exemplu la card 18 din 63, 11 cu website:*
> phaseEl: "Opening → Brutăria Floreasca"
> counterEl: "18 / 63 businesses processed · 11 with website"

**Tranziție spre Phase 3 (după GMAPS_DONE, dacă există website-uri):**
```
phaseEl:   "Phase 3 — scanning {websiteCount} websites for emails"
emailText: "Starting deep scan on {websiteCount} website{s}…"
bar:       88%
```

*Exemplu cu 34 de website-uri:*
> phaseEl: "Phase 3 — scanning 34 websites for emails"
> emailText: "Starting deep scan on 34 websites…"

---

### PHASE 3 — Email scan per website

**Progress în timp real (`url_done` callback, live):**
```
emailText: "Scanning websites · {done} / {total} done · {emailsFound} emails found so far"
bar:       88% + (done/total × 12%) → range 88–100%
```

*Exemplu la 12/34 scanate, 8 emailuri:*
> "Scanning websites · 12 / 34 done · 8 emails found so far"

**Done final:**
```
phaseEl:   (ascuns)
toast:     "Done — {count} business{es} · {emailCount} emails found"
```

*Exemplu:*
> "Done — 63 businesses · 23 emails found"

---

## 2. MESAJE ERORI — 4 SCENARII

### Scenariul 1 — Website inaccesibil (skip automat + log)

Declanșat când `fetch` returnează status 0, timeout, sau CORS hard-fail.

**În urlListEl (row-ul business-ului respectiv):**
```
statusClass: url-row-err
statusText:  "Site unreachable — skipped"
```

**Log intern (console / storage):**
```js
{ url, reason: 'unreachable', timestamp }
```

**Nu se afișează modal sau toast** — fluxul continuă automat spre next URL.

---

### Scenariul 2 — Google blochează scroll-ul (retry cu delay)

Declanșat când `loadAllResults` nu mai crește `cards.length` pentru >4 iterații dar nu apare end-of-list marker.

**phaseEl (mesaj calm, fără alarmă):**
```
"Google is being slow — waiting a moment before continuing…"
```

**Comportament:** sleep 3000ms, retry scroll × 2. Dacă tot eșuează, merge mai departe cu ce s-a găsit.

**Dacă retry reușește:**
```
phaseEl: "Back on track — {count} listings loaded"
```

**Dacă nu reușește după 2 retry-uri:**
```
phaseEl: "Loaded {count} results (Google stopped responding — continuing with these)"
```

---

### Scenariul 3 — Phase 3 eșuează parțial (salvează + explică)

Declanșat când `extractor.processUrls` aruncă eroare sau >50% din URL-uri returnează eroare.

**emailText:**
```
"Scan interrupted — saving what we found so far"
```

**Toast la final:**
```
"Partial results saved — {emailCount} email{s} from {scannedCount} / {totalCount} websites"
```

*Exemplu:*
> "Partial results saved — 14 emails from 19 / 34 websites"

**Sub toast, mic text explicativ (emptySub sau dedicated element):**
```
"Some websites were unreachable or blocked. The contacts found are ready to export."
```

---

### Scenariul 4 — Timeout general (export parțial disponibil)

Declanșat când întregul flux durează >120s fără `GMAPS_DONE` sau când `_gmapsAbortPending` e setat automat de timeout watchdog.

**phaseEl:**
```
"This is taking longer than expected — saving progress…"
```

**Toast:**
```
"Timed out — {count} contact{s} saved. You can export what was found."
```

**Butonul de export devine vizibil imediat**, cu label:
```
"Export {count} contacts (partial)"
```

---

## 3. ABORT — EXPERIENȚĂ RESCRISĂ

### La apăsare buton Abort

**NU** mai setezi doar `_setGmapsPhase('Stopping…')` și atât.

**Flow nou:**

1. Trimite imediat `GMAPS_ABORT` la content script (comportament existent — păstrează).
2. Setează `_gmapsAbortPending = true` (existent — păstrează).
3. **Calculează instant** numărul de contacte găsite până acum:

```js
const emailCount = _gmapsSeenEmails.size;
const phoneCount = _gmapsSeenPhones.size;
const bizCount   = _gmapsResults.length;
```

4. **Ascunde** progress bar și phaseEl.
5. **Afișează** modal de confirmare abort (inline în popup sau overlay).

---

### Copy exact pentru modalul Abort

**Titlu:**
```
"Extraction stopped"
```

**Corp (dinamic, bazat pe ce s-a găsit):**

*Dacă s-au găsit contacte (emailCount > 0 sau phoneCount > 0):*
```
Found so far: {bizCount} business{es} · {emailCount} email{s} · {phoneCount} phone number{s}

Your progress is ready to export — nothing is lost.
```

*Dacă nu s-a găsit nimic încă:*
```
Extraction was stopped before any contacts were found.
```

---

**Buton 1 — acțiunea principală (CTA verde/primary):**
```
"Save & export {emailCount} contact{s}"
```

*Comportament:* închide modalul, afișează cardurile găsite, activează butonul de download cu datele parțiale.

*Fallback dacă emailCount = 0 dar există phones:*
```
"Save & export {phoneCount} phone number{s}"
```

*Fallback dacă absolut nimic:*
```
"Go back to search"
```

---

**Buton 2 — acțiunea secundară (link/text subtil, nu destructiv):**
```
"Discard everything and start over"
```

*Comportament:* resetează `_gmapsResults`, `_gmapsSeenEmails`, `_gmapsSeenPhones`, șterge cardurile din DOM, întoarce la starea inițială a screen-ului.

---

### Starea phaseEl în timp ce modalul e deschis (fundal)

```
phaseEl: "Stopped · {bizCount} businesses · {emailCount} emails"
bar: (freeze la valoarea curentă)
```

---

## 4. FIX-URI TEHNICE DE STABILITATE

### Fix 1 — Retry automat × 2 pentru Phase 3 failures

Înlocuiește apelul simplu `extractor.processUrls(...).catch(() => _finaliseGmapsDone())` cu:

```js
async function _runPhase3WithRetry(websiteUrls, emailsMap, onProgress, maxRetries = 2) {
  let attempt = 0;
  let lastError;

  while (attempt <= maxRetries) {
    try {
      await extractor.processUrls(websiteUrls, onProgress);
      return; // success
    } catch (err) {
      lastError = err;
      attempt++;
      if (attempt <= maxRetries) {
        if (emailText) emailText.textContent =
          `Retry ${attempt}/${maxRetries} — reconnecting…`;
        await new Promise(r => setTimeout(r, 2000 * attempt)); // backoff
      }
    }
  }

  // All retries exhausted → partial save
  console.warn('[GMaps Phase3] Failed after retries:', lastError?.message);
  if (emailText) emailText.textContent = 'Scan interrupted — saving what we found so far';
  _finaliseGmapsDone();
}
```

---

### Fix 2 — Timeout per website de 8 secunde cu skip și log

În `extractor.js` → `BulkExtractor.processUrls`, wrap-uiește fiecare fetch cu un `Promise.race`:

```js
const WEBSITE_TIMEOUT_MS = 8000;

async function _fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBSITE_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
    });
    clearTimeout(timer);
    return resp;
  } catch (err) {
    clearTimeout(timer);
    const isTimeout = err.name === 'AbortError';
    console.info(`[LeadExcavator] ${isTimeout ? 'Timeout' : 'Fetch error'} on ${url}`);
    // Return sentinel so caller can log and skip
    return { ok: false, status: isTimeout ? 408 : 0, timedOut: isTimeout };
  }
}
```

**În caller (popup.js Phase 3 progress handler):**
```js
if (r.status === 408) {
  statusText  = 'Timed out (8s) — skipped';
  statusClass = 'url-row-err';
}
```

---

### Fix 3 — Detecție CAPTCHA Google cu mesaj clar

Adaugă în `loadAllResults` din `gmaps-content.js`, după fiecare `feed.scrollTop = feed.scrollHeight`:

```js
function _detectCaptcha() {
  return !!(
    document.querySelector('form#captcha-form') ||
    document.querySelector('[action*="sorry/index"]') ||
    document.querySelector('.g-recaptcha') ||
    document.title.toLowerCase().includes('captcha') ||
    document.body.textContent.includes('unusual traffic') ||
    document.body.textContent.includes('not a robot')
  );
}
```

**Dacă detectat, trimite imediat:**
```js
if (_detectCaptcha()) {
  post({
    type: 'GMAPS_ERROR',
    error: 'Google detected automated activity',
    sub:   'A CAPTCHA appeared. Please solve it in the Maps tab, then click "Extract" again to resume.',
  });
  return cards; // returnează ce s-a încărcat până acum
}
```

**În `_showGmapsError` din popup.js**, dacă `msg.sub` există:
```js
if (emptyTitle) emptyTitle.textContent = msg.error || 'Error';
if (emptySub)   emptySub.textContent   = msg.sub   || '';
```

**Copy afișat utilizatorului:**
```
Title: "Google detected automated activity"
Sub:   "A CAPTCHA appeared. Please solve it in the Maps tab, then click "Extract" again to resume."
```

---

## REFERINȚĂ RAPIDĂ — TOATE MESAJELE

| Moment | Element | Text |
|--------|---------|------|
| Init | phaseEl | `"Scanning your search results…"` |
| Phase 1 start | phaseEl | `"Loading all results — scrolling to the end…"` |
| Phase 1 progress | counterEl | `"{N} listings found so far"` |
| Phase 1 done | phaseEl | `"Found {N} businesses — starting detail extraction"` |
| Phase 2 per card | phaseEl | `"Opening → {name}"` |
| Phase 2 progress | counterEl | `"{X} / {Y} businesses processed · {Z} with website"` |
| Phase 3 start | phaseEl | `"Phase 3 — scanning {N} websites for emails"` |
| Phase 3 progress | emailText | `"Scanning websites · {X} / {Y} done · {Z} emails found so far"` |
| Done | toast | `"Done — {N} businesses · {E} emails found"` |
| Abort modal title | modal | `"Extraction stopped"` |
| Abort CTA 1 | button | `"Save & export {N} contacts"` |
| Abort CTA 2 | button | `"Discard everything and start over"` |
| CAPTCHA | emptyTitle | `"Google detected automated activity"` |
| CAPTCHA | emptySub | `"A CAPTCHA appeared. Please solve it in the Maps tab, then click 'Extract' again to resume."` |
| Timeout | toast | `"Timed out — {N} contacts saved. You can export what was found."` |
| Phase 3 partial | toast | `"Partial results saved — {E} emails from {X} / {Y} websites"` |
| Scroll retry | phaseEl | `"Google is being slow — waiting a moment before continuing…"` |
| Site unreachable | row status | `"Site unreachable — skipped"` |
