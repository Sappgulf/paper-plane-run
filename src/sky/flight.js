/**
 * How the plane flies. No drawing, no sound, no DOM: feed it a world and a
 * stick, get back what happened. Metres, seconds, forward is -z.
 *
 * The rule the whole game rests on is unchanged: a paper plane only ever
 * falls. Height buys speed, speed buys height back at a loss, and rising air
 * is the only free gift.
 */
export const WIND_MARGIN = 7
export const SKIM_STEP = 38
export const SKIM_MAX = 5
export const EDGE_X = 40
export const TOP_Y = 46
const G = 25
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt))

export const DIFFS = Object.freeze({
  easy: Object.freeze({ id: 'easy', speedBase: 22, cap: 34, sink: 1.7, folds: 4, danger: 0.55, scoreMul: 0.85 }),
  normal: Object.freeze({ id: 'normal', speedBase: 27, cap: 44, sink: 2.35, folds: 3, danger: 1, scoreMul: 1 }),
  hard: Object.freeze({ id: 'hard', speedBase: 33, cap: 56, sink: 2.9, folds: 2, danger: 1.45, scoreMul: 1.25 }),
})

const NO_FX = Object.freeze({
  accelMul: 1, sinkMul: 1, speedMul: 1, scoreMul: 1, magnetBonus: 0, shieldDurationMul: 1, planeScale: 1.2, nearMissBonus: 0,
  boostGraceSeconds: 0, boostHitboxScale: 0.78, guardianCharges: 0, flareChargeRate: 1, flarePayoutMul: 1, feverThresholdBonus: 0,
  feverDurationBonus: 0, streakWindowBonus: 0, streakBonus: 0, windPushMul: 1, updraftStrengthMul: 1, windWarningBonus: 0, windStarBonus: 0, gateStarBonus: 0,
  skimTierStarBonus: 0, nearMissPayBonus: 0, comboHoldBonus: 0, rollLevel: 0, loopLevel: 0, bounceCharges: 0, secondWinds: 0,
  weaponLevel: 0, weaponCooldown: 1.2, weaponRange: 60, weaponDarts: 1, weaponPierceCount: 0,
})

export function createFlight({ diff = DIFFS.normal, fx = {}, flare = 1, twist = {} } = {}) {
  const e = { ...NO_FX, ...fx }
  const folds = diff.folds + e.guardianCharges
  return {
    diff, fx: e, twist,
    x: 0, y: 17, z: 0, vx: 0, vy: 0, v: diff.speedBase, pitch: 0, bank: 0, steered: false, yaw: 0, roll: 0,
    dist: 0, time: 0, alive: true, done: false, reason: '',
    folds, maxFolds: folds, safe: 0, shield: 0, boost: 0, magnet: 0, grace: 0,
    tuck: 0, tucking: false, tuckTime: 0, tuckDrop: 0, glide: 0, flareGlow: 0,
    rollT: 0, rollDir: 1, rollCool: 0, queuedRoll: null, loopT: 0, loopCool: 0,
    combo: 0, comboT: 0, maxCombo: 0, fever: 0, fevers: 0,
    streak: 0, streakT: 0, stars: 0, bonus: 0,
    archChain: 0, skim: 0, skimTier: 0, springs: e.bounceCharges, winds2: e.secondWinds, shot: 0,
    wind: null, wake: 0, lift: 0, cushion: 1, inDraft: false, wobble: 0, flareMul: flare,
    stats: { bestStreak: 0, wingmateStars: 0, nearMisses: 0, threads: 0, perfectArches: 0, bestArchChain: 0, gauntlets: 0, flares: 0, powers: 0, winds: 0, steadyWinds: 0, popped: 0, updrafts: 0, rolls: 0, perfectRolls: 0, loops: 0, bounces: 0, hits: 0, skims: 0, cleanExits: 0, letters: 0, chases: 0 },
  }
}

