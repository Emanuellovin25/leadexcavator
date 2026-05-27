/**
 * FETCH_URL priority tiers (Faza 6.49) — contact pages before about, before generic/rest.
 * Higher number = scheduled sooner when the service worker queue has free slots.
 */
export const FETCH_PRIORITY = {
  CONTACT: 3,
  ABOUT:   2,
  PAGE:    1,
  PROBE:   0,
};

const CONTACT_KW = ['contact', 'reach', 'touch', 'get-in-touch'];
const ABOUT_KW   = ['about', 'team', 'staff', 'people'];

/**
 * @param {string} url
 * @param {'probe'|'page'|undefined} fetchKind
 * @param {number|undefined} explicit — optional override from caller
 * @returns {number}
 */
export function resolveFetchPriority(url, fetchKind, explicit) {
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
  if (fetchKind === 'probe') return FETCH_PRIORITY.PROBE;

  const lower = String(url || '').toLowerCase();
  if (CONTACT_KW.some(k => lower.includes(k))) return FETCH_PRIORITY.CONTACT;
  if (ABOUT_KW.some(k => lower.includes(k))) return FETCH_PRIORITY.ABOUT;
  return FETCH_PRIORITY.PAGE;
}
