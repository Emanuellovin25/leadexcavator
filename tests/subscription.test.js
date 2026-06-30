import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { computeAccess, KEYS, isUnlimited } = globalThis.Subscription;

const NOW = new Date('2026-05-27T12:00:00.000Z');
const FUTURE = '2026-06-27T12:00:00.000Z';
const PAST = '2026-04-27T12:00:00.000Z';

/** @param {Record<string, unknown>} overrides */
function storage(overrides = {}) {
  return { ...overrides };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

/* ════════════════════════════════════════════════════════════
   GLOBAL UNLOCK CONTRACT
   All plan limits removed (subscription.js UNLOCK_ALL = true):
   computeAccess() resolves to lifetime Unlimited for ANY storage
   shape, and isUnlimited() is always true.
═══════════════════════════════════════════════════════════════ */

describe('Subscription.computeAccess — global unlock', () => {
  const cases = {
    'empty storage': storage(),
    'explicit free plan': storage({ [KEYS.PLAN]: 'free' }),
    'expired referral bonus': storage({ [KEYS.PLAN]: 'unlimited', [KEYS.BONUS_EXP]: PAST }),
    'canceled sub + expired bonus': storage({
      [KEYS.PLAN]: 'unlimited_paid',
      [KEYS.SUB_STATUS]: 'canceled',
      [KEYS.SUB_ENDS_AT]: PAST,
      [KEYS.BONUS_EXP]: PAST,
    }),
    'active paid sub': storage({ [KEYS.PLAN]: 'unlimited_paid', [KEYS.SUB_STATUS]: 'active' }),
    'active referral bonus': storage({ [KEYS.PLAN]: 'unlimited', [KEYS.BONUS_EXP]: FUTURE }),
    'lifetime flag': storage({ [KEYS.LIFETIME]: true }),
  };

  for (const [label, data] of Object.entries(cases)) {
    it(`grants lifetime Unlimited access for ${label}`, () => {
      const status = computeAccess(data);
      expect(status).toMatchObject({
        hasAccess: true,
        source: 'stripe',
        plan: 'unlimited_paid',
        subscriptionStatus: 'lifetime',
        bonusExpiresAt: null,
        remainingDays: null,
      });
    });
  }
});

describe('Subscription.isUnlimited — always true', () => {
  it('returns true for AccessStatus objects regardless of hasAccess', () => {
    expect(isUnlimited({ hasAccess: true })).toBe(true);
    expect(isUnlimited({ hasAccess: false })).toBe(true);
  });

  it('returns true for any plan string, including free', () => {
    expect(isUnlimited('pro')).toBe(true);
    expect(isUnlimited('unlimited')).toBe(true);
    expect(isUnlimited('unlimited_paid')).toBe(true);
    expect(isUnlimited('free')).toBe(true);
  });

  it('returns true for raw storage maps and null', () => {
    expect(isUnlimited(storage({ [KEYS.PLAN]: 'unlimited_paid', [KEYS.SUB_STATUS]: 'active' }))).toBe(true);
    expect(isUnlimited(storage({ [KEYS.PLAN]: 'free' }))).toBe(true);
    expect(isUnlimited(null)).toBe(true);
  });
});
