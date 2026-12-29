import { describe, expect, test } from 'vitest'

import { buildRunSummary } from '../src/game/run-summary.js'

describe('post-run summary', () => {
  test('prioritizes banked rewards, personal improvement, and the next action', () => {
    expect(buildRunSummary({
      stars: 7,
      journeyBonus: 2,
      weeklyBonus: 3,
      distance: 240,
      previousBest: 210,
      maxCombo: 4,
      reason: 'Hit a kite',
    })).toEqual({
      bankedStars: 12,
      improvementMeters: 30,
      maxCombo: 4,
      reason: 'Hit a kite',
      walletAfterRun: 12,
      focusUpgradeId: null,
      nextActionKind: 'spend',
      ctaLabel: 'Spend 12★ in Hangar',
      nextAction: 'Spend 12★ in Upgrades or fly again',
    })
  })

  test('steers starless runs toward flying again without a hangar spend CTA', () => {
    expect(buildRunSummary({ stars: 0, distance: 40, previousBest: 90, maxCombo: 1 })).toMatchObject({
      bankedStars: 0,
      nextActionKind: 'fly',
      ctaLabel: 'Fly Again',
      nextAction: 'Fly again and bank your first star',
    })
  })

  test('names the cheapest affordable upgrade when the wallet can buy', () => {
    expect(buildRunSummary({
      stars: 4,
      walletAfterRun: 14,
      affordableUpgrades: [
        { id: 'lift', name: 'Lift Crease', cost: 10 },
        { id: 'handling', name: 'Fold Handling', cost: 10 },
        { id: 'magnet', name: 'Star Magnet', cost: 25 },
      ],
    })).toMatchObject({
      bankedStars: 4,
      walletAfterRun: 14,
      focusUpgradeId: 'handling',
      nextActionKind: 'spend',
      ctaLabel: 'Buy Fold Handling · 10★',
      nextAction: 'Buy Fold Handling for 10★ or fly again',
    })
  })

  test('nudges Hangar when stars banked but nothing is affordable yet', () => {
    expect(buildRunSummary({
      stars: 3,
      walletAfterRun: 3,
      affordableUpgrades: [],
    })).toMatchObject({
      bankedStars: 3,
      walletAfterRun: 3,
      focusUpgradeId: null,
      nextActionKind: 'hangar',
      ctaLabel: 'Hangar · 3★',
      nextAction: 'Banked 3★ · keep flying toward an upgrade',
    })
  })

  test('practice and authored routes cannot claim a distance personal best', () => {
    expect(buildRunSummary({ distance: 550, previousBest: 90, recordEligible: false }).improvementMeters).toBe(0)
    expect(buildRunSummary({ distance: 550, previousBest: 90, recordEligible: true }).improvementMeters).toBe(460)
  })

  test('names the next attainable fold and its exact wallet shortfall', () => {
    expect(buildRunSummary({
      stars: 3, walletAfterRun: 6, affordableUpgrades: [],
      remainingUpgrades: [{ id: 'lift', name: 'Lift Crease', cost: 12 }, { id: 'handling', name: 'Fold Handling', cost: 10 }],
    })).toMatchObject({
      focusUpgradeId: 'handling',
      nextAction: '4★ to Fold Handling · keep flying',
      ctaLabel: 'Hangar · 6★',
    })
  })

  test('a complete workshop points toward records rather than nonexistent upgrades', () => {
    expect(buildRunSummary({
      stars: 5, walletAfterRun: 80, affordableUpgrades: [], remainingUpgrades: [],
    })).toMatchObject({
      nextActionKind: 'fly',
      focusUpgradeId: null,
      ctaLabel: 'Fly Again',
      nextAction: 'Every fold mastered · chase your next record',
    })
  })
})

test('the next affordable goal skips locked upgrades even if their price is lower', () => {
  const sum = buildRunSummary({
    walletAfterRun: 4,
    remainingUpgrades: [
      { id: 'salvo', name: 'Salvo', cost: 3, requirementMet: false },
      { id: 'weapon', name: 'Ink darts', cost: 12, requirementMet: true },
    ],
  })
  expect(sum.focusUpgradeId).toBe('weapon')
  expect(sum.nextAction).toContain('8★')
})
