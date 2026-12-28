/**
 * Small, code-addressable art contract for Journey stamps.
 * The pictures stay presentation-only; gameplay state still
 * refers to the stable zone id and route stamp id.
 */
export const ZONE_STAMP_SPRITES = Object.freeze({
  city: 'city',
  harbor: 'harbor',
  storm: 'storm',
  sunset: 'sunset',
  aurora: 'aurora',
  midnight: 'midnight',
  dawn: 'dawn',
  reef: 'reef',
  desk: 'desk',
})

const ZONE_STAMP_NAMES = Object.freeze({
  city: 'Paper City',
  harbor: 'Cloud Harbor',
  storm: 'Storm Scrapyard',
  aurora: 'Aurora Washi',
  sunset: 'Golden Fold',
  midnight: 'Midnight Origami',
  dawn: 'First Light',
  reef: 'Coral Deep',
  desk: 'Giant’s Desk',
})

export function stampSpriteZone(zoneId = 'city') {
  return ZONE_STAMP_SPRITES[zoneId] || 'city'
}

export function routeRiskLabel(config = {}) {
  if (config.risk === 'risky') return `SHORTCUT · ${(Number(config.rewardMultiplier) || 0).toFixed(2)}×`
  if (config.risk === 'safe') return `SCENIC · ${(Number(config.rewardMultiplier) || 0).toFixed(2)}×`
  return 'OPEN AIR'
}

export function zoneStampLabel(zoneName = 'Paper City') {
  return `${ZONE_STAMP_NAMES[zoneName] || zoneName} stamp`
}