// Formation offsets are shared by the simulation and the two rendered companions.
export function wingmatePosition(s, index, out) {
  const side = index ? 1 : -1
  const bank = s.bank * 0.52
  const spread = 3.65 - 1.15 * s.tuck
  out.x = s.x + side * spread * Math.cos(bank) - s.vx * 0.045
  out.y = s.y - 0.4 - side * spread * Math.sin(bank) - s.vy * 0.035
  out.z = s.z + 1.5 + s.tuck
  return out
}

export const trimSpeed = (s) => {
  const d = s.diff
  const ramp = d.speedBase + (d.cap - d.speedBase) * (1 - Math.exp(-s.dist / 2600))
  return ramp * s.fx.speedMul * (s.twist.speedMul ?? 1)
}
export const hitRadius = (s) => 0.95 * (s.tucking ? 0.7 : 1) * (s.boost > 0 ? s.fx.boostHitboxScale : 1)
export const comboWindow = (s) => 4.2 + s.fx.comboHoldBonus + s.fx.feverDurationBonus * 0.3
export const feverAt = (s) => Math.max(4, 8 - s.fx.feverThresholdBonus)
export const feverTime = (s) => 6 + s.fx.feverDurationBonus

/** Preview the exact reward a release at this clearance would earn. */
export function flareReward(s, clearance) {
  const charge = clamp(s.tuckTime / 0.9, 0, 1)
  const low = clearance < 7
  const pay = charge > 0.35 ? Math.max(1, Math.round((low ? 3 : 1) * charge * s.fx.flarePayoutMul * s.flareMul)) : 0
  const glide = low && charge === 1 && s.tuckDrop >= 4 ? 0.65 * s.fx.flareChargeRate : 0
  return { charge, low, pay, glide }
}

/** Ask for a barrel roll. Up on the stick with the loop upgrade makes it a loop. */
export function tryRoll(s, dir, up, ev) {
  if (!s.alive || s.rollT > 0 || s.loopT > 0) return false
  if (up && s.fx.loopLevel > 0 && s.loopCool <= 0) {
    s.queuedRoll = null
    s.loopT = 1.25; s.loopCool = 7; s.stats.loops++
    ev.push({ t: 'loop' }); return true
  }
  if (s.rollCool > 0) {
    // Keep the last tap just before recovery, without shortening the cooldown.
    if (s.rollCool <= 0.15) s.queuedRoll = dir
    return false
  }
  s.queuedRoll = null
  s.rollRewarded = false
  s.rollT = 0.62; s.rollDir = dir || (s.bank >= 0 ? 1 : -1); s.rollCool = Math.max(1.1, 2.6 - s.fx.rollLevel * 0.45); s.stats.rolls++
  ev.push({ t: 'roll', dir: s.rollDir })
  return true
}

/**
 * One step.
 * input: { x: -1..1, y: -1..1 (up is +), tuck: bool }
 * world: { ground(x,z), water(x,z), hits: [...], drafts: [...], gusts: [...] }
 */
