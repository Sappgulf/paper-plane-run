/**
 * What the sky is doing. Time moves on while you fly, and every place can have
 * rain, snow, wind or mist. All of it comes from the seed, so a shared route
 * has the same sky for everyone.
 */
import { hashString, mulberry32 } from '../rng.js'

export const TIMES = Object.freeze(['morning', 'day', 'dusk', 'night'])
/** The light each place was painted in. */
export const OWN_TIME = Object.freeze({ city: 'day', harbor: 'day', storm: 'dusk', sunset: 'dusk', aurora: 'night', midnight: 'night', dawn: 'morning', reef: 'day', desk: 'dusk' })

const LIKELY = {
  city: { clear: 5, rain: 3, snow: 2, wind: 2, mist: 2 }, harbor: { clear: 5, rain: 3, wind: 3, mist: 2, thunder: 1 },
  storm: { thunder: 5, rain: 2, wind: 2, clear: 2, mist: 1 }, sunset: { clear: 4, wind: 5, rain: 2, mist: 2 },
  aurora: { snow: 6, clear: 4, wind: 1, mist: 2 }, midnight: { clear: 5, mist: 3, snow: 2, rain: 2 }, dawn: { clear: 4, wind: 4, mist: 2, rain: 2 },
  reef: { clear: 6, wind: 3, mist: 2 }, desk: { clear: 6, wind: 2, mist: 2 },
}
/** How the air treats a paper plane in each kind of weather. */
export const AIR = Object.freeze({
  clear: { gust: 1, gold: 1, lift: 1 }, rain: { gust: 1.2, gold: 1.7, lift: 1 }, thunder: { gust: 1.8, gold: 2.3, lift: 1.15 },
  snow: { gust: 0.7, gold: 1.3, lift: 1.1 }, wind: { gust: 2.6, gold: 1.3, lift: 1.1 }, mist: { gust: 0.4, gold: 1.5, lift: 1 },
})
const WORDS = { rain: 'Rain', thunder: 'Thunder', snow: 'Snow', wind: 'Windy', mist: 'Mist' }
const LOCAL = { reef: { wind: 'Strong current', mist: 'Cloudy water' }, desk: { wind: 'A window is open', mist: 'Steamy' } }
const HOURS = { morning: 'Early morning', day: 'Bright day', dusk: 'Dusk', night: 'Night' }
export const skyWords = (sky, zone) => LOCAL[zone]?.[sky.weather] ?? (sky.weather === 'clear' ? HOURS[sky.from] : `${WORDS[sky.weather]}${sky.from === 'night' ? ' at night' : sky.from === 'dusk' ? ' at dusk' : sky.from === 'morning' ? ' at sunrise' : ''}`)

const next = (time, by = 1) => TIMES[(TIMES.indexOf(time) + by) % 4]

/** The sky over one leg: the light it opens in, the light it ends in, and the weather. */
export function skyFor({ seed, leg, zone, first = zone, kind = 'classic', twist = {} }) {
  if (kind === 'tutorial' || kind === 'layout' || kind === 'race') return { from: OWN_TIME[zone], to: OWN_TIME[zone], weather: 'clear' }
  const from = next(OWN_TIME[first], leg), to = next(from)
  let weather = null
  if (kind === 'journey') { if ((twist.windMul ?? 1) < 1) weather = 'wind'; else if ((twist.fogMul ?? 1) < 1) weather = 'mist' }
  if (!weather) {
    const r = mulberry32(hashString(`${seed}|sky|${leg}|${zone}`)), odds = Object.entries(LIKELY[zone])
    let at = r() * odds.reduce((sum, [, n]) => sum + n, 0)
    weather = odds.find(([, n]) => (at -= n) < 0)?.[0] ?? 'clear'
  }
  return { from, to, weather }
}
/** How far the light has turned at a point in the leg: it holds, turns, and holds again. */
export const turnOfLight = (through) => { const t = Math.min(1, Math.max(0, (through - 0.38) / 0.5)); return t * t * (3 - 2 * t) }

/* ---- light ---- */
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
const hex = (c) => (Math.round(Math.min(255, Math.max(0, c[0]))) << 16) | (Math.round(Math.min(255, Math.max(0, c[1]))) << 8) | Math.round(Math.min(255, Math.max(0, c[2])))
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)) }
const grade = (a, by) => hex(rgb(a).map((v, i) => (v * rgb(by)[i]) / 255))
const grey = (a, t) => { const p = rgb(a), l = p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15; return hex(p.map((v) => v + (l - v) * t)) }

