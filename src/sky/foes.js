/** Everything that moves and minds its own business until you meet it. Pure: positions in, events out. */
import { hitRadius, hurt, nearMiss } from './flight.js'

const RADIUS = { flock: 0.85, balloon: 2.7, kite: 1.7, plane: 2.3, hawk: 2, scissors: 2.3, rival: 1.2, bolt: 1.9 }
const NAME = { flock: 'Flew into a flock', kite: 'Tangled with a kite', plane: 'Met a biplane head on', hawk: 'Caught by the hawk', scissors: 'Snipped by the scissors', balloon: 'Bumped a balloon basket', rival: 'Traded paint with the Red Dart', bolt: 'Singed by lightning' }

export function wakeFoe(f) {
  f.parts = []
  if (f.kind === 'flock') for (let i = 0; i < f.n; i++) { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1; f.parts.push({ ox: -f.dir * row * 2.6, oy: Math.sin(i * 2.1) * 0.8, oz: side * row * 2.3, x: f.x, y: f.y, z: f.z, alive: true, ph: i * 1.3, near: 99 }) }
  else f.parts.push({ x: f.x, y: f.y, z: f.z, alive: true, near: 99, ph: f.seed })
  f.t = 0; f.pz = f.z; f.done = false
  return f
}

export function moveFoe(f, s, dt, ev) {
  f.t += dt
  const ahead = s.z - f.pz // metres still to go
  const p = f.parts[0]
  if (f.kind === 'flock') {
    for (const b of f.parts) { const u = s.z - (f.z + b.oz); b.x = f.x - f.dir * u * 0.34 + b.ox; b.y = f.y + b.oy + Math.sin(f.t * 1.6 + b.ph) * 0.6; b.z = f.z + b.oz }
  } else if (f.kind === 'balloon') { p.y = f.y + Math.sin(f.t * 0.7 + f.seed) * 1.6; p.x = f.x + Math.sin(f.t * 0.3 + f.seed) * 2 }
  else if (f.kind === 'kite') { p.x = f.x + Math.sin(f.t * 1.1 + f.seed) * 6; p.y = f.y + Math.sin(f.t * 2.2 + f.seed) * 2.6 }
  else if (f.kind === 'plane') {
    if (ahead < 150) { if (!f.called) { f.called = true; ev.push({ t: 'warn', kind: 'plane', f }) } f.pz += 20 * dt }
    p.z = f.pz; p.x = f.x + Math.sin(f.t * 0.8 + f.seed) * 2.2; p.y = f.y + Math.sin(f.t * 1.3) * 0.7
  } else if (f.kind === 'scissors') { p.y = f.y + Math.sin(f.t * 1.15 + f.seed) * 6; p.x = f.x + Math.cos(f.t * 0.6 + f.seed) * 4 }
  else if (f.kind === 'hawk') {
    if (ahead < 62 && !f.stage) { f.stage = 1; f.clock = 0; ev.push({ t: 'warn', kind: 'hawk', f }) }
    if (!f.stage) { p.x = f.x + Math.cos(f.t) * 9; p.z = f.z + Math.sin(f.t) * 9; p.y = 40 }
    else {
      f.clock += dt
      if (f.stage === 1) { p.x += (s.x - p.x) * Math.min(1, 2.6 * dt); p.y += (Math.min(43, s.y + 15) - p.y) * Math.min(1, 4 * dt); p.z = s.z - 26; if (f.clock > 1.5) { f.stage = 2; f.clock = 0; f.from = [p.x, p.y, 26]; f.aim = [s.x + s.vx * 0.35, s.y + s.vy * 0.2]; ev.push({ t: 'stoop', f }) } }
      else { const t = f.clock / 0.72; p.x = f.from[0] + (f.aim[0] - f.from[0]) * Math.min(1, t); p.y = f.aim[1] + (f.from[1] - f.aim[1]) * Math.pow(1 - Math.min(1, t), 2) + (t > 1 ? (t - 1) * 26 : 0); p.z = s.z - f.from[2] * (1 - t) + 0; if (t > 1.7) f.done = true }
    }
  }
  else if (f.kind === 'bolt') {
    // it shows where it will land long before it does
    p.y = s.y
    if (!f.stage && ahead < s.v * 1.5 && ahead > 0) { f.stage = 1; f.clock = 0; ev.push({ t: 'warn', kind: 'bolt', f }) }
    if (f.stage) { f.clock += dt; if (f.stage === 1 && (f.clock > 1.12 || ahead < 7)) { f.stage = 2; f.clock = 0; ev.push({ t: 'bolt', f }) } else if (f.stage === 2 && f.clock > 0.42) f.stage = 3 }
  }
  if (f.kind !== 'hawk' && ahead < -30) f.done = true
}

export function meetFoe(f, s, ev) {
  if (f.done || !s.alive) return
  if (f.kind === 'bolt' && f.stage !== 2 && !(f.stage === 3 && s.z < f.z - 2)) return
  const r0 = RADIUS[f.kind], r = r0 + hitRadius(s) * 0.8
  for (const p of f.parts) {
    if (!p.alive) continue
    const dx = s.x - p.x, dy = s.y - p.y, dz = s.z - p.z
    const d = Math.hypot(dx, dy, dz)
    if (d < r) {
      if (f.kind === 'balloon') {
        if (dy > -0.4) { if (!(p.bounced > f.t - 1)) { p.bounced = f.t; s.vy = 19; s.pitch = 0.36; s.stats.bounces++; ev.push({ t: 'boing', p }) } continue }
      }
      // Only the first half of a roll pays. A flock can overlap several ticks and wings.
      if (s.rollT > 0 && !p.met) {
        p.met = true
        if (s.rollT > 0.31 && !s.rollRewarded && s.safe <= 0 && s.boost <= 0 && s.fever <= 0) {
          const pay = 3 + s.fx.rollLevel
          s.rollRewarded = true
          s.stats.perfectRolls++
          s.stars += pay
          ev.push({ t: 'perfectRoll', pay })
        }
      }
      if ((s.rollT > 0 && s.fx.rollLevel > 0) || s.boost > 0 || s.fever > 0) { popFoe(f, p, s, ev, 'dash'); continue }
      if (s.rollT > 0 || s.safe > 0 || s.loopT > 0) { p.near = 99; continue }
      p.met = true
      hurt(s, NAME[f.kind], ev, f.kind)
      if (f.kind === 'flock' || f.kind === 'kite') p.alive = false
    } else if (!p.met && s.safe <= 0) {
      if (d < r + 2.4 + s.fx.nearMissBonus) p.near = Math.min(p.near, d - r)
      else if (p.near < 50 && (dz < -r0 || f.kind === 'hawk')) { p.met = true; nearMiss(s, p.near, ev, p) }
    }
  }
}

export function popFoe(f, p, s, ev, how) {
  p.hp = (p.hp ?? (f.kind === 'plane' || f.kind === 'hawk' ? 2 : 1)) - (how === 'dash' ? 9 : 1 + (s.fx.weaponPierceCount > 1 ? 1 : 0))
  if (p.hp > 0) { ev.push({ t: 'chip', p }); return false }
  p.alive = false; s.stats.popped++
  ev.push({ t: 'pop', kind: f.kind, p: { x: p.x, y: p.y, z: p.z }, how })
  if (f.parts.every((q) => !q.alive)) f.done = true
  return true
}
