/**
 * A race against a friend, small enough to live in a link. There is no server
 * and no account: the code holds the route's seed, the places they chose at
 * each crossroads, their plane, and where they were at every moment.
 */
import { foldById } from './weekly-fold.js'
import { PLACE_ORDER } from '../sky/names.js'

export const CHALLENGE_KINDS = Object.freeze([
  'classic',
  'daily',
  'weekly',
])
export const CHALLENGE_MODES = Object.freeze(['easy', 'normal', 'hard'])

const VERSION = 3
const FLAT_VERSION = 2
const LEGACY_VERSION = 1
const MAX_SAMPLES = 220
const MAX_NAME = 16
const MAX_CODE_CHARS = 1600
const MAX_LEGS = 40
const X = 3, Y = 5, T = 50 // steps to the metre, and to the second

function toUrl64(bytes) {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromUrl64(code) {
  let s = String(code || '').replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  const bin = atob(s)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

function clampInt(value, min, max, fallback = 0) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.max(min, Math.min(max, Math.floor(number)))
}

const byte = (v) => Math.max(0, Math.min(255, Math.round(v)))

/** Thin a recorded flight to evenly spaced samples of [x, y, seconds since the last one], a byte each. */
export function packGhostPath(path, distance = 0) {
  if (!Array.isArray(path) || !path.length) return { step: 8, samples: [] }
  const span = Math.max(8, Number(distance) || path[path.length - 1]?.[0] || 8), step = Math.max(8, Math.ceil(span / MAX_SAMPLES)), samples = []
  let nextAt = path[0][0], then = 0
  for (const sample of path) {
    const d = Number(sample?.[0])
    if (!Number.isFinite(d) || d + 0.01 < nextAt) continue
    const now = Number(sample[3]) || 0, took = byte((now - then) * T)
    samples.push([byte(Number(sample[1]) * X + 128), byte(Number(sample[2]) * Y), took])
    then += took / T // carry the rounding, so the clock never drifts
    nextAt += step
    if (samples.length >= MAX_SAMPLES) break
  }
  return { step, samples }
}
export function unpackGhostPath(step, samples) {
  const stride = Math.max(1, step | 0)
  let t = 0
  return samples.map(([x, y, dt], i) => { t += dt / T; return [i * stride, (x - 128) / X, y / Y, +t.toFixed(2)] })
}
/** Links made before races were timed. */
const unpackFlat = (step, samples) => samples.map(([x, y], i) => { const d = i * Math.max(1, step | 0); return [d, (x << 24 >> 24) / 4, (y << 24 >> 24) / 4, Number((d / 42).toFixed(2))] })

function writeU16(bytes, offset, value) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >> 8) & 0xff
}

function writeU32(bytes, offset, value) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >> 8) & 0xff
  bytes[offset + 2] = (value >> 16) & 0xff
  bytes[offset + 3] = (value >> 24) & 0xff
}

function readU16(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readU32(bytes, offset) {
  return (
    (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24))
    >>> 0
  )
}

export function encodeChallenge(input, { includePath = true } = {}) {
  const kindIndex = CHALLENGE_KINDS.indexOf(input?.kind)
  const modeIndex = CHALLENGE_MODES.indexOf(input?.mode)
  if (kindIndex < 0 || modeIndex < 0) return null
  const seed = clampInt(input.seed, 1, 0xffffffff, 1)
  const distance = clampInt(input.distance, 0, 65535)
  const stars = clampInt(input.stars, 0, 65535)
  const name = String(input.name || 'Pilot').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_NAME) || 'Pilot'
  const nameBytes = new TextEncoder().encode(name)
  const foldId = typeof input.foldId === 'string' ? input.foldId : ''
  const foldBytes = new TextEncoder().encode(foldId.slice(0, 24))
  const packed = includePath ? packGhostPath(input.path, distance) : { step: 8, samples: [] }

  const legs = (Array.isArray(input.legs) ? input.legs : []).map((z) => PLACE_ORDER.indexOf(z)).filter((z) => z >= 0).slice(0, MAX_LEGS)
  const bytes = new Uint8Array(20 + legs.length + nameBytes.length + foldBytes.length + packed.samples.length * 3)
  bytes[0] = VERSION
  bytes[1] = kindIndex
  bytes[2] = modeIndex
  writeU32(bytes, 3, seed)
  writeU16(bytes, 7, distance)
  writeU16(bytes, 9, stars)
  writeU16(bytes, 11, packed.step)
  writeU16(bytes, 13, packed.samples.length)
  bytes[15] = nameBytes.length
  bytes[16] = foldBytes.length
  bytes[17] = legs.length
  bytes[18] = clampInt(input.skin, 0, 255)
  bytes[19] = clampInt(input.route, 0, 255)
  let offset = 20
  for (const part of [legs, nameBytes, foldBytes, ...packed.samples]) { bytes.set(part, offset); offset += part.length }
  const code = toUrl64(bytes)
  if (includePath && code.length > MAX_CODE_CHARS) {
    return encodeChallenge(input, { includePath: false })
  }
  return code
}

