/**
 * One flight, from launch to landing, with nothing drawn. The engine shows it,
 * the tests fly it.
 */
import { hashString, mulberry32 } from '../rng.js'
import { Geo } from './geo.js'
import { CHUNK, cutChunk, groundAt, isWater } from './places.js'
import { DIFFS, archRadius, createFlight, crossGates, gainStar, hurt, scoreOf, stepFlight, trimSpeed, tryRoll, wingmatePosition } from './flight.js'
import { LEG_CHUNKS, clearAt, dealLeg, dressChunk, waysOn } from './course.js'
import { meetFoe, moveFoe, popFoe, wakeFoe } from './foes.js'
import { CHASE_FROM, CHASE_SPAN, chaseFor, createChase, stepChase } from './chase.js'
import { AIR, skyFor, turnOfLight } from './weather.js'
import { MISS } from './medals.js'
import { TAILWIND, layRings } from './race.js'

const scratch = new Geo(60000)
const NOTHING = Object.freeze({ x: 0, y: 0, tuck: false })
const ARRIVED = { tutorial: 'Tutorial complete!', journey: 'Journey route complete!', layout: 'Custom route complete!', race: 'Course complete!' }
export const LAYOUT_SCALE = 2.4

// Test the closest point along this frame's flight, including high-speed grazes.
function pickupGap(p, s, x, y, z) {
  const dx = s.x - x, dy = s.y - y, dz = s.z - z
  const t = ((p.x - x) * dx + (p.y - y) * dy + (p.z - z) * dz) / (dx * dx + dy * dy + dz * dz || 1)
  const k = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - x - k * dx, p.y - y - k * dy, p.z - z - k * dz)
}

