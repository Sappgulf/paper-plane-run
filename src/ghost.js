import { safeSetItem } from './game/safe-storage.js'

const PREFIX = 'paper-plane-run-ghost-'

/** Sample every ~2m of distance */
export function createGhostRecorder() {
  const samples = []
  let lastD = -999
  return {
    samples,
    push(distance, x, y, elapsed) {
      if (distance - lastD < 2) return
      lastD = distance
      samples.push([Math.round(distance), +x.toFixed(2), +y.toFixed(2), +elapsed.toFixed(2)])
    },
    toJSON() {
      return samples
    },
  }
}

export function loadGhost(mode) {
  try {
    const raw = localStorage.getItem(PREFIX + mode)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!Array.isArray(data?.path) || !data.path.length) return null
    return data
  } catch {
    return null
  }
}

export function saveGhostIfBest(mode, distance, path, stars) {
  const prev = loadGhost(mode)
  if (prev && prev.distance >= distance) return false
  // A dated route never comes back, so its older ghosts make way for the new one.
  const dated = /^sky-(?:r\d-)?(daily|weekly)-(\d{4}-\w+(?:-\d{2})?)-/.exec(mode)
  if (dated) for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); const old = k?.startsWith(PREFIX) && /^sky-(?:r\d-)?(daily|weekly)-/.exec(k.slice(PREFIX.length)); if (old && old[1] === dated[1] && !(k.startsWith(`${PREFIX}${mode.slice(0, dated[0].length)}`))) localStorage.removeItem(k) }
  safeSetItem(
    PREFIX + mode,
    JSON.stringify({
      distance: Math.floor(distance),
      stars,
      path,
      at: Date.now(),
    }),
  )
  return true
}

/** A medal course keeps the fastest flight instead of the longest. */
export function saveRaceGhost(mode, seconds, distance, path) {
  const previous = loadGhost(mode)
  if (previous?.time != null && previous.time <= seconds) return
  safeSetItem(PREFIX + mode, JSON.stringify({ distance: Math.floor(distance), stars: 0, time: seconds, path, at: Date.now() }))
}

/** When a recorded flight passed a point, for "0.4 s ahead of your best". */
export function ghostTimeAt(path, distance) {
  if (!path?.length || path[0][3] == null) return null
  const i = path.findIndex((p) => p[0] >= distance)
  if (i < 0) return path[path.length - 1][3]
  if (i === 0) return path[0][3]
  const a = path[i - 1], b = path[i], t = (distance - a[0]) / Math.max(0.001, b[0] - a[0])
  return a[3] + (b[3] - a[3]) * t
}

/** Interpolate ghost position at current distance */
export function ghostPoseAt(path, distance) {
  if (!path?.length) return null
  if (distance <= path[0][0]) return { x: path[0][1], y: path[0][2] }
  if (distance >= path[path.length - 1][0]) {
    const p = path[path.length - 1]
    return { x: p[1], y: p[2], done: true }
  }
  let lo = 0
  let hi = path.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (path[mid][0] <= distance) lo = mid
    else hi = mid
  }
  const a = path[lo]
  const b = path[hi]
  const t = (distance - a[0]) / Math.max(0.001, b[0] - a[0])
  return {
    x: a[1] + (b[1] - a[1]) * t,
    y: a[2] + (b[2] - a[2]) * t,
  }
}

/** Interpolate the ghost's distance at a given elapsed time (for a live ahead/behind readout). */
export function ghostDistanceAtTime(path, elapsed) {
  if (!path?.length || path[0][3] == null) return null
  if (elapsed <= path[0][3]) return path[0][0]
  const last = path[path.length - 1]
  if (elapsed >= last[3]) return last[0]
  let lo = 0
  let hi = path.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (path[mid][3] <= elapsed) lo = mid
    else hi = mid
  }
  const a = path[lo]
  const b = path[hi]
  const t = (elapsed - a[3]) / Math.max(0.001, b[3] - a[3])
  return a[0] + (b[0] - a[0]) * t
}
