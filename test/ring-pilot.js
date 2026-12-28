/** Flies a medal course: heads for the next ring, and dives when there is height to spend. */
export function ringPilot(run, skill = 1) {
  const s = run.s, next = run.rings.find((r) => !r.done && r.z < s.z - 0.5)
  if (!next) return { x: 0, y: s.y < 14 ? 0.5 : -0.4, tuck: false }
  const t = Math.max(0.12, (s.z - next.z) / Math.max(12, s.v)), clamp = (v) => Math.max(-1, Math.min(1, v))
  const want = (next.x - s.x) / t, up = (next.y - s.y) / t
  return { x: clamp((want - s.vx * 0.35) / (0.62 * s.v + 9) * 1.25 * skill), y: clamp((up + 3 - s.vy * 0.2) / (s.v * 0.5) * skill), tuck: false }
}