export function decodeChallenge(code) {
  if (!code || typeof code !== 'string' || code.length > MAX_CODE_CHARS + 200) return null
  try {
    const bytes = fromUrl64(code)
    const version = bytes[0]
    if (bytes.length < 16 || ![VERSION, FLAT_VERSION, LEGACY_VERSION].includes(version)) return null
    const kind = CHALLENGE_KINDS[bytes[1]]
    const mode = CHALLENGE_MODES[bytes[2]]
    if (!kind || !mode) return null
    const seed = readU32(bytes, 3) || 1
    const distance = readU16(bytes, 7)
    const stars = readU16(bytes, 9)
    const legacy = version === LEGACY_VERSION, timed = version === VERSION, wide = timed ? 3 : 2
    const legCount = timed ? bytes[17] : 0
    const step = legacy ? Math.max(1, bytes[11] || 8) : Math.max(1, readU16(bytes, 11) || 8)
    const sampleCount = legacy ? readU16(bytes, 12) : readU16(bytes, 13)
    const nameLen = legacy ? bytes[14] : bytes[15]
    const foldLen = legacy ? bytes[15] : bytes[16]
    const headerStart = legacy ? 16 : timed ? 20 + legCount : 17
    const headerEnd = headerStart + nameLen + foldLen
    if (headerEnd + sampleCount * wide > bytes.length || nameLen > MAX_NAME * 4 || legCount > MAX_LEGS || sampleCount > MAX_SAMPLES || foldLen > 24) return null
    const name = new TextDecoder().decode(bytes.slice(headerStart, headerStart + nameLen)).trim() || 'Pilot'
    const foldId = foldLen ? new TextDecoder().decode(bytes.slice(headerStart + nameLen, headerEnd)) : ''
    const packedSamples = []
    for (let i = 0; i < sampleCount; i++) {
      packedSamples.push([...bytes.slice(headerEnd + i * wide, headerEnd + (i + 1) * wide)])
    }
    return Object.freeze({
      kind,
      mode,
      seed,
      distance,
      stars,
      name,
      foldId: foldById(foldId) ? foldId : '',
      legs: timed ? Array.from(bytes.slice(20, 20 + legCount), (z) => PLACE_ORDER[z] ?? 'city') : [],
      skin: timed ? bytes[18] : 0,
      route: timed ? bytes[19] : 0,
      path: timed ? unpackGhostPath(step, packedSamples) : unpackFlat(step, packedSamples),
    })
  } catch {
    return null
  }
}

/** A race from whatever was pasted: a link, a message with a link in it, or the bare code. */
export function readRaceLink(text) {
  const raw = String(text || '').trim().slice(0, 8000)
  const code = /[?&](?:c|challenge)=([\w%-]+)/.exec(raw)?.[1] ?? (/^[\w-]{24,}$/.test(raw) ? raw : '')
  return decodeChallenge(code)
}

export function describeChallenge(challenge) {
  if (!challenge) return ''
  const fold = foldById(challenge.foldId)
  const foldBit = fold ? ` · ${fold.icon} ${fold.name}` : ''
  return `Race ${challenge.name}: ${challenge.distance}m to beat${foldBit}`
}
