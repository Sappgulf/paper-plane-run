/** Where this pilot has been: places reached and lost letters found. */
import { safeGetItem, safeSetItem } from '../game/safe-storage.js'
import { MEDALS, PAY, medalFor } from './medals.js'
import { PLACE_ORDER } from './names.js'

const KEY = 'paper-plane-run-atlas-v1'
const PLACES = PLACE_ORDER
const GIANTS = ['dragon', 'whale', 'cranes', 'octopus', 'cat']
const FIRST_LAP = { harbor: 220, reef: 340, storm: 480, sunset: 800, desk: 1000, aurora: 1200, midnight: 1700, dawn: 2400 }

export function loadAtlas() {
  let v = null
  try { v = JSON.parse(safeGetItem(KEY) || 'null') } catch { /* start fresh */ }
  const places = new Set(['city', ...(Array.isArray(v?.places) ? v.places : [])].filter((p) => PLACES.includes(p)))
  // Pilots from before the atlas keep every place their best flight had already reached.
  if (!v) { const best = Math.max(0, ...['', '-easy', '-normal', '-hard'].map((k) => Number(safeGetItem(`paper-plane-run-best${k}`)) || 0)); for (const [p, d] of Object.entries(FIRST_LAP)) if (best >= d) places.add(p) }
  // The reef and the desk were cut into the map later. Whoever had already flown on past them gets them too.
  if (v && !v.map) for (const [p, after] of [['reef', 'storm'], ['desk', 'aurora']]) if (places.has(after)) places.add(p)
  const letters = {}
  for (const p of PLACES) letters[p] = Math.max(0, Math.min(3, Math.floor(Number(v?.letters?.[p]) || 0)))
  const giants = {}
  for (const g of GIANTS) giants[g] = Math.max(0, Math.floor(Number(v?.giants?.[g]) || 0))
  const races = {}
  for (const p of PLACES) { const t = Number(v?.races?.[p]); if (t > 5 && t < 600) races[p] = Math.round(t * 100) / 100 }
  return { places: PLACES.filter((p) => places.has(p)), letters, giants, races, last: places.has(v?.last) ? v.last : 'city', map: 2 }
}
const save = (a) => { safeSetItem(KEY, JSON.stringify(a)); return a }
/** Returns true the first time a place is reached. */
export function markPlace(id) { const a = loadAtlas(); if (a.places.includes(id)) { if (!safeGetItem(KEY)) save(a); return false } a.places.push(id); save(a); return true }
export function markLetter(id) { const a = loadAtlas(); a.letters[id] = Math.min(3, (a.letters[id] ?? 0) + 1); save(a); return a.letters[id] }
/** Another giant met and matched. Returns how many of that kind so far. */
export function markGiant(kind) { const a = loadAtlas(); a.giants[kind] = (a.giants[kind] ?? 0) + 1; save(a); return a.giants[kind] }
/** A medal course finished. Says whether it was a best time, and what a new medal pays. */
export function markRace(id, seconds) {
  const a = loadAtlas(), was = a.races[id] ?? null, time = Math.round(seconds * 100) / 100, best = was === null || time < was
  const before = was === null ? null : medalFor(id, was), medal = medalFor(id, time)
  if (best) { a.races[id] = time; save(a) }
  return { time, was, best, medal, before, pay: best ? Math.max(0, (PAY[medal] ?? 0) - (PAY[before] ?? 0)) : 0 }
}
/** How many medals of each metal. */
export function medalCount(a = loadAtlas()) { const n = { gold: 0, silver: 0, bronze: 0 }; for (const [id, t] of Object.entries(a.races)) { const m = medalFor(id, t); if (MEDALS.includes(m)) n[m]++ } return n }
export const giantsMet = (a = loadAtlas()) => Object.values(a.giants).reduce((x, y) => x + y, 0)
export function chooseStart(id) { const a = loadAtlas(); if (a.places.includes(id)) { a.last = id; save(a) } return a }
export const lettersFound = (a = loadAtlas()) => Object.values(a.letters).reduce((x, y) => x + y, 0)
