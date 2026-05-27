# Output B — Onboarding Redesign: Non-Blocking Email Overlay + Rewrit Steps

---

## 1. Logica non-blocantă — Cum funcționează

**Storage keys noi:**
- `le_email_dismissed` — boolean, true dacă utilizatorul a dat dismiss prima oară
- `le_google_email` — existent, email salvat
- `le_onboarding_done` — existent, tips finalizate

**Comportament:**
- **Prima deschidere:** overlay apare cu buton „Nu acum". Utilizatorul poate da dismiss și folosi extensia normal.
- **A doua deschidere (dacă nu a introdus email):** overlay apare fără buton de dismiss — devine blocant.
- **Dacă email-ul e deja salvat:** skip complet la email overlay, merge direct la onboarding tips (dacă nu sunt done).

---

## 2. Modificări JavaScript — `popup.js`

### Înlocuiește `initOnboarding()` și `_tryAutoEmail()`:

```javascript
// ─── Email Capture (non-blocking first launch) ───────────────

function initOnboarding() {
  _storageGet(['le_onboarding_done', 'le_google_email', 'le_email_dismissed'], data => {
    // Has email → skip email capture
    if (data.le_google_email) {
      if (!data.le_onboarding_done) {
        document.getElementById('onboarding-overlay')?.classList.add('active');
      }
      return;
    }
    // No email → try silent Google identity first
    _tryAutoEmail(data.le_onboarding_done, data.le_email_dismissed);
  });
}

async function _tryAutoEmail(onboardingDone, emailDismissed) {
  try {
    if (typeof chrome !== 'undefined' && chrome.identity?.getProfileUserInfo) {
      const identity = await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' });
      if (identity?.email) {
        await _saveEmail(identity.email);
        if (!onboardingDone) {
          document.getElementById('onboarding-overlay')?.classList.add('active');
        }
        return;
      }
    }
  } catch (_) {}

  // Fallback: show email capture overlay
  // Non-blocking on first open; blocking on second open
  const overlay = document.getElementById('email-capture-overlay');
  const dismissBtn = document.getElementById('btn-email-dismiss');

  if (emailDismissed) {
    // Second open → blocking: hide dismiss button
    if (dismissBtn) dismissBtn.style.display = 'none';
    overlay?.classList.add('active', 'blocking');
  } else {
    // First open → non-blocking: show dismiss button
    if (dismissBtn) dismissBtn.style.display = '';
    overlay?.classList.add('active');
  }
}
```

### Adaugă handler pentru butonul de dismiss (după handlerul `btn-email-submit`):

```javascript
// Dismiss (non-blocking first open only)
document.getElementById('btn-email-dismiss')?.addEventListener('click', () => {
  _storageSet({ le_email_dismissed: true });
  document.getElementById('email-capture-overlay')?.classList.remove('active', 'blocking');
});
```

### `_closeEmailCapture()` rămâne neschimbat — funcționează corect deja.

---

## 3. Modificări HTML — `popup.html`

### Înlocuiește blocul `#email-capture-overlay` (liniile 689–706):

```html
<div class="email-capture-overlay" id="email-capture-overlay">
  <div class="email-capture-backdrop"></div>
  <div class="email-capture-card">
    <div class="email-capture-logo">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="20" x2="18" y2="10"/>
        <line x1="12" y1="20" x2="12" y2="4"/>
        <line x1="6" y1="20" x2="6" y2="14"/>
      </svg>
    </div>

    <!-- COPY TITLU: promite primul rezultat concret în 60 de secunde -->
    <h2 class="email-capture-title">Primul tău scan gata în 60 de secunde</h2>

    <!-- SUBTEXT: explică de ce emailul e necesar — crash recovery + sync history -->
    <p class="email-capture-sub">Emailul salvează istoricul scanărilor și contactele dacă extensia se resetează. Fără el, pierzi tot la primul update.</p>

    <button class="email-capture-google" id="btn-email-google">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
      </svg>
      Conectează cu Google
    </button>

    <div class="email-capture-divider"><span>sau introdu manual</span></div>

    <!-- PLACEHOLDER specific pentru audiența agenției -->
    <input
      class="email-capture-input"
      id="email-capture-input"
      type="email"
      placeholder="email@agentia.ro"
      autocomplete="email"
    >
    <p class="email-capture-error" id="email-capture-error"></p>

    <!-- CTA orientat pe acțiune imediată -->
    <button class="email-capture-submit" id="btn-email-submit">Salvează și începe scanarea →</button>

    <!-- Elimină obiecția de spam -->
    <p class="email-capture-privacy">Zero spam. Folosim emailul doar pentru backup și sincronizare — nimic altceva.</p>

    <!-- Dismiss non-blocant (ascuns la a doua deschidere via JS) -->
    <button class="email-capture-dismiss" id="btn-email-dismiss">Nu acum</button>
  </div>
</div>
```

### CSS adițional pentru butonul de dismiss (adaugă în `popup.css`):

```css
.email-capture-dismiss {
  background: none;
  border: none;
  color: var(--text-muted, #888);
  font-size: 12px;
  cursor: pointer;
  margin-top: 8px;
  padding: 4px 0;
  text-decoration: underline;
  display: block;
  width: 100%;
  text-align: center;
}

.email-capture-dismiss:hover {
  color: var(--text-secondary, #aaa);
}

.email-capture-overlay.blocking .email-capture-backdrop {
  /* Ensure backdrop is not clickable in blocking mode */
  pointer-events: none;
}
```

---

## 4. Copy Overlay — Detalii & Raționale

