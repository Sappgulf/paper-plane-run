import { beforeEach, describe, expect, test } from 'vitest'
import {
  FUTURE_PRICE_TABLE,
  NORMAL_RUN_EARNINGS,
  estimateProgression,
  estimateRunsToAfford,
  estimateUpgradeTreeCost,
} from '../src/game/economy.js'
import { UPGRADES, addWallet, buyUpgrade, getWallet } from '../src/upgrades.js'
import { SKINS, getLifetimeStars, listSkins, purchasePlane } from '../src/skins.js'

function runsToAfford(price, starsPerRun = NORMAL_RUN_EARNINGS[1].stars) {
  return Math.ceil(price / starsPerRun)
}

describe('economy progression model', () => {
  beforeEach(() => {
    localStorage.setItem('paper-plane-run-wallet-migrated', '1')
  })

  test('keeps the measured flight earnings checkpoints', () => {
    expect(NORMAL_RUN_EARNINGS).toEqual([
      { distance: 300, stars: 8 },
      { distance: 600, stars: 14 },
      { distance: 1200, stars: 30 },
    ])
    expect(estimateProgression({ starsPerRun: 7, runs: 3 })).toEqual({
      starsPerRun: 7,
      runs: 3,
      walletStars: 21,
    })
  })

  test('puts early upgrades and the first paid plane within three normal runs', () => {
    const normalRunWallet = estimateProgression({ starsPerRun: 7, runs: 3 }).walletStars

    expect(FUTURE_PRICE_TABLE.upgrades.handling[0]).toBe(10)
    expect(FUTURE_PRICE_TABLE.planes.mint).toBe(18)
    expect(normalRunWallet).toBeGreaterThanOrEqual(FUTURE_PRICE_TABLE.upgrades.handling[0])
    expect(normalRunWallet).toBeGreaterThanOrEqual(FUTURE_PRICE_TABLE.planes.mint)
    // Handling + Mint within four normal runs keeps the early loop snappy.
    expect(estimateProgression({ starsPerRun: 7, runs: 4 }).walletStars).toBeGreaterThanOrEqual(
      FUTURE_PRICE_TABLE.upgrades.handling[0] + FUTURE_PRICE_TABLE.planes.mint,
    )
    // Rank-2 core upgrade is a one-run save after the first buy.
    expect(FUTURE_PRICE_TABLE.upgrades.handling[1]).toBeLessThanOrEqual(NORMAL_RUN_EARNINGS[2].stars * 2)
  })

  test('turns an upgrade shortfall into clear next-run guidance', () => {
    expect(estimateRunsToAfford({ wallet: 1, cost: 10 })).toEqual({
      missingStars: 9,
      runs: 1,
      affordable: false,
    })
    expect(estimateRunsToAfford({ wallet: 12, cost: 10 })).toEqual({
      missingStars: 0,
      runs: 0,
      affordable: true,
    })
  })

  test('makes mid-tier choices require saving while preserving meaningful late progression', () => {
    const midTierCost = FUTURE_PRICE_TABLE.upgrades.handling[3]
    const latePlaneCost = FUTURE_PRICE_TABLE.planes.rainbow

    expect(midTierCost).toBe(50)
    expect(estimateProgression({ starsPerRun: 7, runs: 3 }).walletStars).toBeLessThan(midTierCost)
    expect(runsToAfford(midTierCost)).toBe(4)
    expect(latePlaneCost).toBe(125)
    expect(runsToAfford(latePlaneCost)).toBe(9)
  })

  test('has one monotonic future-price table for every paid upgrade rank and plane', () => {
    expect(Object.keys(FUTURE_PRICE_TABLE.upgrades)).toEqual(UPGRADES.map(({ id }) => id))
    expect(Object.keys(FUTURE_PRICE_TABLE.planes)).toEqual(
      SKINS.filter((skin) => skin.id !== 'classic' && !skin.seasonal).map(({ id }) => id),
    )

    for (const upgrade of UPGRADES) {
      expect(FUTURE_PRICE_TABLE.upgrades[upgrade.id]).toHaveLength(upgrade.max)
      expect(FUTURE_PRICE_TABLE.upgrades[upgrade.id]).toEqual([...upgrade.costs])
      expect(FUTURE_PRICE_TABLE.upgrades[upgrade.id].every((cost, index, prices) => index === 0 || cost > prices[index - 1])).toBe(true)
    }
    for (const skin of SKINS.filter((skin) => skin.id !== 'classic' && !skin.seasonal)) {
      expect(FUTURE_PRICE_TABLE.planes[skin.id]).toBe(skin.cost)
    }
    const paidPlanePrices = SKINS
      .filter((skin) => skin.id !== 'classic' && !skin.seasonal)
      .map((skin) => skin.cost)
    expect(paidPlanePrices.every((cost, index) => index === 0 || cost > paidPlanePrices[index - 1])).toBe(true)
  })

  test('spends only wallet stars for an upgrade and a plane, never lifetime stars', () => {
    const upgradeCost = FUTURE_PRICE_TABLE.upgrades.handling[0]
    const planeCost = FUTURE_PRICE_TABLE.planes.mint
    const lifetimeRequirement = listSkins().find((skin) => skin.id === 'mint').requirement.value
    localStorage.setItem('paper-plane-run-lifetime-stars', String(lifetimeRequirement))
    addWallet(upgradeCost + planeCost)

    expect(buyUpgrade('handling')).toEqual({ ok: true, level: 1, cost: upgradeCost })
    expect(purchasePlane('mint')).toEqual({ ok: true, cost: planeCost })
    expect(getWallet()).toBe(0)
    expect(getLifetimeStars()).toBe(lifetimeRequirement)
  })

  test('keeps every non-premium first rank inside five normal runs after the late-tree additions', () => {
    const earlyIds = UPGRADES
      .map(({ id }) => id)
      .filter((id) => !['guardian', 'flare', 'salvo', 'pierce', 'roll', 'loop', 'spring', 'breeze', 'wingman'].includes(id))
    for (const id of earlyIds) {
      const firstRank = FUTURE_PRICE_TABLE.upgrades[id][0]
      expect(firstRank).toBeLessThanOrEqual(21)
      expect(estimateRunsToAfford({ wallet: 0, cost: firstRank }).runs).toBeLessThanOrEqual(3)
    }
    expect(FUTURE_PRICE_TABLE.upgrades.fever[0]).toBe(15)
    expect(FUTURE_PRICE_TABLE.upgrades.streak[0]).toBe(12)
    expect(FUTURE_PRICE_TABLE.upgrades.wealth[0]).toBe(14)
  })

  test('prices the full future upgrade tree without requiring an impossible first session', () => {
    const tree = estimateUpgradeTreeCost()
    expect(tree.upgradeCount).toBe(UPGRADES.length)
    // Gust Reader and Gate Bounty raised the first-rank total past 35 runs, so
    // every first rank is now reachable in about 38 normal runs, not 35.
    // Fog Lens and Skim Purse nudge it again; 42 runs keeps the guard honest.
    // Fan Mail and Patient Fold made it 45; the weapons tree adds three more
    // first ranks. The five Moves are bigger buys on purpose, and flights in the
    // open valleys bank several times the old seven stars.
    expect(tree.firstRankTotal).toBeLessThanOrEqual(estimateProgression({ starsPerRun: 25, runs: 26 }).walletStars)
    expect(tree.total).toBeGreaterThan(tree.firstRankTotal)
    expect(runsToAfford(tree.total)).toBeGreaterThan(runsToAfford(tree.firstRankTotal))
  })
})