export function stepFlight(s, input, dt, world, ev = []) {
  if (!s.alive) return ev
  const fx = s.fx
  s.time += dt
  const ix = clamp(input.x || 0, -1, 1), iy = clamp(input.y || 0, -1, 1)
  for (const k of ['safe', 'shield', 'grace', 'boost', 'magnet', 'rollCool', 'loopCool', 'flareGlow', 'fever', 'wobble']) {
    if (s[k] > 0) { s[k] = Math.max(0, s[k] - dt); if (s[k] === 0) { if (k === 'boost') { s.grace = 0.35 + fx.boostGraceSeconds } if (k === 'fever' || k === 'boost' || k === 'shield' || k === 'magnet') ev.push({ t: 'over', kind: k }) } }
  }
  if (s.queuedRoll !== null && s.rollCool === 0) tryRoll(s, s.queuedRoll, false, ev)
  if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) { s.combo = 0; ev.push({ t: 'comboEnd' }) } }
  if (s.streakT > 0) { s.streakT = Math.max(0, s.streakT - dt); if (!s.streakT) s.streak = 0 }

  // --- tuck and flare
  const wasTuck = s.tucking
  s.tucking = !!input.tuck && s.loopT <= 0
  s.tuck = ease(s.tuck, s.tucking ? 1 : 0, 12, dt)
  if (s.tucking) { s.tuckTime += dt * fx.flareChargeRate; s.tuckDrop += Math.max(0, -s.vy) * dt }
  const floor = world.ground(s.x, s.z), high = s.y - floor
  if (wasTuck && !s.tucking) {
    const { charge, low, pay, glide } = flareReward(s, high)
    if (pay) {
      s.pitch = Math.max(s.pitch, 0.12 + 0.34 * charge)
      s.vy = Math.max(s.vy, (5 + 7 * charge) * fx.flarePayoutMul * s.flareMul)
      s.glide = glide; s.flareGlow = 0.7; s.stats.flares++
      ev.push({ t: 'flare', charge, low, pay, glide })
    }
    s.tuckTime = 0; s.tuckDrop = 0
  }

  // --- speed is height in another form
  if (s.tucking) s.glide = 0
  const carried = s.wake > 0 || s.glide > 0
  if (s.wake > 0) s.wake -= dt
  s.glide = Math.max(0, s.glide - dt)
  const trim = trimSpeed(s) + (s.boost > 0 ? 24 : 0) + (s.fever > 0 ? 5 : 0) + (carried ? 4 : 0)
  let want = iy > 0 ? iy * 0.56 * clamp((s.v - 11) / 9, 0, 1) : iy * 0.6
  if (s.tucking) want = -0.74 + iy * 0.12
  const agile = (4.4 + 0.5 * (fx.accelMul - 1) * 10) * (s.wobble > 0 ? 0.45 : 1)
  // A released dive settles without the upward kick of a charged flare.
  const recover = !s.tucking && s.pitch < 0 && Math.abs(iy) < 0.08
  s.pitch = ease(s.pitch, want, recover ? agile * 1.7 : agile, dt)
  let dv = -G * Math.sin(s.pitch)
  const gap = trim - s.v
  // the glide only wins speed back while the nose is level or down, so no climb is ever free
  const nose = s.boost > 0 || s.fever > 0 || carried ? 1 : clamp(1 - s.pitch / 0.09, 0, 1)
  dv += gap > 0 ? Math.min(s.boost > 0 ? 40 : 2.6, gap * 0.3) * nose : gap * (s.tucking ? 0.1 : 0.24)
  s.v = clamp(s.v + dv * dt, 9, trim + 34)

  // --- bank
  // Ease out of a turn faster than entering it, including a thumb sliding
  // back through neutral. Keep the full bank and turn radius at full input.
  // Preserve the slingshot's lateral impulse until the pilot takes control.
  if (ix !== 0) s.steered = true
  const centering = s.steered ? clamp(1 - Math.abs(ix) * 2, 0, 1) : 0
  const counter = Math.max(0, -ix * Math.sign(s.vx))
  // Keep the release distance manageable at dive and tailwind speeds.
  const braking = s.steered && ix === 0 ? clamp((s.v - 30) / 18, 0, 1) : 0
  const rollRate = (5.6 + 4.4 * centering + 3 * braking + 2.8 * counter) * fx.accelMul * (s.wobble > 0 ? 0.5 : 1)
  s.bank = ease(s.bank, ix * (1.08 - s.tuck * 0.35), rollRate, dt)
  const side = (0.62 * s.v + 9) * Math.sin(s.bank) * 1.05
  s.vx = ease(s.vx, side, 7.5 + 4 * centering + 4 * braking + 3 * counter, dt)

  // --- sink
  const slow = Math.max(0, (19 - s.v) / 7)
  let sink = s.diff.sink * fx.sinkMul * (s.twist.sinkMul ?? 1) * (0.62 + 0.38 * (s.v / 28)) * (1 + 0.75 * s.bank * s.bank) + slow * slow * 5
  if (s.boost > 0 || s.fever > 0 || carried) sink *= carried ? 0.15 : 0.35
  // cushion of air over the ground or the water; it holds for a few seconds, then wears out
  s.cushion = clamp(s.cushion + (high < 5 ? -dt / 5 : dt / 1.5), 0, 1)
  if (high < 5 && !s.tucking && s.pitch > -0.3) sink *= 1 - 0.75 * Math.min(1, s.cushion * 2) * (1 - clamp((high - 1.4) / 3.6, 0, 1))
  let vyWant = s.v * Math.sin(s.pitch) - sink

  // --- rising air
  s.lift = 0
  let draft = null
  for (const d of world.drafts) {
    const dx = (s.x - d.x) / d.r, dz = (s.z - d.z) / (d.r * 2.3), q = dx * dx + dz * dz
    if (q < 1 && s.y < d.top) { const k = (1 - q * 0.55) * clamp((d.top - s.y) / 7, 0, 1); s.lift = Math.max(s.lift, 21 * k * fx.updraftStrengthMul * (world.lift ?? 1)); draft = d }
  }
  if (draft && !draft.used) { draft.used = true; s.stats.updrafts++; ev.push({ t: 'draft', d: draft }) }
  // Cross the inner third of the column for a precision bonus. The outer
  // stream still lifts the plane, and circling through cannot pay twice.
  if (draft && !draft.claimed && Math.hypot(s.x - draft.x, s.z - draft.z) <= draft.r / 3) {
    draft.claimed = true
    ev.push({ t: 'core', pay: 3 })
  }
  s.inDraft = !!draft
  vyWant += s.lift
  s.vy = ease(s.vy, vyWant, s.tucking ? 9 : recover && s.vy < vyWant ? 8 : 5.2, dt)

  // --- gusts
  s.wind = null
  for (const w of world.gusts) {
    const into = w.z - s.z
    if (!w.told && into > -s.v * (1.1 + s.fx.windWarningBonus) && into < 0) { w.told = true; ev.push({ t: 'gust', w }) }
    if (w.past || into <= 0) continue
    if (into < w.len) {
      if (!w.met) {
        w.met = true
        w.entryX = s.x
        w.entryHits = s.stats.hits
        w.held = true
      }
      s.wind = w
      s.x += w.dir * w.push * fx.windPushMul * Math.sin((into / w.len) * Math.PI) * dt
    } else if (w.met) s.wind = w
  }

  // --- moves
  let fwd = s.v, extraX = 0, extraY = 0
  if (s.rollT > 0) {
    const t = 1 - s.rollT / 0.62
    s.roll = s.rollDir * t * Math.PI * 2
    extraX = s.rollDir * Math.sin(t * Math.PI) * (26 + fx.rollLevel * 3)
    extraY = Math.sin(t * Math.PI) * 3
    s.rollT -= dt
    if (s.rollT <= 0) { s.rollT = 0; s.roll = 0 }
  }
  if (s.loopT > 0) {
    s.loopT -= dt
    const t = 1 - s.loopT / 1.25
    extraY = Math.sin(t * Math.PI * 2) * 30; fwd = s.v * (0.25 + 0.75 * Math.abs(Math.cos(t * Math.PI)))
    if (s.loopT <= 0) { s.loopT = 0; s.v = Math.max(s.v, trim + 9); s.vy = Math.max(s.vy, 2); ev.push({ t: 'loopDone' }) }
  }

  // --- move
  const px = s.x, pz = s.z
  s.x += (s.vx + extraX) * dt
  s.y += (s.vy + extraY) * dt
  s.z -= fwd * dt
  s.dist = Math.max(s.dist, -s.z)
  // soft walls
  if (Math.abs(s.x) > EDGE_X - 5) { const over = Math.abs(s.x) - (EDGE_X - 5); s.x -= Math.sign(s.x) * over * Math.min(1, 3.4 * dt); if (Math.abs(s.x) > EDGE_X) { s.x = Math.sign(s.x) * EDGE_X; s.vx = 0 } }
  if (s.y > TOP_Y - 3) { s.y = ease(s.y, Math.min(s.y, TOP_Y - 3), 5, dt); if (s.y > TOP_Y) s.y = TOP_Y; s.vy = Math.min(s.vy, 1.5) }

  // --- the ground
  const h = world.ground(s.x, s.z)
  const grounded = s.y < h + 0.75
  if (grounded) {
    if (h - world.ground(px, pz) > 2.2) { // flew into the side of a terrace: shoved back toward the valley
      s.x = px - Math.sign(px || 1) * 0.8; s.vx = -Math.sign(px || 1) * 14; hurt(s, 'Clipped the hillside', ev)
      s.y = Math.max(s.y, world.ground(s.x, s.z) + 0.8)
    } else {
      s.y = h + 0.8
      if (s.springs > 0) { s.springs--; s.stats.bounces++; s.vy = 17; s.pitch = 0.42; s.safe = Math.max(s.safe, 0.7); ev.push({ t: 'spring', water: world.water(s.x, s.z) }) }
      else { const wet = world.water(s.x, s.z); hurt(s, wet ? 'Came down in the water' : 'Nosed into the paper ground', ev, wet ? 'splash' : 'ground'); s.vy = 13.5; s.pitch = 0.3 }
    }
    s.tucking = false; s.tuckTime = 0; s.tuckDrop = 0; s.glide = 0
  }

  // --- skimming
  const low = s.y - h
  if (grounded || s.safe > 0 || low > 5.5) {
    if (!grounded && s.safe <= 0 && s.skimTier && s.vy > 0) {
      s.stats.cleanExits++
      ev.push({ t: 'skimExit', pay: 1 + s.skimTier })
    }
    s.skim = 0; s.skimTier = 0
  } else if (low < 3.6 && s.v > 16) {
    s.skim += pz - s.z
    const tier = Math.min(SKIM_MAX, Math.floor(s.skim / SKIM_STEP))
    if (tier > s.skimTier) { s.skimTier = tier; s.stats.skims++; ev.push({ t: 'skim', tier, pay: 1 + s.fx.skimTierStarBonus }) }
  }

  // --- second wind
  if (s.winds2 > 0 && low < 5 && s.v < 17 && s.alive) { s.winds2--; s.vy = 15; s.v = Math.max(s.v, trim); s.pitch = 0.3; s.safe = Math.max(s.safe, 0.6); ev.push({ t: 'secondWind' }) }

  if (s.alive) hitWorld(s, world.hits, ev, world.ringCourse)
  // Measure the whole crossing after steering and collision response.
  if (s.wind) {
    const w = s.wind
    if (Math.abs(s.x - w.entryX) > WIND_MARGIN || s.stats.hits !== w.entryHits) w.held = false
    if (s.alive && w.z - s.z >= w.len) {
      w.past = true
      s.wind = null
      s.stats.winds++
      const pay = w.held ? 3 + fx.windStarBonus : 0
      if (pay) { s.stats.steadyWinds++; s.stars += pay }
      ev.push({ t: 'gustEnd', w, pay })
    }
  }
  return ev
}