export function createRun(o = {}) {
  const diff = DIFFS[o.diff] ?? DIFFS.normal
  const twist = { ...(o.twist ?? {}) }
  const run = {
    kind: o.kind ?? 'classic', seed: o.seed ?? 1, diff, twist, length: o.length ?? 0,
    legs: [{ zone: o.zone ?? 'city', from: 0 }], chunks: [], ahead: o.ahead ?? 6,
    stars: [], gifts: [], drafts: [], gusts: [], foes: [], gates: [], darts: [], letters: [], rings: [],
    events: [], flow: { x: 0, y: 19 }, ended: false, letterTotal: 0, lost: o.letters ?? null,
    started: false, coast: 0, calm: o.kind === 'tutorial' || o.kind === 'layout' || o.kind === 'race',
    ringsHit: 0, ringsMissed: 0, ringTotal: 0, added: [], dropped: [],
  }
  const s = (run.s = createFlight({ diff, fx: o.fx, flare: o.flare ?? 1, twist }))
  if (run.kind === 'tutorial') s.folds = s.maxFolds = 9
  const fork = run.length === 0
  const total = fork ? Infinity : Math.ceil((run.length + 60) / CHUNK) + 3

  const chased = fork && o.chases !== false
  /** Give a leg its sky and its big moment. */
  const settle = (leg) => {
    const q = run.legs[leg]
    q.sky = skyFor({ seed: run.seed, leg, zone: q.zone, first: run.legs[0].zone, kind: run.kind, twist })
    const kind = chased ? chaseFor(run.seed, leg, q.zone) : null
    q.chase = kind ? createChase({ kind, seed: run.seed, leg, from: q.from + CHASE_FROM }) : null
  }
  settle(0)

  const legOf = (index) => Math.floor(index / LEG_CHUNKS)
  const deals = new Map()
  const sceneFor = (index) => {
    if (!fork) {
      const key = 'route'
      if (!deals.has(key)) deals.set(key, run.kind === 'tutorial' || run.kind === 'layout' ? Array(total).fill('quay') : dealLeg(run.seed, 0, run.legs[0].zone, total, false, false, { medalCourse: run.kind === 'race' }))
      return deals.get(key)[index]
    }
    const leg = legOf(index)
    if (!deals.has(leg)) deals.set(leg, dealLeg(run.seed, leg, run.legs[leg].zone, LEG_CHUNKS, true, !!run.legs[leg].chase))
    return deals.get(leg)[index % LEG_CHUNKS]
  }

  const addChunk = (index) => {
    const leg = fork ? legOf(index) : 0, zone = run.legs[leg].zone, scene = sceneFor(index)
    const choices = fork && index % LEG_CHUNKS === LEG_CHUNKS - 1 ? waysOn(run.seed, leg, zone) : null
    const finish = !fork && -(-index * CHUNK) <= run.length && (index + 1) * CHUNK > run.length ? run.length - index * CHUNK : null
    const rng = mulberry32(hashString(`${run.seed}|cut|${index}|${zone}`))
    const extras = run.kind === 'layout' ? layoutPosts(o.layout, index) : null
    const c = cutChunk({ zone, scene, index, rng, geo: scratch, choices, finish, extras })
    c.index = index; c.choices = choices
    c.arrays = o.view ? scratch.arrays() : null // the cutting table is shared, so take a copy now
    const nearHome = (index + 1) * CHUNK
    if (run.kind === 'race') { c.rings = layRings({ chunk: c, index, seed: run.seed, hits: run.chunks.flatMap((q) => q.hits).concat(c.hits), ground: (x, z) => groundAt(zone, x, z), last: run.lastRing }); if (c.rings.length) { run.path ??= [{ x: 0, y: 19, z: 0 }]; run.path.push(...c.rings); run.lastRing = c.rings.at(-1) } }
    const chase = run.legs[leg].chase, into = index * CHUNK - (chase?.from ?? 0), busy = !!chase && into > -CHUNK * 0.5 && into < CHASE_SPAN
    // through the big moment the stars lie where the creature will fly
    const trail = run.kind === 'race' ? (z) => ringLine(run.path, z) : busy && chase.kind !== 'whale' ? (z) => { const u = -z - chase.from; return u > 60 && u < CHASE_SPAN ? chase.line(u) : null } : null
    const laid = run.kind === 'layout' ? layoutThings(o.layout, index) : dressChunk({
      chunk: c, index, seed: run.seed, zone, metres: index * CHUNK, danger: diff.danger * (o.danger ?? 1), luck: s.fx.starChanceMul ?? 1, power: s.fx.powerChanceMul ?? 1,
      wealth: s.fx.doubleStarBonus ? s.fx.doubleStarBonus * 2 : 0, gustiness: twist.windMul === 0 ? 0 : 1 / (twist.windMul || 1), starMul: twist.starMul ?? 1, bias: o.bias ?? {}, flow: run.flow, trail, weather: run.legs[leg].sky.weather, calm: run.calm || busy || (!fork && nearHome > run.length),
    })
    const cut = (list) => (fork ? list : list.filter((e) => -e.z < run.length - 6))
    c.stars = cut(laid.stars); c.gifts = cut(laid.gifts); c.drafts = laid.drafts; c.gusts = cut(laid.gusts); c.foes = cut(laid.foes).map(wakeFoe)
    c.letters = []
    // One lost letter hides in each place, in the third or fourth scene.
    if (fork && run.lost && index % LEG_CHUNKS === 3 + (leg % 3) && (run.lost[zone] ?? 0) < 3 && !choices) {
      const r = mulberry32(hashString(`${run.seed}|letter|${leg}`)), spot = () => [(r() < 0.5 ? -1 : 1) * (22 + r() * 12), c.z0 - 12 - r() * 50], open = ([x, z]) => clearAt(c.hits, x, groundAt(zone, x, z) + 3.6, z, 2.2)
      let at = spot(); for (let i = 0; i < 24 && !open(at); i++) at = spot() // lost, but never inside a wall
      const [x, z] = at
      c.letters.push({ x, y: groundAt(zone, x, z) + 3.6, z, zone })
    }
    if (run.kind === 'tutorial') c.rings = tutorialRings(index); else c.rings ??= []
    run.ringTotal += c.rings.length
    run.chunks.push(c)
    run.added.push(c)
    gather()
  }
  const gather = () => {
    for (const k of ['stars', 'gifts', 'drafts', 'gusts', 'foes', 'gates', 'letters', 'rings']) run[k] = run.chunks.flatMap((c) => c[k])
    run.hits = run.chunks.flatMap((c) => c.hits)
  }
  const zoneAtZ = (z) => run.legs[fork ? Math.max(0, Math.min(run.legs.length - 1, Math.floor(-z / (LEG_CHUNKS * CHUNK)))) : 0].zone
  run.zoneAt = zoneAtZ
  const world = {
    ringCourse: run.kind === 'race',
    ground: (x, z) => groundAt(zoneAtZ(z), x, z), water: (x, z) => isWater(zoneAtZ(z), x, z) || zoneAtZ(z) === 'dawn',
    get hits() { return run.hits }, get drafts() { return run.drafts }, get gusts() { return run.gusts },
  }
  run.world = world
  const legNow = () => run.legs[fork ? Math.max(0, Math.min(run.legs.length - 1, legOf(Math.floor(s.dist / CHUNK)))) : 0]
  /** What the sky is doing around the plane, and how far the light has turned. */
  run.sky = () => { const q = legNow(); return { ...q.sky, turn: q.sky.from === q.sky.to ? 0 : turnOfLight((s.dist - q.from) / (fork ? LEG_CHUNKS * CHUNK : run.length)) } }

  /** Keep the road ahead cut and the road behind swept. Never cuts past a crossroads you have not flown. */
  run.tend = (budget = 9) => {
    const here = Math.floor(-s.z / CHUNK)
    while (run.chunks.length && run.chunks[0].index < here - 1) { run.dropped.push(run.chunks.shift()); gather() }
    let next = run.chunks.length ? run.chunks[run.chunks.length - 1].index + 1 : 0
    while (budget > 0 && next <= here + run.ahead && next < total && (!fork || legOf(next) < run.legs.length)) { addChunk(next); next++; budget-- }
  }
  run.tend(o.initialChunks ?? 9)

  const ev = run.events
  run.roll = (dir, up) => tryRoll(s, dir, up, ev)

  /** Let go of the band. aim: -1 left to 1 right. A sweet release carries a short tailwind with it. */
  const fling = (q, power, aim, sweet) => { q.v = trimSpeed(q) * (0.95 + 0.72 * power); q.vy = 3 + power * 7; q.pitch = 0.12 + 0.15 * power; q.vx = aim * power * 23; q.bank = aim * power * 0.8; if (sweet) q.boost = 0.85 }
  run.launch = (power, aim = 0, sweet = false) => { run.started = true; fling(s, power, aim, sweet); ev.push({ t: 'launch', power, sweet }) }
  /** Where a release from here would carry the plane, for the dotted line. */
  run.foresee = (power, aim, sweet, seconds = 1.5, dots = 14) => {
    const q = { ...s, stats: { ...s.stats } }, air = { ground: world.ground, water: world.water, hits: [], drafts: [], gusts: [] }, out = []
    fling(q, power, aim, sweet)
    const per = 4, dt = seconds / dots / per
    for (let i = 0; i < dots; i++) { for (let j = 0; j < per; j++) stepFlight(q, NOTHING, dt, air, []); out.push([q.x, q.y, q.z]) }
    return out
  }

  const arrive = () => { if (run.ended) return; run.ended = true; s.done = true; ev.push({ t: 'arrive', reason: ARRIVED[run.kind] ?? ARRIVED.journey }) }

  const formation = Array.from({ length: s.fx.wingmates ?? 0 }, () => ({}))
  run.step = (input, dt) => {
    if (!run.started || !s.alive || run.ended) return ev
    const px = s.x, py = s.y, pz = s.z, was = s.dist
    stepFlight(s, input, dt, world, ev)
    if (!s.alive) return ev
    crossGates(s, run.gates, pz, ev, px, py)

    // which way at the crossroads?
    for (const e of ev) {
      if (e.t !== 'gate' || !e.g.name.startsWith('to:') || e.seen) continue
      e.seen = true
      const zone = e.g.name.slice(3)
      if (e.ok) {
        run.pick = zone
        e.pay = 5 + Math.round(s.fx.gateStarBonus)
        s.stars += e.pay
        s.glide = Math.max(s.glide, 0.85)
      }
      e.sign = true
    }
    if (fork) {
      const end = run.legs.length * LEG_CHUNKS * CHUNK
      if (-s.z > end - 26) {
        const leg = run.legs.length - 1, ways = waysOn(run.seed, leg, run.legs[leg].zone)
        const zone = run.pick && ways.includes(run.pick) ? run.pick : ways[s.x < 0 ? 0 : 1]
        run.pick = null
        run.legs.push({ zone, from: end })
        settle(run.legs.length - 1)
        ev.push({ t: 'place', zone, from: end, leg: run.legs.length - 1 })
      }
    }

    for (const g of ev) if (g.t === 'gate' && g.ok && !g.sign && !g.paid) {
      g.paid = true
      const arch = g.g
      g.perfect = !run.calm && g.offset <= archRadius(arch)
      s.archChain = g.perfect ? s.archChain + 1 : 0
      g.chain = s.archChain
      if (g.perfect) {
        s.stats.perfectArches++
        s.magnet = Math.max(s.magnet, s.fx.gateStarBonus / 2)
        s.stats.bestArchChain = Math.max(s.stats.bestArchChain, g.chain)
      }
      g.pay = arch.pay + Math.round(s.fx.gateStarBonus) + (g.perfect ? 3 + Math.min(3, g.chain - 1) : 0)
      s.stars += g.pay; s.stats.threads++; s.bonus += 6
      s.stats.gauntlets = Math.floor(s.stats.threads / 3)
    }
    for (const g of ev) if ((g.t === 'core' || g.t === 'flare' || g.t === 'skim' || g.t === 'skimExit' || g.t === 'loop') && !g.banked) { g.banked = true; g.pay = g.pay ?? 4; s.stars += g.pay; s.bonus += g.pay * 2 }

    if (!fork && s.dist >= run.length) { arrive(); return ev }

    // stars, gifts, letters
    const pull = 2.6 + (s.fx.magnetBonus ?? 0) * 3.4 + (s.magnet > 0 ? 17 : 0) + (s.fever > 0 ? 5 : 0) + (s.loopT > 0 ? 12 : 0)
    const mates = formation.length
    for (let i = 0; i < mates; i++) wingmatePosition(s, i, formation[i])
    for (const c of run.chunks) {
      if (c.z0 < s.z - 90 || c.z0 - CHUNK > s.z + 30) continue
      let gone = false
      for (const p of c.stars) {
        const dz = p.z - s.z
        if (p.got || dz > 7 || dz < -26) continue
        const lead = Math.hypot(s.x - p.x, s.y - p.y, dz)
        let target = s, d = lead
        for (const mate of formation) {
          const gap = Math.hypot(mate.x - p.x, mate.y - p.y, mate.z - p.z)
          if (gap < d) { target = mate; d = gap }
        }
        const reach = pull + (mates ? 2.4 + mates * 1.6 : 0)
        if (d < 2.3) {
          p.got = true; gone = true
          const before = s.stars
          gainStar(s, p.gold ? 5 : 1, ev, p)
          if (target !== s) s.stats.wingmateStars += s.stars - before
        } else if (lead < reach + 2 || d < pull + 2) {
          const k = Math.min(1, (18 + s.v * 1.5) * dt / d)
          p.x += (target.x - p.x) * k; p.y += (target.y - p.y) * k; p.z += (target.z - p.z) * k
          p.pulled = true
        }
      }
      if (gone) { c.stars = c.stars.filter((p) => !p.got); run.stars = run.chunks.flatMap((q) => q.stars) }
      for (const p of c.gifts) if (!p.got && pickupGap(p, s, px, py, pz) < 3.4 + (s.fx.magnetBonus ?? 0) * 0.6) { p.got = true; gift(s, p.kind, ev); c.gifts = c.gifts.filter((q) => q !== p); run.gifts = run.chunks.flatMap((q) => q.gifts) }
      for (const p of c.letters) {
        if (p.got || pickupGap(p, s, px, py, pz) >= 3.8 + s.fx.magnetBonus + (s.magnet > 0 ? 3 : 0)) continue
        p.got = true
        c.letters = []
        run.letters = run.letters.filter(q => q !== p)
        const n = run.lost[p.zone] = (run.lost[p.zone] ?? 0) + 1
        const pay = n === 3 ? 25 : 10
        s.stars += pay; s.stats.letters++; run.letterTotal++
        ev.push({ t: 'letter', zone: p.zone, n, pay })
      }
      for (const p of c.rings) if (!p.done && s.z < p.z) { p.done = true; const ok = Math.hypot(s.x - p.x, s.y - p.y) < p.r + 0.6; if (ok) { s.stars++; run.ringsHit++; if (run.kind === 'race') s.boost = Math.max(s.boost, TAILWIND) } else run.ringsMissed++; ev.push({ t: 'ring', ok, p }) }
    }

    const leg = legNow()
    world.lift = AIR[leg.sky.weather].lift
    run.chase = leg.chase && s.dist > leg.chase.from && leg.chase.stage !== 'done' ? leg.chase : null
    if (run.chase) stepChase(run.chase, s, dt, ev)

    for (const f of run.foes) { if (f.done || f.z < s.z - 190) continue; moveFoe(f, s, dt, ev); meetFoe(f, s, ev) }

    // ink darts look after themselves
    if (s.fx.weaponLevel > 0) {
      s.shot -= dt
      if (s.shot <= 0) {
        let best = null, bd = s.fx.weaponRange
        for (const f of run.foes) if (!f.done && f.kind !== 'balloon' && f.kind !== 'bolt') for (const p of f.parts) { const dz = s.z - p.z; if (!p.alive || p.aimed || dz < 7 || dz > bd || Math.abs(p.x - s.x) > dz * 0.55 + 3 || Math.abs(p.y - s.y) > dz * 0.5 + 3) continue; best = { f, p }; bd = dz }
        if (best) { s.shot = s.fx.weaponCooldown; const n = s.fx.weaponDarts ?? 1; for (let i = 0; i < n; i++) run.darts.push({ x: s.x + (i - (n - 1) / 2) * 1.4, y: s.y - 0.2, z: s.z - 1.5, f: best.f, p: best.p, life: 1.6 }); if ((best.p.hp ?? 1) <= 1 && best.f.kind !== 'plane' && best.f.kind !== 'hawk') best.p.aimed = true; ev.push({ t: 'shoot' }) }
      }
      for (const d of run.darts) {
        d.life -= dt
        const tx = d.p.x - d.x, ty = d.p.y - d.y, tz = d.p.z - d.z, l = Math.hypot(tx, ty, tz) || 1, k = Math.min(l, (s.v + 70) * dt) / l
        d.dir = [tx / l, ty / l, tz / l]; d.x += tx * k; d.y += ty * k; d.z += tz * k
        if (l < 2.2 && d.p.alive) { d.life = 0; if (popFoe(d.f, d.p, s, ev, 'dart')) s.stars++ }
        if (!d.p.alive) d.life = 0
      }
      run.darts = run.darts.filter((d) => d.life > 0)
    }

    // Pip's near-miss rush: a chain of close calls carries the plane along
    if (o.pilot === 'daredevil' && s.combo > 1) s.v = Math.min(s.v + dt * Math.min(4, s.combo * 0.6), trimSpeed(s) + 26)
    void was
    return ev
  }
  run.score = () => scoreOf(s)
  /** Race time: the clock, and a little more for every ring that was missed. */
  run.clock = () => s.time + run.ringsMissed * MISS
  run.hurt = (why) => hurt(s, why, ev)
  return run
}

