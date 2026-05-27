# Faza 5 — Lead Graph smoke test

Checklist pentru **Faza 5 — Lead Graph improvements**.  
Rulează după ce toate task-urile 5.1–5.10 sunt implementate.

## Automated (obligatoriu)

- [x] `npm test` — toate testele trec (inclusiv `tests/graphify.test.js`)
- [x] `npm run lint` — fără erori noi

## Manual — reload extensie

1. Reload extensie în `chrome://extensions/`
2. Side panel → deschide **Lead Graph** (hero button)
3. Pagina se încarcă fără erori în console

## Scenarii graf

### Hub per contact (5.1)

- [ ] După scan **Google Maps** cu ≥2 business-uri: graf arată **noduri business separate**, nu un singur nod „Google Maps — N businesses”
- [ ] După **Bulk CSV** cu URL-uri diferite: noduri **per domeniu**, nu nod cu numele fișierului CSV

### Edges (5.2)

- [ ] Business GMaps cu website: nod business + nod domain + legătură
- [ ] Același telefon pe 2 domenii: edge dashed „shared phone” în legendă

### Social (5.3)

- [ ] Contact cu social links: nod **Social** conectat la hub
- [ ] Chip **Social** toggle ascunde/arată nodurile

### Retention (5.4)

- [ ] Badge **Free/Pro** în topbar Lead Graph
- [ ] Plan Free: sesiuni mai vechi de 14 zile nu apar în graf (dacă există în storage)

### Search & filtre (5.5–5.6)

- [ ] Search parțial email/domain → nod selectat + panel
- [ ] Period **Last 7 days** reduce nodurile vs All time
- [ ] Source **Maps only** → doar business-uri GMaps
- [ ] Dezactivare chip **Invalid** → emailuri invalid ascunse

### Panel (5.7)

- [ ] Click business GMaps: adresă, website clickable, sursă scan
- [ ] Copy email/phone funcționează

### Dashboard (5.8)

- [ ] **Usage Dashboard** → buton **Open Graph** deschide Lead Graph cu date

## Smoke Faza 0 (regresie)

- [ ] Side panel open/close
- [ ] Scan Page + History + Settings + Dashboard standalone

## Rezultat

| Data | Tester | npm test | lint | Manual | Notă |
|------|--------|----------|------|--------|------|
| 2026-05-27 | agent | PASS | PASS | pending Chrome | Faza 5 implementată |