/** Lose a fold. Shields and speed go first. */
export function hurt(s, reason, ev, kind = 'wall') {
  if (!s.alive || s.safe > 0) return false
  if (s.shield > 0) { s.shield = 0; s.safe = 1.1; s.v = Math.max(9, s.v * 0.78); s.glide = 0; ev.push({ t: 'shieldHit', kind }); return false }
  s.glide = 0; s.folds--; s.stats.hits++; s.archChain = 0
  s.queuedRoll = null
  s.combo = 0; s.comboT = 0; s.streak = 0; s.streakT = 0; s.boost = 0
  if (s.folds <= 0) { s.alive = false; s.crashedTucked = s.tucking; s.reason = reason; ev.push({ t: 'crash', reason, kind }); return true }
  s.safe = 1.7; s.wobble = 0.55; s.v = Math.max(14, s.v * 0.72)
  ev.push({ t: 'hurt', reason, kind, left: s.folds })
  return true
}

/** Distance from a point to a standing shape; returns [gap, nx, ny, nz]. */
export function probe(h, x, y, z) {
  const dx = x - h.x, dz = z - h.z
  const lx = h.c * dx - h.s * dz, lz = h.s * dx + h.c * dz
  const cy = (h.y0 + h.y1) / 2, hy = (h.y1 - h.y0) / 2, qy = Math.abs(y - cy) - hy
  let gap, nx, nz, ny = 0
  if (h.t === 0) {
    const qx = Math.abs(lx) - h.a, qz = Math.abs(lz) - h.b
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0)
    gap = Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0)
    nx = 0; nz = 0
    // Outside an edge or corner, push away from the closest point on the box.
    if (gap > 0) {
      nx = Math.sign(lx) * ox / gap
      ny = Math.sign(y - cy) * oy / gap
      nz = Math.sign(lz) * oz / gap
    } else if (qx > qy && qx > qz) nx = Math.sign(lx) || 1; else if (qz > qy) nz = Math.sign(lz) || 1; else ny = Math.sign(y - cy) || 1
  } else {
    const k = Math.hypot(lx / h.a, lz / h.b) || 1e-6, d = Math.hypot(lx, lz) || 1e-6
    const qr = d - d / k
    const or = Math.max(qr, 0), oy = Math.max(qy, 0)
    gap = Math.hypot(or, oy) + Math.min(Math.max(qr, qy), 0)
    nx = lx / d; nz = lz / d
    if (or > 0 && oy > 0) {
      nx *= or / gap; nz *= or / gap
      ny = Math.sign(y - cy) * oy / gap
    } else if (qy > qr) { nx = 0; nz = 0; ny = Math.sign(y - cy) || 1 }
  }
  return [gap, h.c * nx + h.s * nz, ny, -h.s * nx + h.c * nz]
}

