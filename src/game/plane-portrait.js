import { FOLDS } from '../sky/folds.js'
import { pictureUrl } from './picture.js'

/** Skins point their Hangar portrait at this prefix instead of a photo file. */
export const PLANE_PORTRAIT_PREFIX = 'paper:plane:'

const PAPER = '#dfe6d6'
const SHADOW = '#c0cbb9'
const portraitCache = new Map()

function hexColor(value, fallback) {
  const number = Number.isFinite(value) ? value : fallback
  return `#${number.toString(16).padStart(6, '0')}`
}

function mixColor(color, target, amount) {
  const from = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16))
  const to = [1, 3, 5].map((index) => parseInt(target.slice(index, index + 2), 16))
  const channels = from.map((value, index) => Math.round(value + (to[index] - value) * amount))
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

// Seen from over the left shoulder, the way the plane hangs in the sky ahead of you.
const YAW = -0.62
const PITCH = 0.86
function project([x, y, z]) {
  const cx = x * Math.cos(YAW) - z * Math.sin(YAW)
  const cz = x * Math.sin(YAW) + z * Math.cos(YAW)
  return [cx, y * Math.cos(PITCH) - cz * Math.sin(PITCH)]
}

/** The sheets of one plane, back to front, each with its paper shade. */
function planeSheets({ silhouette, body, accent }) {
  const f = FOLDS[silhouette] ?? FOLDS.classic
  const nose = [0, 0, f.nose]
  const keel = [0, -f.keel, f.tail * 0.86]
  const sheets = []
  for (const side of [1, -1]) {
    const root = [side * f.root, 0.03, f.tail]
    const tip = [side * f.span, f.lift, f.tip]
    const lead = f.square ? [side * f.span, f.lift, f.tip - f.square] : null
    const edge = lead ?? tip
    const lit = side < 0 ? 0.1 : -0.1
    const wing = lead ? [root, tip, lead, nose] : [root, tip, nose]
    const flap = [[side * f.root * 0.8, 0.075, f.nose + (f.tail - f.nose) * f.flap], edge, nose]
    if (side < 0) sheets.push({ points: [[-0.05, 0.02, f.tail], keel, nose], color: tone(body, -0.3) })
    sheets.push({ points: wing, color: tone(body, lit) }, { points: flap, color: tone(accent, lit) })
    if (side > 0) sheets.push({ points: [[0.05, 0.02, f.tail], keel, nose], color: tone(body, -0.2) })
    if (f.fin) sheets.push({ points: [tip, [tip[0], tip[1], f.tip - 0.4], [side * (f.span + 0.05), f.lift + f.fin, f.tip + 0.12]], color: tone(accent, -0.08) })
  }
  return sheets
}

function tone(color, amount) {
  return mixColor(color, amount > 0 ? '#ffffff' : '#3a2f45', Math.abs(amount) * 1.4)
}

/**
 * Cut-paper portrait of one plane, folded from the same sizes as the plane you
 * fly: two lit wings, the flaps in the skin's second colour, the pinched keel,
 * a soft shadow on the desk and a pale cut edge.
 */
export function drawPlanePortrait(ctx, size, { body, accent, silhouette } = {}) {
  const sheets = planeSheets({ silhouette, body: hexColor(body, 0xfff6ec), accent: hexColor(accent, 0xf0956a) })
  const flat = sheets.map((sheet) => ({ ...sheet, points: sheet.points.map(project) }))
  const xs = flat.flatMap(({ points }) => points.map(([x]) => x))
  const ys = flat.flatMap(({ points }) => points.map(([, y]) => y))
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const low = Math.min(...ys)
  const high = Math.max(...ys)
  const scale = (size * 0.8) / Math.max(right - left, high - low)
  const trace = (points) => {
    ctx.beginPath()
    points.forEach(([x, y], index) => {
      const px = size / 2 + (x - (left + right) / 2) * scale
      const py = size * 0.48 - (y - (low + high) / 2) * scale
      if (index) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    })
    ctx.closePath()
  }

  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, size, size)
  ctx.save()
  ctx.translate(size * 0.035, size * 0.075)
  ctx.fillStyle = SHADOW
  for (const { points } of flat) {
    trace(points)
    ctx.fill()
  }
  ctx.restore()

  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.008
  for (const { points, color } of flat) {
    trace(points)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = mixColor(color, '#ffffff', 0.45)
    ctx.stroke()
  }
}

/**
 * Picture address of a skin's portrait, drawn once per skin and size. Returns '' where
 * there is no canvas (tests, server rendering), so callers simply show no image.
 */
export function planePortraitUrl(skin, { size = 256 } = {}) {
  const key = `${skin.id}:${size}`
  if (portraitCache.has(key)) return portraitCache.get(key)
  if (typeof document === 'undefined') return ''
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext?.('2d')
  if (!ctx) return ''
  drawPlanePortrait(ctx, size, skin)
  const url = pictureUrl(canvas.toDataURL('image/png'))
  portraitCache.set(key, url)
  return url
}
