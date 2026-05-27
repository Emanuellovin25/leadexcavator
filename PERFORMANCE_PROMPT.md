# Task: Optimize landing page performance — eliminate scroll lag on Mac

## Context
This is a B2B SaaS landing page (`index.html`) for a Chrome extension called Lead Excavator.
The page has severe scroll lag on Mac (tested in Chrome/Safari). Fix ALL performance issues.

## File to fix
`index.html` — the entire landing page is a single self-contained HTML file.

## Known performance problems to fix

### 1. Particle canvas — too expensive
- Current: animates continuously even when tab is not visible
- Fix: pause canvas animation with `document.addEventListener('visibilitychange', ...)`
- Fix: use `devicePixelRatio` correctly — avoid rendering at 2x on Retina if not needed
- Fix: cap particles at 60 max on desktop, 0 on mobile (disable canvas entirely on mobile)

### 2. Scroll blobs (#sb1, #sb2, #sb3)
- These use `backdrop-filter: blur()` — extremely expensive on scroll
- Fix: remove them entirely OR replace blur with a simple radial-gradient (no blur)
- CSS class `.scroll-blob` — find and eliminate `backdrop-filter` and `filter: blur()`

### 3. Mouse spotlight / parallax
- Currently updates on every mousemove — throttle with RAF (requestAnimationFrame)
- Pattern to use:
  ```js
  let rafPending = false;
  window.addEventListener('mousemove', (e) => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => { updateSpotlight(e); rafPending = false; });
  }, { passive: true });
  ```

### 4. Scroll event handlers
- ALL scroll listeners must use `{ passive: true }`
- Scroll progress bar, parallax, blob updates — throttle with RAF

### 5. CSS animations
- Marquee testimonials: use `will-change: transform` on `.marquee-track`
- All animated elements: use `transform` and `opacity` only (never `top`, `left`, `width` in animations)
- Add `will-change: transform` only to actively animating elements (marquee tracks)

### 6. IntersectionObserver
- Already implemented but verify all observers call `.unobserve()` after triggering
- Do NOT use IntersectionObserver with `threshold` arrays — use single value

### 7. Images / heavy assets
- Add `loading="lazy"` to any `<img>` tags
- Defer non-critical scripts with `defer` or move to end of `<body>`

### 8. CSS
- Remove any `transition` on properties that cause layout (width, height, padding)
- Transitions should only be on `transform`, `opacity`, `color`, `background-color`
- Remove `filter: blur()` from any element that moves on scroll

### 9. Mobile specific
- On screens < 768px: disable canvas particles entirely (don't even initialize)
- On screens < 768px: remove all `backdrop-filter` rules
- On screens < 768px: disable mouse spotlight/parallax

## What NOT to change
- Do not change any text content, layout, colors, or visual design
- Do not remove the marquee testimonials animation
- Do not remove the scroll reveal animations (IntersectionObserver reveals)
- Do not change `dashboard.html`

## How to test
After changes, open `index.html` locally in Chrome → open DevTools → Performance tab → record while scrolling. There should be no frames above 16ms (60fps).

## Deliverable
Overwrite `index.html` with the optimized version. No other files need to change.
