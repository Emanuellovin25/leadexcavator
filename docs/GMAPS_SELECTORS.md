# Google Maps — Selector Registry (Faza 8)

Reference for maintaining [`content/gmaps-content.js`](../content/gmaps-content.js) when Google Maps changes its DOM.

## Stable anchors (prefer these)

| Purpose | Selector / pattern | Notes |
|---------|-------------------|--------|
| Place links | `a[href*="/maps/place/"]` | Primary collection path in Phase 1 |
| Place link alt | `a.hfpxzc` | Common on listing cards |
| Website | `a[data-item-id="authority"]` | Semantic Maps ID |
| Phone | `a[href^="tel:"]`, `[data-item-id^="phone:"]` | Panel + listing |
| Address | `[data-item-id="address"]`, `[data-item-id="oloc"]` | Panel |
| Feed | `div[role="feed"]` | Results scroll container |
| JSON-LD | `<script type="application/ld+json">` | Phase 2 fetch parse |

## Brittle (fallback only)

| Purpose | Selector | Update in |
|---------|----------|-----------|
| Card container | `div.Nv2PK` | `Config.GMAPS_SELECTORS.cardClass` |
| Card name | `.qBF1Pd`, `.fontHeadlineSmall` | `_extractCardName()` |
| Panel title | `h1.DUwDvf`, `.fontHeadlineLarge` | `Config.GMAPS_SELECTORS.panelTitle` |
| Panel body text | `.Io6YTe`, `.fontBodyMedium` | `Config.GMAPS_SELECTORS.panelBody` |
| End of scroll | `.HlvSq`, `.lXJj5c`, `.PbZDve` | `Config.GMAPS_SELECTORS.endOfList` + i18n text |

## Collection strategy order

1. **Phase 1 scroll** — count unique `a[href*="/maps/place/"]` (no card class required)
2. **Phase 2 fetch** — parse place page HTML via [`utils/gmaps-parse.js`](../utils/gmaps-parse.js)
3. **Phase 3 click** — `findCardByHref()` → `_collectCards()` (5 strategies) → click place link

## Status dot (green / grey)

| Dot | Meaning |
|-----|---------|
| **Grey** | Maps listing only (name / phone from Google Maps). Website not crawled yet, or crawl found nothing. |
| **Green** | Website crawl returned **at least one** contact: a single email **or** a single phone **or** a social link — no need for all three. |

Green is **not** set for Maps-only phone/social data before Phase 3 website crawl completes.

All timing/caps live in [`utils/config.js`](../utils/config.js) under `GMAPS_*`.

## Tests

Run `npm test -- tests/gmaps-parse.test.js` after changing HTML parsing patterns.