function hitWorld(s, hits, ev, ringCourse) {
  const r = hitRadius(s), near = 2.5 + s.fx.nearMissBonus
  for (const h of hits) {
    const reach = (h.t ? Math.max(h.a, h.b) : h.a + h.b) + near + 1
    if (Math.abs(h.x - s.x) > reach || Math.abs(h.z - s.z) > reach || s.y > h.y1 + near || s.y < h.y0 - near) continue
    const [gap, nx, ny, nz] = probe(h, s.x, s.y, s.z)
    if (gap < r) {
      const push = r - gap + 0.05
      const tailwind = s.boost > 0 || s.grace > 0
      const powered = tailwind || s.rollT > 0 || s.loopT > 0
      // Recovery clears the shape without spending another fold. A powered
      // maneuver can skim an edge, but it cannot protect a head-on impact.
      // Medal routes were timed around their ring-earned tailwind.
      const ringShield = ringCourse && tailwind
      if (s.safe > 0 || ringShield || (powered && nz < 0.55)) {
        if (!h.met) {
          s.v = Math.max(9, s.v * (ringShield ? 0.98 : 0.85))
          s.glide = 0
          if (powered && s.safe <= 0) ev.push({ t: 'glance' })
        }
        s.x += nx * push * 0.25
        s.y += ny * push * 0.25
        if (ringShield) s.safe = Math.max(s.safe, 0.15)
        h.met = true
        continue
      }
      s.x += nx * push; s.y += ny * push; s.z += nz * push
      // A face-on wall must never hold the plane: slide it past on the nearer side.
      if (Math.abs(nz) > 0.7) {
        const lx = h.c * (s.x - h.x) - h.s * (s.z - h.z), sgn = Math.abs(h.x) < 1 && h.a > 14 ? 0 : Math.sign(lx) || 1
        if (h.a < 14) { s.vx = sgn * 17 * h.c; s.x += sgn * 0.4 * h.c }
        else if (s.y > (h.y0 + h.y1) / 2) s.vy = 16; else s.vy = -9
      } else if (ny > Math.abs(nx)) { s.vy = Math.max(s.vy, 9); s.pitch = Math.max(0.15, s.pitch) } else if (ny < -Math.abs(nx)) s.vy = Math.min(s.vy, -5)
      else s.vx = nx * 15
      const word = { house: 'Folded into a rooftop', tower: 'Met a tower head on', leaf: 'Tangled in the treetops', rock: 'Creased on the rocks', boat: 'Ran into a ship', sail: 'Caught in the sails', scrap: 'Lost in the scrap', ice: 'Clipped the ice' }[h.kind] ?? 'Clipped a wall'
      h.met = true
      hurt(s, word, ev, h.kind)
      if (!s.alive) return
    } else if (gap < near && !h.met && s.safe <= 0) { h.close = Math.min(h.close ?? 9, gap) }
  }
  for (const h of hits) if (h.close !== undefined && !h.met && h.z - s.z > Math.max(h.a, h.b) + 0.5) { h.met = true; nearMiss(s, h.close, ev, h) }
}