/** The line through the rings, for the stars to lie along. */
function ringLine(path, z) {
  const i = path.findIndex((p) => p.z <= z)
  if (i < 1) return null
  const a = path[i - 1], b = path[i], t = (a.z - z) / Math.max(1, a.z - b.z), k = t * t * (3 - 2 * t)
  return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k]
}

export function gift(s, kind, ev) {
  s.stats.powers++
  let mended = false
  if (kind === 'tape') { if (s.folds < s.maxFolds) { s.folds++; mended = true } else s.stars += 5 }
  const duration = { shield: 14 * s.fx.shieldDurationMul, boost: 3.6, magnet: 10 }[kind]
  const extended = !!duration && s[kind] > 0
  if (duration) s[kind] = duration + Math.min(duration / 2, Math.max(0, s[kind]))
  if (kind === 'shield') s.usedShield = true
  if (kind === 'boost') { s.v += 10; s.pitch = Math.max(s.pitch, 0) }
  ev.push({ t: 'gift', kind, mended, extended })
}

const TUTORIAL_PATH = [[-50, 0, 17], [-84, 10, 16], [-118, -9, 15], [-152, 0, 12], [-188, 0, 26], [-226, 9, 27], [-262, -4, 24], [-306, 0, 10], [-350, 0, 20], [-394, -12, 20], [-438, 12, 15], [-486, 0, 26], [-534, 0, 18], [-580, 0, 14]]
const tutorialRings = (index) => TUTORIAL_PATH.filter(([z]) => Math.floor(-z / CHUNK) === index).map(([z, x, y]) => ({ x, y, z, r: 4.6 }))

