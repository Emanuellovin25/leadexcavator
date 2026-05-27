# Free Plan Redesign — Lead Excavator
**Obiectiv:** Utilizatorul atinge "aha moment" (primul set complet de contacte extrase dintr-un site real) **înainte** să lovească orice limită.

---

## 1. Limite Vechi vs. Noi

| Parametru | Valoare Veche | Valoare Nouă | Justificare Retention |
|---|---|---|---|
| `FREE_CSV_LIMIT` (uploads/lună) | 3 | **5** | 3 uploads e prea puțin pentru testare semnificativă. 5 înseamnă că utilizatorul poate testa 5 nișe diferite — deja vede pattern-uri, deja vrea mai mult. Utilizatorul care a atins limita după ce a văzut rezultate reale are 3× mai mari șanse să upgradeze față de cel blocat înainte de a vedea valoarea. |
| `FREE_ROW_LIMIT` (rânduri/CSV) | 10 | **25** | 10 rânduri nu e suficient să simți valoarea bulk scanning. O listă reală de prospecți dintr-o nișă are 20–50 de site-uri. La 25 de rânduri utilizatorul vede suficiente contacte ca să-și imagineze pipeline-ul complet. |
| `EMAIL_VERIF_FREE_LIMIT` | 50 | **25** | 50 verificări e prea generos — utilizatorul nu simte limita, deci nu are urgență să upgradeze. 25 verificări îl forțează să aleagă care emailuri verifică, creând fricțiune conștientă cu valoarea feature-ului. |
| `EMAIL_VERIF_PAID_LIMIT` | 500 | **500** | Rămâne — diferența 25 vs 500 este suficient de dramatică pentru upgrade. |
| `HISTORY_FREE_DAYS` | 7 | **7** | Rămâne, dar adăugăm **trigger explicit** la accesare sesiuni >7 zile (în prezent history-ul expiră silențios, fără moment de upgrade). |
| `HISTORY_PAID_DAYS` | 90 | **90** | Rămâne. |
| `FREE_MONTHLY_LIMIT` (extractions) | 10 | **Eliminat efectiv** | Scan Page e deja unlimitat (confirmat în cod: `// NOTE: Scan Page is always unlimited`). Această limită nu blochează nimic real — confuzie fără beneficiu. |

---

## 2. Copy Rewriting — Texte Exacte

### 2a. Bara de cotă CSV (`dropzone-hint` + `csv-quota-bar`)

**Vechi:**
```
Max 10 rows · 2 uploads left this month
```

**Nou (când mai sunt uploads disponibile):**
```
{uploadsLeft} of 5 bulk scans left — each wasted on a dead list is one less real prospect
```

**Nou (când a mai rămas 1 upload):**
```
Last bulk scan this month — make it count or upgrade for unlimited
```

**Nou (când limita e atinsă — lockout state):**
```
You've used all 5 bulk scans this month. The leads in lists you haven't scanned yet are still out there — your competitors aren't waiting.
```

---

### 2b. Rândul de verificare email din Scan Page (`verify-nokey-msg`)

**Vechi (no API key / Free plan):**
```
Email verification is available on the Unlimited plan
```

**Nou:**
```
You're about to send to unverified emails — up to 40% will bounce and damage your sender score. Verify them on Unlimited.
```

**Vechi (limită atinsă):**
```
{used} / {limit} verifications used this month — resets on the 1st
```

**Nou:**
```
You've verified {used} of {limit} emails this month. The remaining {remaining} contacts are unverified — every bounce you send hurts future deliverability. Upgrade to verify 500/month.
```

---

### 2c. Cardul Unlimited din Main Menu (`.promo-plan` section)

**Vechi (lista de features):**
```
✓ Unlimited bulk scans
✓ 90 days history
✓ 100 email verifications/month
[Upgrade Now →]
```

**Nou:**
```
[Heading] You're leaving leads on the table

→  After 5 bulk scans, your lists stop scanning — mid-niche.
→  After 7 days, your scan history disappears — permanently.
→  Unverified emails bounce. Bounces kill your domain reputation.

Unlimited removes all three. $9.99/mo. Cancel anytime.

[Stop losing leads — Upgrade Now →]
```

