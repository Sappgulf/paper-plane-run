/**
 * Keeps a flight smooth by drawing fewer pixels when a device falls behind.
 *
 * A phone in low-power mode holds every page to 30 frames a second. Fewer
 * pixels cannot help there, so two trims that change nothing are taken back and
 * the slower beat is accepted.
 */
export const PACE = Object.freeze({ frames: 90, slow: 21, min: 0.55, step: 0.15 })

export function createPace() {
  let count = 0, spent = 0, limit = PACE.slow, before = 0, from = 1, tries = 0
  const pace = {
    scale: 1,
    /** The screen itself is running at 30, so 33 ms a frame is on time. */
    halfRate(on) { limit = on ? 40 : PACE.slow; before = tries = 0 },
    /** Feed it every frame's length in ms. True when the scale changed. */
    frame(ms) {
      if (!(ms > 0) || ms >= 200) return false
      count++; spent += ms
      if (count < PACE.frames) return false
      const avg = spent / count
      count = 0; spent = 0
      if (avg <= limit) { before = tries = 0; return false }
      if (before && avg > before * 0.93) {
        if (tries >= 2) { pace.scale = from; limit = avg * 1.25; before = tries = 0; return true }
      } else { from = pace.scale; before = avg; tries = 0 }
      if (pace.scale <= PACE.min) return false
      tries++
      pace.scale = Math.max(PACE.min, pace.scale - PACE.step)
      return true
    },
  }
  return pace
}

/** How sharp the picture may be while the device is hot, saving power or short of memory. */
export function heatCeiling({ thermalState = 'nominal', memoryPressure = false } = {}) {
  const hot = { nominal: 1, fair: 1, serious: 0.75, critical: 0.6 }[thermalState] ?? 1
  return memoryPressure ? Math.min(hot, 0.75) : hot
}