const LIGHT = {
  morning: { skyTop: 0x7da2d6, skyMid: 0xf2c4b6, skyLow: 0xffe8bf, sunGlow: [0xffb98a, 0.95], sunDisc: 0xfff6dc, el: 0.13, sunCol: [0xffdcba, 1.62], ambSky: [0xcdd3f0, 0.95], ambGround: [0xe6b7a6, 0.66], night: 0.05, waterA: 0x5a8fae, waterB: 0xe0b9bd, cloud: 0xfff0e6, cloudShade: 0xe9b6b2, stars: 0, tint: 0xfff0ea, haze: 0xf4cdbd },
  day: { skyTop: 0x4f9bd0, skyMid: 0xb9dfea, skyLow: 0xf9efcd, sunGlow: [0xfff0c4, 0.7], sunDisc: 0xfffbe4, el: 0.33, sunCol: [0xfff1d8, 1.82], ambSky: [0xc4e2f4, 0.96], ambGround: [0xcdbf9c, 0.6], night: 0, waterA: 0x2a87a6, waterB: 0x6cc4ca, cloud: 0xffffff, cloudShade: 0xc6dce8, stars: 0, tint: 0xffffff, haze: 0xb7d8e2 },
  dusk: { skyTop: 0x4d528e, skyMid: 0xea8763, skyLow: 0xffca78, sunGlow: [0xff8644, 1.1], sunDisc: 0xffeba4, el: 0.085, sunCol: [0xffbb7e, 1.75], ambSky: [0xc79fb9, 0.8], ambGround: [0xb86d55, 0.56], night: 0.42, waterA: 0x7d4f6e, waterB: 0xe79a68, cloud: 0xffcf9f, cloudShade: 0xc56c70, stars: 0.12, tint: 0xffd2b4, haze: 0xd98a6c },
  night: { skyTop: 0x0e1537, skyMid: 0x2a3b70, skyLow: 0x7a80ad, sunGlow: [0xa4b6ff, 0.36], sunDisc: 0xfff3d6, el: 0.33, sunCol: [0xa8bbff, 1.12], ambSky: [0x7e90d2, 0.78], ambGround: [0x565b94, 0.52], night: 1, waterA: 0x1c2f63, waterB: 0x4f6db0, cloud: 0x5a699c, cloudShade: 0x2a335f, stars: 0.95, tint: 0x6e7bb4, haze: 0x4a5690 },
}
const dark = (t) => t === 'night'

/** The same place under another light, keeping as much of its own colour as that light allows. */
export function relight(p, own, time) {
  if (own === time) return p
  const L = LIGHT[time], keep = p.keep ? p.keep * (time === 'night' ? 0.36 : 1.25) : dark(own) === dark(time) ? 0.3 : 0.1, K = (k) => mix(L[k], p[k], keep), pair = (k) => [mix(L[k][0], p[k][0], keep), L[k][1]]
  const side = p.sunView[0] < 0 ? -1 : 1
  return {
    ...p, skyTop: K('skyTop'), skyMid: K('skyMid'), skyLow: K('skyLow'), sunGlow: pair('sunGlow'), sunDisc: L.sunDisc, sunView: p.roof ? p.sunView : [side * (time === 'night' ? 0.42 : 0.36), L.el, -1],
    sunCol: pair('sunCol'), ambSky: pair('ambSky'), ambGround: pair('ambGround'), night: L.night,
    waterA: mix(L.waterA, p.waterA, dark(own) ? 0.1 : dark(time) ? 0.12 : 0.45), waterB: mix(L.waterB, p.waterB, dark(own) ? 0.1 : dark(time) ? 0.12 : 0.45),
    cloud: mix(L.cloud, p.cloud, keep * 0.6), cloudShade: mix(L.cloudShade, p.cloudShade, keep * 0.6), stars: p.roof ? 0 : L.stars, moon: time === 'night' && !p.roof ? 1 : 0,
    aurora: time === 'night' ? p.aurora : time === 'dusk' ? p.aurora * 0.35 : 0,
    // far hills sink into the haze, near ones keep the place's own paper
    ridges: p.ridges.map((c, i) => mix(dark(own) ? mix(c, 0xb9c4c8, dark(time) ? 0 : 0.45) : grade(c, L.tint), L.haze, 0.62 - i * 0.14)),
  }
}

const COVER = {
  clear: { grey: 0, dim: 1, sun: 1, glow: 1, fog: 1, clouds: 1, stars: 1 }, rain: { grey: 0.55, dim: 0.84, sun: 0.66, glow: 0.35, fog: 1.4, clouds: 1.75, stars: 0.1 },
  thunder: { grey: 0.45, dim: 0.66, sun: 0.55, glow: 0.3, fog: 1.45, clouds: 1.9, stars: 0 }, snow: { grey: 0.32, dim: 0.98, sun: 0.86, glow: 0.6, fog: 1.4, clouds: 1.35, stars: 0.4 },
  wind: { grey: 0, dim: 1, sun: 1, glow: 1, fog: 0.95, clouds: 1.35, stars: 1 }, mist: { grey: 0.2, dim: 1, sun: 0.82, glow: 1.15, fog: 2.05, clouds: 0.8, stars: 0.45 },
}
/** Weather laid over a light. */
export function overcast(p, weather) {
  const w = COVER[weather]
  if (weather === 'clear') return p
  const under = (c, k = 1) => { const g = rgb(grey(c, w.grey * k)); return hex(g.map((v) => v * (1 - (1 - w.dim) * k))) }
  return {
    ...p, skyTop: under(p.skyTop), skyMid: under(p.skyMid), skyLow: under(p.skyLow, 0.8), waterA: under(p.waterA, 0.7), waterB: under(p.waterB, 0.7), cloud: under(p.cloud), cloudShade: under(p.cloudShade),
    ridges: p.ridges.map((c) => under(c, 0.8)), sunGlow: [p.sunGlow[0], p.sunGlow[1] * w.glow], sunCol: [grey(p.sunCol[0], w.grey * 0.6), p.sunCol[1] * w.sun], ambSky: [grey(p.ambSky[0], w.grey * 0.5), p.ambSky[1] * (weather === 'snow' ? 1.08 : 1)],
    fog: p.fog * w.fog, clouds: p.clouds * w.clouds, stars: p.stars * w.stars, aurora: p.aurora * (w.stars < 0.5 ? 0.5 : 1),
    night: Math.min(1, p.night + (weather === 'thunder' ? 0.3 : weather === 'rain' ? 0.12 : 0)),
  }
}
export const paint = (palettes, zone, time, weather) => overcast(relight(palettes[zone], OWN_TIME[zone], time), weather)