/* A hand-built course is drawn on a small map, so it is stretched to fit this sky. */
const mine = (layout, index) => (layout?.items ?? []).filter((it) => Number.isFinite(it.z) && Math.floor((it.z * LAYOUT_SCALE) / CHUNK) === index)
const layoutPosts = (layout, index) => mine(layout, index).filter((i) => i.t === 'building').map((i) => ({ x: i.x * LAYOUT_SCALE, z: -i.z * LAYOUT_SCALE }))
function layoutThings(layout, index) {
  const out = { stars: [], gifts: [], drafts: [], gusts: [], foes: [] }
  mine(layout, index).forEach((it, i) => {
    const x = it.x * LAYOUT_SCALE, y = (it.y || 8) * 1.6, z = -it.z * LAYOUT_SCALE
    if (it.t === 'star') out.stars.push({ x, y, z, gold: false })
    if (it.t === 'power') out.gifts.push({ x, y, z, kind: ['shield', 'boost', 'magnet', 'tape'][(index + i) % 4] })
    if (it.t === 'bird') out.foes.push({ kind: 'flock', n: 3, x, y, z, dir: i % 2 ? 1 : -1, seed: i, id: `l${index}-${i}` })
    if (it.t === 'scissors') out.foes.push({ kind: 'scissors', x, y, z, dir: 1, seed: i, id: `l${index}-${i}` })
  })
  if (index % 3 === 2) out.drafts.push({ x: index % 2 ? 9 : -9, z: -index * CHUNK - 40, r: 9, top: 41, y: 0, seed: index })
  return out
}