export function nearMiss(s, gap, ev, at) {
  if (s.time - (s.lastNear ?? -9) < 0.28) return
  s.lastNear = s.time
  s.combo++; s.comboT = comboWindow(s); s.maxCombo = Math.max(s.maxCombo, s.combo); s.stats.nearMisses++
  s.bonus += 1 + s.fx.nearMissPayBonus
  ev.push({ t: 'near', combo: s.combo, gap, at })
  if (s.combo >= feverAt(s) && s.fever <= 0) { s.fever = feverTime(s); s.fevers++; s.combo = 0; s.comboT = 0; ev.push({ t: 'fever' }) }
}

// The marker and the scoring disc share the same clear radius.
export const archRadius = g => Math.min(3.2, Math.min(g.hw, g.hh) * 0.42)

/** Rings, arches and landmark openings: did the last step carry the plane through? */
export function crossGates(s, gates, pz, ev, px = s.x, py = s.y) {
  for (const g of gates) {
    if (g.done) continue
    // Intersect this flight segment with the opening in the arch's local frame.
    const sin = g.s ?? 0, cos = g.c
    const before = sin * (px - g.x) + cos * (pz - g.z)
    const after = sin * (s.x - g.x) + cos * (s.z - g.z)
    if (before < 0 || after > 0 || before <= after) continue
    const t = before / (before - after)
    const dx = px + (s.x - px) * t - g.x, dz = pz + (s.z - pz) * t - g.z
    const across = cos * dx - sin * dz, height = py + (s.y - py) * t - g.y
    g.done = true
    const offset = Math.hypot(across, height)
    const ok = g.name.startsWith('to:') ? offset < g.hw : Math.abs(across) < g.hw && Math.abs(height) < g.hh
    ev.push({ t: 'gate', g, ok, offset })
  }
}

export const streakWindow = s => 2.6 + s.fx.streakWindowBonus

export function gainStar(s, value, ev, at) {
  s.streak++; s.streakT = streakWindow(s)
  s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak)
  const n = value * (s.fever > 0 ? 2 : 1) * (s.twist.starMeterMul ?? 1)
  const bonus = s.streak % 10 === 0 ? 2 + s.fx.streakBonus : 0
  s.stars += n + bonus
  ev.push({ t: 'star', value: n, pay: n + bonus, streak: s.streak, bonus, at })
}

/** How far a run counts for: metres flown, sweetened by risk. */
export const scoreOf = (s) => Math.floor((s.dist + s.bonus) * s.diff.scoreMul * s.fx.scoreMul)