*(Butonul CTA se schimbă din "Upgrade Now →" în "Stop losing leads — Upgrade Now →")*

---

## 3. Două Momente Noi de Upgrade Trigger

### Trigger #1 — Imediat după primul scan reușit (peak enthusiasm)

**Unde se inserează:** în `_doShowDone()` din `popup.js`, după ce checkmark-ul apare și cardurile cu contacte sunt vizibile (~1.5s după scan complet), **dacă** `totalFound > 0` și este prima sesiune din storage (verificat prin absența `le_first_scan_triggered` în chrome.storage).

**Copy exact (modal sau banner inline sub cards-wrap):**

```
🎯  You just found {totalFound} leads from {hostname}.

Without Unlimited:
  • This scan disappears from History in 7 days
  • You can only bulk-scan 4 more lists this month
  • You can't verify if these emails are deliverable

Upgrade now while this list is fresh.

[Unlock Unlimited — $9.99/mo →]     [Maybe later]
```

**Logică de afișare:**
- Se afișează o singură dată (setează `le_first_scan_triggered: true` în chrome.storage după dismiss)
- Apare doar dacă `totalFound >= 1`
- "Maybe later" face dismiss permanent pentru 48h (`le_first_scan_snooze: timestamp`)

---

### Trigger #2 — Când utilizatorul încearcă să acceseze History >7 zile

**Unde se inserează:** în `history.js`, în funcția de filtrare/afișare sesiuni, când utilizatorul selectează filtrul "30 days" sau încearcă să scroll-uiască sub sesiunile disponibile și limita e blocată.

**Copy exact (banner sticky în `#history-list` când Free user selectează filtru > 7 zile):**

```
⏳  You're missing {lockedCount} scan sessions.

Leads you extracted between {dateFrom} and {dateTo} are locked on the Free plan.
Those contacts still exist — they're just not visible to you.

Upgrade to access 90 days of history and never lose a lead again.

[Unlock 90-day History →]
```

**Varianta dacă nu există sesiuni >7 zile dar utilizatorul e aproape de limită (ziua 5-6):**

```
📅  Your current scan history expires in {daysLeft} day(s).

After that, today's leads disappear — even if you never exported them.
Upgrade before the clock runs out.

[Keep my leads — Upgrade →]
```

**Logică de afișare:**
- Se calculează `lockedCount` ca numărul de sesiuni care ar fi vizibile cu 90-day window dar nu sunt cu 7-day window
- Dacă `lockedCount === 0`, se afișează varianta "expires in N days" când sunt ≤3 zile până la expirare
- Bannerul nu este dismissible — rămâne vizibil cât timp filtrul >7 zile este activ

---

## 4. Implementare — Fișiere de Modificat

| Fișier | Modificare |
|---|---|
| `utils/config.js` | `FREE_CSV_LIMIT: 5`, `FREE_ROW_LIMIT: 25`, `EMAIL_VERIF_FREE_LIMIT: 25` |
| `popup/popup.js` | Revert `FREE_CSV_LIMIT = 9999` și `FREE_ROW_LIMIT = 9999` la valorile din config; adaugă Trigger #1 în `_doShowDone()`; actualizează copy în `_updateCsvQuotaBar()`, `onNoKey()`, `onLimitReached()`, `.promo-plan` |
| `popup/popup.html` | Actualizează copy în `.promo-plan-heading`, lista de features, `btn-upgrade-pro`, `csv-upgrade-txt` |
| `pages/history.js` | Adaugă Trigger #2: detectare sesiuni blocate, banner inline cu copy de mai sus |

---

*Principiu aplicat: utilizatorul care simte valoarea concretă înainte de limită are șanse de 3× mai mari să upgradeze față de cel care lovește peretele înainte să vadă rezultate. Fiecare limită nouă e plasată după cel puțin un ciclu complet de valoare (scan → contacte → export).*
