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

describe('Subscription.computeAccess — free plan', () => {
  it('returns free when storage is empty', () => {
    const status = computeAccess(storage());
    expect(status).toMatchObject({
      hasAccess: false,
      source: 'free',
      plan: 'free',
      subscriptionStatus: null,
      bonusExpiresAt: null,
      remainingDays: null,
    });
  });

  it('returns free for explicit free plan', () => {
    const status = computeAccess(storage({ [KEYS.PLAN]: 'free' }));
    expect(status.hasAccess).toBe(false);
    expect(status.source).toBe('free');
    expect(status.plan).toBe('free');
  });
});

describe('Subscription.computeAccess — founder lifetime', () => {
  it('grants access when le_lifetime_access is true', () => {
    const status = computeAccess(storage({ [KEYS.LIFETIME]: true }));
    expect(status).toMatchObject({
      hasAccess: true,
      source: 'stripe',
      plan: 'unlimited_paid',
      subscriptionStatus: 'lifetime',
      remainingDays: null,
    });
  });

  it('grants access when subscription_status is lifetime', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'lifetime',
      }),
    );
    expect(status.hasAccess).toBe(true);
    expect(status.subscriptionStatus).toBe('lifetime');
  });
});

describe('Subscription.computeAccess — Stripe unlimited_paid', () => {
  it('grants access for active subscription', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'active',
      }),
    );
    expect(status).toMatchObject({
      hasAccess: true,
      source: 'stripe',
      plan: 'unlimited_paid',
      subscriptionStatus: 'active',
    });
  });

  it('grants access during past_due grace period', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'past_due',
      }),
    );
    expect(status.hasAccess).toBe(true);
    expect(status.subscriptionStatus).toBe('past_due');
  });

  it('grants access when canceled but still within billing period', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'canceled',
        [KEYS.SUB_ENDS_AT]: FUTURE,
      }),
    );
    expect(status).toMatchObject({
      hasAccess: true,
      source: 'stripe',
      plan: 'unlimited_paid',
      subscriptionStatus: 'canceled',
    });
  });

  it('falls back to referral bonus after canceled sub lapses', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'canceled',
        [KEYS.SUB_ENDS_AT]: PAST,
        [KEYS.BONUS_EXP]: FUTURE,
      }),
    );
    expect(status).toMatchObject({
      hasAccess: true,
      source: 'referral',
      plan: 'unlimited',
      subscriptionStatus: 'canceled',
      remainingDays: 31,
    });
    expect(status.bonusExpiresAt).toEqual(new Date(FUTURE));
  });

  it('returns free when canceled sub and bonus both expired', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: 'canceled',
        [KEYS.SUB_ENDS_AT]: PAST,
        [KEYS.BONUS_EXP]: PAST,
      }),
    );
    expect(status).toMatchObject({
      hasAccess: false,
      source: 'free',
      plan: 'free',
      subscriptionStatus: 'canceled',
    });
  });

  it('optimistically grants access for unknown/null Stripe status', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited_paid',
        [KEYS.SUB_STATUS]: null,
      }),
    );
    expect(status.hasAccess).toBe(true);
    expect(status.source).toBe('stripe');
  });
});

describe('Subscription.computeAccess — referral bonus', () => {
  it('grants access while bonus is active', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited',
        [KEYS.BONUS_EXP]: FUTURE,
      }),
    );
    expect(status).toMatchObject({
      hasAccess: true,
      source: 'referral',
      plan: 'unlimited',
      subscriptionStatus: null,
      remainingDays: 31,
    });
  });

  it('returns free when referral bonus expired', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited',
        [KEYS.BONUS_EXP]: PAST,
      }),
    );
    expect(status).toMatchObject({
      hasAccess: false,
      source: 'free',
      plan: 'free',
    });
    expect(status.bonusExpiresAt).toEqual(new Date(PAST));
  });

  it('ceil partial days for remainingDays', () => {
    const status = computeAccess(
      storage({
        [KEYS.PLAN]: 'unlimited',
        [KEYS.BONUS_EXP]: '2026-05-28T00:00:00.000Z',
      }),
    );
    expect(status.remainingDays).toBe(1);
  });
});

describe('Subscription.isUnlimited', () => {
  it('reads hasAccess from AccessStatus objects', () => {
    expect(isUnlimited({ hasAccess: true })).toBe(true);
    expect(isUnlimited({ hasAccess: false })).toBe(false);
  });

  it('accepts legacy plan strings', () => {
    expect(isUnlimited('pro')).toBe(true);
    expect(isUnlimited('unlimited')).toBe(true);
    expect(isUnlimited('unlimited_paid')).toBe(true);
    expect(isUnlimited('free')).toBe(false);
  });

  it('delegates to computeAccess for raw storage maps', () => {
    expect(
      isUnlimited(
        storage({
          [KEYS.PLAN]: 'unlimited_paid',
          [KEYS.SUB_STATUS]: 'active',
        }),
      ),
    ).toBe(true);
    expect(isUnlimited(storage({ [KEYS.PLAN]: 'free' }))).toBe(false);
  });
});