| Element | Copy actual | Copy nou | Motiv |
|---|---|---|---|
| **Titlu** | „Welcome to Lead Excavator" | „Primul tău scan gata în 60 de secunde" | Promite un rezultat concret, nu o bună-venire generică |
| **Subtext** | „Enter your email to sync your plan, history and referral rewards across devices." | „Emailul salvează istoricul scanărilor și contactele dacă extensia se resetează. Fără el, pierzi tot la primul update." | Explică consecința reală (crash recovery), nu beneficii abstracte |
| **Placeholder** | `your@email.com` | `email@agentia.ro` | Specific pentru audiența B2B română; crează recunoaștere imediată |
| **CTA** | „Continue →" | „Salvează și începe scanarea →" | Orientat pe acțiune; conectează email cu acțiunea dorită |
| **Sub-buton** | „We never share your email. Used only to sync your plan." | „Zero spam. Folosim emailul doar pentru backup și sincronizare — nimic altceva." | „Zero spam" elimină direct obiecția; „nimic altceva" e categoric |

---

## 5. Onboarding Steps — Copy Rescris

### Înlocuiește blocul `#onboarding-overlay` (liniile 709–748) în `popup.html`:

```html
<div class="onboarding-overlay" id="onboarding-overlay">
  <div class="onboarding-backdrop"></div>
  <button class="onboarding-skip" id="onboarding-skip">Sari peste</button>

  <!-- PASUL 1: demonstrează primul scan în 10 secunde -->
  <div class="tip-bubble" id="tip-1" style="top: 220px; left: 16px; right: 16px;">
    <div class="tip-step">1 / 3</div>
    <p class="tip-title">Apasă „Scan page" — acum, pe pagina asta</p>
    <p class="tip-desc">În mai puțin de 10 secunde vezi toate emailurile și telefoanele de pe pagina curentă. Nu configura nimic — doar apasă.</p>
    <div class="tip-footer">
      <div class="tip-dots">
        <span class="tip-dot active"></span>
        <span class="tip-dot"></span>
        <span class="tip-dot"></span>
      </div>
      <button class="tip-next" data-to="2">Următor →</button>
    </div>
    <div class="tip-arrow tip-arrow-up" style="left: 50px;"></div>
  </div>

  <!-- PASUL 2: History + Tags ca sistem personal care crește în valoare -->
  <div class="tip-bubble" id="tip-2" style="top: 300px; left: 16px; right: 16px; display:none">
    <div class="tip-step">2 / 3</div>
    <p class="tip-title">History și Tags — baza ta de date care crește singură</p>
    <p class="tip-desc">Fiecare scan se salvează automat în History. Cu Tags poți organiza contactele pe campanii, industrii sau statusuri — cu cât scanezi mai mult, cu atât sistemul devine mai valoros.</p>
    <div class="tip-footer">
      <div class="tip-dots">
        <span class="tip-dot"></span>
        <span class="tip-dot active"></span>
        <span class="tip-dot"></span>
      </div>
      <button class="tip-next" data-to="3">Următor →</button>
    </div>
    <div class="tip-arrow tip-arrow-up" style="left: 50px;"></div>
  </div>

  <!-- PASUL 3: Export în Google Sheets ca legătură cu workflow-ul existent -->
  <div class="tip-bubble" id="tip-3" style="bottom: 90px; left: 16px; right: 16px; display:none">
    <div class="tip-step">3 / 3</div>
    <p class="tip-title">Exportă direct în Google Sheets — în workflow-ul tău existent</p>
    <p class="tip-desc">Un click trimite contactele în spreadsheet-ul pe care îl folosești deja — fără copiere manuală, fără import, fără fișiere intermediare.</p>
    <div class="tip-footer">
      <div class="tip-dots">
        <span class="tip-dot"></span>
        <span class="tip-dot"></span>
        <span class="tip-dot active"></span>
      </div>
      <button class="tip-next tip-done" data-to="done">Am înțeles — să începem ✓</button>
    </div>
    <div class="tip-arrow tip-arrow-down" style="left: 50px;"></div>
  </div>

</div>
```

---

## 6. Onboarding Steps — Tabel comparativ

| Pas | Titlu vechi | Titlu nou | Schimbare cheie |
|---|---|---|---|
| **1** | „Scan any website instantly" | „Apasă „Scan page" — acum, pe pagina asta" | Demonstrează acțiunea concretă (imperativ + urgență), nu explică generic |
| **2** | „Have a list of websites?" | „History și Tags — baza ta de date care crește singură" | Pune accentul pe valoarea care se acumulează în timp (stickiness), nu pe feature-ul CSV |
| **3** | „Your contacts are always saved" | „Exportă direct în Google Sheets — în workflow-ul tău existent" | Conectează cu unealta pe care utilizatorul o folosește deja (nu vinde un feature izolat) |

---

## 7. Rezumat implementare — Checklist

- [ ] Adaugă `le_email_dismissed` în `_storageGet` din `initOnboarding()`
- [ ] Înlocuiește `initOnboarding()` și `_tryAutoEmail()` cu versiunile din secțiunea 2
- [ ] Adaugă handler `btn-email-dismiss` în `popup.js`
- [ ] Înlocuiește HTML-ul `#email-capture-overlay` cu varianta din secțiunea 3
- [ ] Înlocuiește HTML-ul `#onboarding-overlay` cu varianta din secțiunea 5
- [ ] Adaugă CSS-ul pentru `.email-capture-dismiss` în `popup.css`
- [ ] Testează: prima deschidere → dismiss funcționează → a doua deschidere → overlay blocant
