/**
 * Keeps a flight smooth by drawing fewer pixels when a device falls behind.
 *
 * A phone in low-power mode holds every page to 30 frames a second. Fewer
 * pixels cannot help there, so two trims that change nothing are taken back and
 * the slower beat is accepted.
 */
export const PACE = Object.freeze({ frames: 90, slow: 18.4, min: 0.55, step: 0.15 })

export function createPace() {
  let count = 0, spent = 0, real = 0, usual = PACE.slow, limit = usual, before = 0, from = 1, tries = 0
  const pace = {
    scale: 1,
    /** The screen itself is running at 30, so 33 ms a frame is on time. */
    halfRate(on) { limit = usual = on ? 40 : PACE.slow; before = tries = 0 },
    /** A new flight: whatever kept the last one slow may be over, so judge again. */
    fresh() { limit = usual; count = spent = real = before = tries = 0 },
    /** Feed it every frame's length in ms. True when the scale changed. */
    frame(ms) {
      if (!(ms > 0) || ms >= 1000) return false
      count++; real += ms; spent += Math.min(ms, 50) // one long frame is a hiccup, not a slow device
      // a device that is really struggling should not have to draw ninety slow frames before it gets help
      if (count < PACE.frames && !(real > 2600 && count > 7)) return false
      const avg = (count < PACE.frames ? real : spent) / count
      count = 0; spent = 0; real = 0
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
