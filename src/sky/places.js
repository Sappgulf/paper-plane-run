/**
 * The nine places. Each is a cross-section of stacked paper terraces plus a
 * deck of eighty-metre scenes; the world deals scenes, the scenes set the
 * table with pieces from kit.js.
 *
 * Forward is -z. A scene is written in its own space: x across the valley,
 * z from 0 (where the plane enters) to -80.
 */
import { PAT, blob, mixHex, shade } from './geo.js'
import { mulberry32 } from '../rng.js'
import * as K from './kit.js'
import * as N from './greens.js'
import * as R from './deep.js'
import * as D from './bigdesk.js'

export const CHUNK = 80
export const EDGE = 40 // how far sideways the plane may fly
export const CEILING = 46

const TAU = Math.PI * 2
const wave = (z, s) => Math.sin(z * 0.043 + s * 2.1) * 0.55 + Math.sin(z * 0.0193 + s * 5.3) * 0.45
const smooth = (t) => t * t * (3 - 2 * t)

/** Terraces: [distance from the river's middle, height, how much the edge wanders, top colour, side colour, pattern] */
const BANKS = {
  city: [[13, 1.6, 1.2, 0xe8d3aa, 0xc9a67c, PAT.cobble], [31, 4.6, 5, 0xb4c27c, 0xd6ad7a, PAT.grass], [52, 10, 8, 0x9cb26d, 0xc79c70, PAT.grass], [76, 18, 9, 0x89a668, 0xb4916c, PAT.grass], [100, 30, 9, 0x7d9c70, 0xa58a6c, PAT.grass]],
  harbor: [[50, 1.4, 11, 0xf6e6bd, 0xe6cd9a, PAT.none], [63, 5, 11, 0xa6c67f, 0xe0bd8a, PAT.grass], [82, 13, 10, 0x8bb678, 0xd0a87e, PAT.grass], [104, 26, 8, 0x78a878, 0xb99a7c, PAT.grass]],
  storm: [[17, 2, 4, 0x947fa6, 0x6a5986, PAT.print], [35, 6, 7, 0x8069a0, 0x5f4d7e, PAT.none], [56, 13, 8, 0x6d5a90, 0x524270, PAT.print], [80, 24, 8, 0x5c4b7c, 0x45375f, PAT.none], [102, 36, 7, 0x4e4069, 0x392d50, PAT.none]],
  sunset: [[12, 1.2, 5, 0xf3bd6c, 0xc26a47, PAT.grass], [33, 5.6, 9, 0xeda85c, 0xb95c42, PAT.grass], [54, 15, 9, 0xe39455, 0xad503d, PAT.none], [78, 28, 8, 0xd68150, 0x994539, PAT.none], [102, 42, 7, 0xc9704b, 0x873d36, PAT.none]],
  aurora: [[16, 1.1, 5, 0xe9f5fa, 0x8dbcd6, PAT.snow], [34, 5, 8, 0xdcedf7, 0x82afd0, PAT.snow], [55, 13, 9, 0xcfe5f3, 0x739fc6, PAT.snow], [79, 24, 8, 0xc2dbee, 0x648fb8, PAT.snow], [102, 38, 7, 0xb5d0e7, 0x587fab, PAT.snow]],
  midnight: [[25, 1.3, 6, 0x66639c, 0x443f74, PAT.grass], [42, 5.2, 8, 0x5b5792, 0x3c376a, PAT.grass], [62, 12, 8, 0x504b84, 0x342f5e, PAT.none], [85, 22, 8, 0x464077, 0x2d2852, PAT.none], [106, 34, 6, 0x3c3669, 0x272247, PAT.none]],
  dawn: [],
  reef: [[21, 1.5, 7, 0xf0dcb2, 0xd9b48e, PAT.sand], [37, 6, 8, 0xe9b7a4, 0xb98098, PAT.sand], [57, 14, 9, 0xc295ba, 0x7f6ba6, PAT.none], [80, 26, 8, 0x8b86ba, 0x5b6a9e, PAT.none], [103, 40, 7, 0x6a86b4, 0x466f96, PAT.none]],
  desk: [[47, 3, 3, 0xb8483c, 0xf5e8cb, PAT.none], [59, 8.6, 5, 0x2f6f7c, 0xf0dfba, PAT.none], [76, 17, 7, 0xd99a3a, 0xf5e8cb, PAT.none], [100, 31, 8, 0x5b6f3c, 0xeedcb6, PAT.none]],
}
/** What lies at the bottom where there is no water. */
const FLOOR = { reef: [0xe9d6a8, PAT.sand], desk: [0xb87a48, PAT.wood] }
/** Between two terraces the hillside is a stack of thinner sheets, each cut a little further back. */
const T = Object.fromEntries(Object.entries(BANKS).map(([zone, list]) => {
  const out = []
  list.forEach((t, j) => {
    const h0 = j ? list[j - 1][1] : 0, n = j === 0 ? 1 : Math.min(4, Math.round((t[1] - h0) / 2.7)), w = Math.min(2.6, 9 / n)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n, last = i === n - 1
      out.push({ e: t[0] + (i - n + 1) * w, h: h0 + (t[1] - h0) * k, wob: t[2], j, i, big: last, top: last ? t[3] : mixHex(t[4], t[3], 0.25 + 0.4 * k), side: zone === 'desk' ? t[4] : shade(t[4], -0.1 + 0.12 * k), pat: last ? t[5] : 0 })
    }
  })
  return [zone, out]
}))
/** The river's middle wanders; everything on the banks follows it. */
export const middle = (zone, z) => (zone === 'dawn' || zone === 'desk' ? 0 : (zone === 'harbor' ? 3 : 7) * (Math.sin(z * 0.0118) + 0.5 * Math.sin(z * 0.0207 + 1.3)))
const roll = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n) }
/** On the desk the hills are books: straight runs, with a step wherever one ends. */
const shelf = (t, s, z) => { const g = z / 5, n = Math.floor(g), at = (q) => t.e + (roll(Math.floor((q + t.i * 2 + t.j) / 4), s + t.i) - 0.5) * t.wob * 1.5; return at(n) + (at(n + 1) - at(n)) * (g - n) }
const edgeAt = (zone, t, side, z) => {
  const s = t.j * 3 + (side > 0 ? 1 : 7)
  if (zone === 'desk') return shelf(t, s, z)
  const hang = t.j ? 1 : 0.6
  return side * middle(zone, z) * hang + t.e + wave(z, s) * t.wob + Math.sin(z * 0.19 + s + t.i * 1.7) * (t.j ? 0.7 : 0.25) + Math.sin(z * 0.083 + s * 2 + t.i * 0.6) * (t.j ? 1.3 : 0.5)
}

/** Height of the ground (or water) at a point, in world metres. */
export function groundAt(zone, x, z) {
  const list = T[zone]
  let h = 0
  const s = x < 0 ? -1 : 1, a = Math.abs(x)
  for (let j = 0; j < list.length; j++) { if (a >= edgeAt(zone, list[j], s, z)) h = list[j].h; else if (list[j].big) break }
  return h
}
export const isWater = (zone, x, z) => zone !== 'dawn' && !FLOOR[zone] && groundAt(zone, x, z) === 0
const bankEdge = (zone, s, z) => edgeAt(zone, T[zone][0], s, z)

function terrain(k, zone, z0) {
  const g = k.g, list = T[zone], rows = 16, step = CHUNK / rows, OUT = 136
  const reach = list.length ? list[0].e + list[0].wob + 12 : OUT
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) for (let a = 0; a < reach; a += 34) {
    const x0 = s > 0 ? a : -a - 34, x1 = x0 + 34
    g.quad([x0, 0, -i * 16], [x1, 0, -i * 16], [x1, 0, -(i + 1) * 16], [x0, 0, -(i + 1) * 16], FLOOR[zone]?.[0] ?? 0xffffff, { pat: FLOOR[zone]?.[1] ?? PAT.water, plain: true })
  }
  if (zone === 'desk') for (const [w, y, c] of [[30, 0.05, 0x6d4636], [28.8, 0.1, 0x3f7466]]) for (let i = 0; i < 5; i++) g.quad([-w, y, -i * 16], [w, y, -i * 16], [w, y, -(i + 1) * 16], [-w, y, -(i + 1) * 16], c, { pat: PAT.snow, plain: true })
  for (const s of [-1, 1]) list.forEach((t, j) => {
    const h0 = j ? list[j - 1].h : 0, h = t.h, next = list[j + 1]
    const lip = shade(t.top, 0.32), top = { pat: t.pat, plain: true }, sd = { ao: 0.6, strip: true, pat: zone === 'desk' ? PAT.planks : PAT.card }
    for (let i = 0; i < rows; i++) {
      const za = -i * step, zb = za - step, A = z0 + za, B = z0 + zb
      const ea = s * edgeAt(zone, t, s, A), eb = s * edgeAt(zone, t, s, B)
      const oa = next ? s * (edgeAt(zone, next, s, A) + 0.6) : s * OUT, ob = next ? s * (edgeAt(zone, next, s, B) + 0.6) : s * OUT
      const w = 0.42, cover = zone === 'desk' ? D.COVER[Math.floor(roll(Math.floor((Math.round(A / 5) - 1 + t.i * 2 + t.j) / 4), j * 5 + (s > 0 ? 2 : 9)) * 8)] : 0, T0 = cover || t.top, L0 = cover ? shade(cover, 0.3) : lip
      if (s > 0) {
        g.quad([eb, h0 - 0.4, zb], [ea, h0 - 0.4, za], [ea, h, za], [eb, h, zb], t.side, sd)
        g.quad([ea + w, h, za], [oa, h, za], [ob, h, zb], [eb + w, h, zb], T0, top); g.quad([ea, h, za], [ea + w, h, za], [eb + w, h, zb], [eb, h, zb], L0, { plain: true })
      } else {
        g.quad([ea, h0 - 0.4, za], [eb, h0 - 0.4, zb], [eb, h, zb], [ea, h, za], t.side, sd)
        g.quad([oa, h, za], [ea - w, h, za], [eb - w, h, zb], [ob, h, zb], T0, top); g.quad([ea - w, h, za], [ea, h, za], [eb, h, zb], [eb - w, h, zb], L0, { plain: true })
      }
    }
  })
}

/* ---------- scattering ---------- */
class Set {
  constructor(k, zone, z0, r) { this.k = k; this.zone = zone; this.z0 = z0; this.r = r; this.taken = [] }
  y(x, z) { return groundAt(this.zone, x, this.z0 + z) }
  foot(x, z, w) { return Math.min(this.y(x - w, z), this.y(x + w, z), this.y(x, z - w), this.y(x, z + w), this.y(x, z)) }
  free(x, z, r) { return this.taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > t[2] + r) }
  /** Middle of the river here. */
  mid(z) { const a = this.zone, w = this.z0 + z; return a === 'dawn' ? 0 : (edgeAt(a, T[a][0], 1, w) - edgeAt(a, T[a][0], -1, w)) / 2 }
  hold(x, z, r) { this.taken.push([x, z, r]) }
  rnd(a, b) { return a + (b - a) * this.r() }
  /** Put `fn` on the ground at x,z facing ry. */
  put(x, z, ry, s, fn, r = 0) { if (r) this.hold(x, z, r); this.k.at(x, this.foot(x, z, r * 0.6), z, ry, s, fn) }
  /** Try `n` times to stand something of radius r between |x| a..b. */
  scatter(n, a, b, r, fn, o = {}) {
    for (let i = 0; i < n; i++) {
      const s = o.side ?? (this.r() < 0.5 ? -1 : 1), x = s * this.rnd(a, b), z = -this.rnd(o.z0 ?? 3, o.z1 ?? 77)
      if (!this.free(x, z, r)) continue
      const y = this.foot(x, z, r * 0.7)
      if (o.land && y <= 0) continue
      if (o.water && this.y(x, z) > 0) continue
      this.hold(x, z, r)
      fn(this.k, x, y, z, s)
    }
  }
}

const tree = (k, i, a, b, far) => { const p = a[i % a.length], q = b[i % b.length]; return far ? N.fanTree(k, p, q, { fins: 5, steps: 3 }) : i % 3 === 2 ? N.poplar(k, p, q) : i % 2 ? N.layerTree(k, p, q) : N.fanTree(k, p, q) }
let CACHE = null
/** Cut each repeated piece a few times up front; chunks stamp copies. */
function stock(rng) {
  if (CACHE) return CACHE
  const t = (n, f) => K.templates(rng, n, f)
  CACHE = {
    house: t(16, (k, i) => K.house(k, { kind: ['ridge', 'front', 'step', 'hip', 'mansard', 'flat', 'wing', 'ridge'][i % 8] })),
    cottage: t(7, (k, i) => K.house(k, { town: 'harbor', kind: ['front', 'wing', 'step', 'ridge', 'flat', 'front', 'wing'][i] })),
    farm: t(5, (k, i) => K.house(k, { town: 'farm', kind: ['barn', 'wing', 'ridge', 'barn', 'front'][i] })),
    villa: t(4, (k, i) => K.house(k, { town: 'dawn', kind: ['front', 'step', 'hip', 'wing'][i] })),
    tall: t(6, (k, i) => K.house(k, { h: 11 + k.r() * 6, w: 5.8, d: 5.6, kind: ['mansard', 'step', 'flat', 'hip', 'front', 'mansard'][i] })),
    tower: t(2, (k, i) => K.belltower(k, 23 + i * 6)),
    dome: t(1, (k) => K.dome(k)),
    round: t(6, (k, i) => tree(k, i, [0x7f9b5e, 0x8fa659, 0x6f9468], [0xa6bb72, 0xc0c477, 0x93b27a])),
    autumn: t(6, (k, i) => tree(k, i, [0xd97b3f, 0xc9573c, 0xe0a045], [0xeda55b, 0xe0804e, 0xf3c76a])),
    blossom: t(4, (k, i) => tree(k, i, [0xf0a7b8, 0xe58fa9], [0xfbd0d6, 0xf7b9c8])),
    violet: t(4, (k, i) => tree(k, i, [0x6f5a9c, 0x83569a], [0x9a78bd, 0xb07ab8])),
    cypress: t(2, (k, i) => K.cypress(k, 0, 0, 0, 1, [0x4f7560, 0x5e8263][i])),
    pine: t(3, (k, i) => N.starPine(k, [0x2f6470, 0x3a7480, 0x2a5768][i])),
    houseFar: t(9, (k) => K.house(k, { plain: true })),
    tallFar: t(3, (k, i) => K.house(k, { plain: true, h: 11 + k.r() * 6, w: 5.8, d: 5.6, kind: ['mansard', 'hip', 'front'][i] })),
    cottageFar: t(5, (k) => K.house(k, { town: 'harbor', plain: true })),
    pineFar: t(3, (k, i) => N.starPine(k, [0x2f6470, 0x3a7480, 0x2a5768][i], 0xeaf6fb, 5)),
    roundFar: t(4, (k, i) => tree(k, i, [0x7f9b5e, 0x8fa659, 0x6f9468], [0xa6bb72, 0xc0c477, 0x93b27a], true)),
    autumnFar: t(4, (k, i) => tree(k, i, [0xd97b3f, 0xc9573c, 0xe0a045], [0xeda55b, 0xe0804e, 0xf3c76a], true)),
    palm: t(3, (k, i) => N.palm(k, [0x5f9a5e, 0x74a860, 0x4f8d68][i])),
    boat: t(3, (k, i) => N.rowboat(k, [0x9c5a40, 0x3f7f98, 0xd2603f][i])),
    sail: t(6, (k, i) => (i === 5 ? N.trawler(k) : N.sailboat(k, [0xfdf4e3, 0xf6d9a8, 0xfffaf0, 0xf0b9a0, 0xfdf4e3][i], [0x3f7f98, 0xb8503a, 0x3a4c74, 0x5c8f6a, 0x8c4a4a][i], { masts: i === 2 || i === 4 ? 2 : 1, stripe: [0xe58a5a, 0xd9694a, 0x7fb0c4, 0xfaf0dc, 0xe0a840][i] }))),
    light: t(1, (k) => K.lighthouse(k)),
    galleon: t(1, (k) => K.galleon(k)),
    crane: t(1, (k) => K.crane(k)),
    ream: t(5, (k, i) => K.ream(k, 7 + i * 5)),
    pencil: t(4, (k, i) => K.pencil(k, 17 + i * 4, [0xe5b13d, 0xd2604e, 0x4f8fa8, 0x7fa05c][i])),
    heap: t(4, (k, i) => K.scrapHeap(k, 0.9 + i * 0.35)),
    gear: t(2, (k, i) => K.gearT(k, 7 + i * 3, [0xb9785f, 0x7f7aa8][i])),
    mill: t(1, (k) => K.windmill(k)),
    cabin: t(2, (k) => K.cabin(k)),
    ice: t(3, (k, i) => K.iceSpire(k, 10 + i * 6, [0x8fd0e6, 0x79bcdc, 0xa7dcea][i])),
    pagoda: t(2, (k, i) => K.pagoda(k, 3 + i)),
    castle: t(1, (k) => K.castle(k)),
    cloud: t(3, (k) => K.cloud(k, 0, 0, 0, 1)),
    dusk: t(2, (k) => K.cloud(k, 0, 0, 0, 1, 0xffd9ae, 0xe89a80)),
    grey: t(2, (k) => K.cloud(k, 0, 0, 0, 1, 0x9d8db6, 0x5f5282)),
    bird: t(2, (k, i) => K.craneBird(k, [0xfdf4e3, 0xf7c9c0][i])),
    fan: t(6, (k, i) => R.seaFan(k, R.CORAL[i])),
    fanFar: t(3, (k, i) => R.seaFan(k, R.CORAL[i * 2], 2)),
    tubes: t(5, (k, i) => R.tubes(k, R.CORAL[(i + 1) % 6])),
    tubesFar: t(2, (k, i) => R.tubes(k, R.CORAL[i + 3], 3)),
    brain: t(3, (k, i) => R.brain(k, R.CORAL[(i * 2 + 1) % 6])),
    table: t(5, (k, i) => R.table(k, R.CORAL[(i + 3) % 6], 2 + (i % 3))),
    kelp: t(4, (k, i) => R.kelp(k, 15 + i * 5, 3 + (i % 2), [0x6f9f4e, 0x8aa844, 0x4f8f62, 0xa8a84a][i])),
    kelpFar: t(2, (k, i) => R.kelp(k, 16 + i * 6, 2, 0x5f9462)),
    sub: t(1, (k) => R.submarine(k)),
    pile: t(6, (k, i) => D.pile(k, 6 + i * 3.4)),
    bookrow: t(4, (k, i) => D.bookRow(k, 3 + (i % 3), false)),
    clock: t(3, (k, i) => D.alarmClock(k, [0x2f7f86, 0xc8574a, 0xd99a3a][i])),
    globe: t(2, (k, i) => D.globe(k, i ? 0x6f8fc0 : 0x5aa3b4)),
    pot: t(3, (k) => D.penPot(k)),
    cactus: t(1, (k) => D.cactus(k)),
    ink: t(1, (k) => D.inkPot(k)),
    frame: t(1, (k) => D.pictureFrame(k)),
    domino: t(5, (k, i) => D.domino(k, 1 + ((i * 2 + 4) % 6), 1 + ((i * 5 + 2) % 6))),
  }
  return CACHE
}
/** Stamp a copy. Up the hill, where nobody flies, a plainer cut does. */
const st = (S, name, x, y, z, ry, s, i) => {
  const list = (Math.abs(x) > 50 && CACHE[`${name}Far`]) || CACHE[name], q = list[i ?? Math.floor(S.r() * list.length)]
  S.k.g.seed = (S.r() * 255) | 0
  S.k.at(x, y, z, ry, s, () => S.k.stamp(q))
}

function skyBits(S, name, n, lo = 26, hi = 44) {
  for (let i = 0; i < n; i++) { const s = S.r() < 0.5 ? -1 : 1; st(S, name, s * S.rnd(46, 92), S.rnd(lo, hi), -S.rnd(4, 76), 0, S.rnd(0.9, 1.7)) }
}

/* ---------- the small things ---------- */
/** Stairs cut into the hillside, from the first bank up as many sheets as there are. */
function stairs(S, z, s, most = 6) {
  const list = T[S.zone]
  for (let i = 1; i < Math.min(list.length, most); i++) {
    const h = list[i].h - list[i - 1].h, run = Math.max(2, Math.round(h / 0.55)) * 0.7, e = edgeAt(S.zone, list[i], s, S.z0 + z)
    S.k.at(s * (e - run + 0.35), list[i - 1].h, z, (s * Math.PI) / 2, 1, () => N.steps(S.k, h, 2.2, shade(list[i].side, 0.3)))
  }
  for (let x = list[0].e; x < 50; x += 3) S.hold(s * x, z, 1.6)
}
const some = (S, n, a, b, r, fn, o = {}) => S.scatter(n, a, b, r, (k, x, y, z, s) => k.at(x, y, z, o.turn ? S.rnd(-0.25, 0.25) + (s * Math.PI) / 2 : S.r() * 6, S.rnd(0.85, 1.2), () => fn(k, s)), { land: true, ...o })
const DRESS = {
  city(S) {
    some(S, 12, 18, 62, 2.2, (k) => N.flowerbed(k, 1.6, [[0xe25f6b, 0xf6c445], [0xf08fb0, 0xfff3e0], [0x8a7cc4, 0xfff3e0]][Math.floor(S.r() * 3)])); some(S, 7, 32, 72, 3.4, (k) => N.hedge(k, 5)); some(S, 6, 32, 72, 3.6, (k) => N.fence(k, 4)); some(S, 4, 34, 74, 4.6, (k) => N.plot(k, 8, 6, S.r() < 0.5 ? 'rows' : 'heads', 0x7ba05a, 0x9db968), { turn: true }); some(S, 6, 14, 24, 1.1, (k) => N.lamp(k)); some(S, 4, 30, 72, 3.4, (k) => N.wall(k, 4)); some(S, 8, 0, 18, 1.4, (k) => N.reeds(k), { land: false, water: true })
  },
  harbor(S) { some(S, 12, 50, 64, 2, (k) => N.rocks(k, 0xdcc39a)); some(S, 8, 48, 62, 2.4, (k) => k.stamp(CACHE.palm[Math.floor(S.r() * 3)])); some(S, 5, 62, 92, 3.6, (k) => N.fence(k, 4, 0xffffff)); some(S, 6, 62, 92, 2.2, (k) => N.flowerbed(k, 1.8, [0xf6c445, 0xffffff, 0xe25f6b])); some(S, 8, 10, 50, 2, (k) => N.rocks(k, 0xc9b08c), { land: false, water: true }) },
  storm(S) { some(S, 9, 16, 60, 2, (k) => { const c = [0xe0b566, 0xd98a6c, 0x5f86b0][Math.floor(S.r() * 3)]; for (let i = 0; i < 4; i++) k.at(S.rnd(-1.4, 1.4), i * 0.12, S.rnd(-1, 1), S.r() * 6, 1, () => k.g.slab([[-1.3, 1], [1.3, 1], [1.3, -1], [-1.3, -1]], 0, 0.1, i % 2 ? 0xf3e6cf : c, shade(c, -0.1), { pat: i % 2 ? PAT.print : PAT.checks })) }) },
  sunset(S) { some(S, 9, 14, 56, 2.2, (k) => N.haystack(k)); some(S, 5, 16, 60, 4.8, (k) => N.plot(k, 9, 6, S.r() < 0.6 ? 'rows' : 'heads', 0xc99a3c, 0xa9b05a), { turn: true }); some(S, 7, 14, 60, 3.8, (k) => N.fence(k, 5, 0xc98a5a)); some(S, 8, 14, 74, 2, (k) => N.rocks(k, 0xb8593f)); some(S, 6, 0, 18, 1.4, (k) => N.reeds(k, 0xb58a48), { land: false, water: true }) },
  aurora(S) { some(S, 3, 17, 46, 1.4, (k) => N.snowman(k)); some(S, 9, 15, 70, 2, (k) => N.rocks(k, 0xa9c6dc)); some(S, 5, 18, 46, 3.6, (k) => N.fence(k, 4, 0x8c5e4c)); some(S, 5, 16, 40, 1.1, (k) => N.lamp(k, 0x3f4a5c, 0xffc777)) },
  midnight(S) { some(S, 8, 26, 60, 1.1, (k) => N.lamp(k, 0x2f2850, 0xffb45c)); some(S, 9, 27, 72, 2.1, (k) => N.flowerbed(k, 1.6, [0xf08fc0, 0x9a86ff, 0xf6d0e4])); some(S, 7, 26, 60, 2, (k) => N.rocks(k, 0x6d679c)); some(S, 9, 2, 27, 1.4, (k) => N.reeds(k, 0x4f8f80), { land: false, water: true }) },
  dawn() {},
  reef(S) {
    some(S, 9, 0, 26, 1.6, (k) => R.starfish(k, S.r() < 0.5 ? 0xf08a4e : 0xe7688f), { land: false }); some(S, 10, 4, 58, 1.8, (k) => R.anemone(k, R.reefPick(k)), { land: false }); some(S, 7, 2, 40, 1.6, (k) => R.urchin(k), { land: false })
    some(S, 7, 3, 50, 2, (k) => R.scallop(k, [0xf6cdb4, 0xf2a88f, 0xd9c2ea][Math.floor(S.r() * 3)], S.rnd(0.6, 1.1)), { land: false }); some(S, 12, 12, 70, 2, (k) => N.rocks(k, 0xb99ab4), { land: false }); some(S, 9, 6, 60, 1.2, (k) => N.reeds(k, 0x5fa07a), { land: false })
  },
  desk(S) {
    const small = [(k) => D.eraser(k), (k) => D.paperclip(k), (k) => D.paperclip(k, 0xd2604e), (k) => D.pushPin(k), (k) => D.pushPin(k, 0xe5b13d), (k) => D.marble(k, 0x4f8fa8), (k) => D.marble(k, 0xc05a7a), (k) => D.notes(k), (k) => D.notes(k, 0xf2a3b4), (k) => D.parkedPlane(k)]
    some(S, 22, 3, 45, 2.8, (k) => small[Math.floor(S.r() * small.length)](k), { land: false }); some(S, 5, 4, 40, 7, (k) => D.paperSheet(k), { land: false }); some(S, 5, 12, 44, 3.4, (k) => D.die(k, S.rnd(3.6, 5)), { land: false })
  },
}

/* ---------- Paper City ---------- */
function cityBanks(S, o = {}) {
  // Houses in rows along both quays, then thinning up the hills.
  for (const s of [-1, 1]) {
    if (o.skip === s) continue
    for (let z = -5; z > -78; z -= S.rnd(7.4, 9.4)) {
      const x = s * (bankEdge('city', s, S.z0 + z) + S.rnd(5.6, 7.2))
      if (!S.free(x, z, 3.4) || S.r() < (o.gap ?? 0.12)) continue
      S.hold(x, z, 3.9); st(S, S.r() < 0.12 ? 'tall' : 'house', x, S.foot(x, z, 3), z, (s > 0 ? -1 : 1) * Math.PI / 2 + S.rnd(-0.08, 0.08), S.rnd(0.86, 1.04))
    }
  }
  S.scatter(o.houses ?? 26, 36, 80, 4.4, (k, x, y, z, s) => st(S, S.r() < 0.2 ? 'tall' : 'house', x, y, z, (s > 0 ? -1 : 1) * Math.PI / 2 + S.rnd(-0.5, 0.5), S.rnd(0.9, 1.15)), { land: true })
  S.scatter(o.trees ?? 34, 17, 100, 1.9, (k, x, y, z) => st(S, S.r() < 0.45 ? 'cypress' : 'round', x, y, z, S.r() * 6, S.rnd(0.8, 1.35)), { land: true })
  S.scatter(5, 0, 16, 2, (k, x, y, z) => st(S, 'boat', x, 0, z, S.rnd(-0.5, 0.5), 1.1), { water: true })
  if (o.dome !== false && S.r() < 0.5) { const s = S.r() < 0.5 ? -1 : 1, z = -S.rnd(20, 60); st(S, 'dome', s * 66, S.foot(s * 66, z, 6), z, -s * 1.3, 1.25) }
  skyBits(S, 'cloud', 2)
}
const CITY = {
  quay(S) { stairs(S, -13, 1); stairs(S, -66, -1); cityBanks(S); for (const z of [-22, -54]) { const h = S.rnd(8.5, 11); K.bunting(S.k, -21, h, z, 21, h + S.rnd(-1, 1), z - 5, 14, 2.4) } },
  bridges(S) {
    for (const [z, h, c] of [[-24, 9, 0xe4c49b], [-62, 11, 0xdab08a]]) { const m = S.mid(z); S.k.at(m, 0, z, 0, 1, () => K.bridge(S.k, 34, h, c)); S.hold(m - 14, z, 6); S.hold(m + 14, z, 6) }
    cityBanks(S)
  },
  aqueduct(S) { for (let x = -42; x <= 42; x += 14) S.hold(x, -42, 6); S.k.at(0, 0, -42, 0, 1, () => K.aqueduct(S.k, { span: 14, count: 9, h: 27, open: 19 })); cityBanks(S, { gap: 0.25 }) },
  towers(S) {
    const s = S.r() < 0.5 ? -1 : 1
    for (const [x, z, i] of [[s * 7, -16, 0], [-s * 9, -40, 1], [s * 10, -64, 0]]) { S.k.at(x, 0, z, 0, 1, () => { K.stack(S.k, 0, 0, 0, 6, 6, 2, 0.9, [0xcfae84, 0xe5cfa6]) }); S.hold(x, z, 7); st(S, 'tower', x, 1.8, z, S.rnd(-0.2, 0.2), 1, i) }
    cityBanks(S)
  },
  market(S) {
    cityBanks(S, { gap: 0.4 })
    for (const s of [-1, 1]) { const z = s > 0 ? -28 : -52, x = s * 25; st(S, 'tower', x, S.foot(x, z, 3), z, s * 0.3, 1.1, 1) }
    for (let i = 0; i < 3; i++) K.bunting(S.k, -25, 25 - i * 4, -52 + i * 3, 25, 25 - i * 4, -28 - i * 3, 22, 4)
  },
}

/* ---------- Cloud Harbor ---------- */
function isle(S, x, z, r, h = 3, tops = S.r() < 0.6 ? 'palm' : 'round') {
  const top = K.stack(S.k, x, -0.6, z, r, r * S.rnd(0.8, 1.15), h, 1.5, [0xf3e1b6, 0xe2c48e, 0xa9c47f, 0x8fb573], { taper: 0.5, cap: 0x9fc07e, topPat: PAT.grass })
  S.hold(x, z, r + 2)
  if (tops) for (let i = 0; i < 4; i++) { const a = S.r() * TAU, d = S.r() * top.rx * 0.6; st(S, tops, top.x + Math.cos(a) * d, top.y - 0.1, top.z + Math.sin(a) * d, a, S.rnd(0.7, 1.1)) }
  return top
}
function harborSea(S, o = {}) {
  S.scatter(o.isles ?? 3, 24, 48, 7, (k, x, y, z) => { S.taken.pop(); isle(S, x, z, S.rnd(4.5, 7.5), 3) }, { water: true })
  S.scatter(o.sails ?? 5, 4, 46, 3.4, (k, x, y, z) => { st(S, 'sail', x, 0, z, S.r() * 6, S.rnd(1, 1.7)); k.solid(x, 0, z, 2, 8, 3, 'boat') }, { water: true })
  S.scatter(20, 56, 104, 4.2, (k, x, y, z, s) => st(S, S.r() < 0.4 ? 'cottage' : S.r() < 0.4 ? 'palm' : 'round', x, y, z, -s * 1.57, S.rnd(0.9, 1.4)), { land: true })
  skyBits(S, 'cloud', 5, 20, 44)
}
const HARBOR = {
  open(S) { harborSea(S, { isles: 4, sails: 7 }) },
  arch(S) { const x = S.rnd(-8, 8); S.hold(x - 14, -40, 9); S.hold(x + 14, -40, 9); S.k.at(x, 0, -40, 0, 1, () => K.seaArch(S.k)); harborSea(S) },
  lighthouse(S) { const s = S.r() < 0.5 ? -1 : 1; for (const [a, z] of [[s, -26], [-s, -60]]) { const t = isle(S, a * 13, z, 9, 4, null); if (a === s) { st(S, 'light', t.x, t.y, t.z, 0, 1) } else { for (let i = 0; i < 3; i++) st(S, 'cottage', t.x - 4 + i * 4, t.y, t.z + (i % 2) * 2, S.r() * 6, 0.66) } } harborSea(S, { isles: 2 }) },
  galleon(S) { const x = S.rnd(-10, 10); S.hold(x, -40, 16); S.k.at(x, 0, -40, Math.PI / 2, 1.15, () => S.k.stamp(CACHE.galleon[0])); harborSea(S, { sails: 7 }) },
  docks(S) {
    const s = S.r() < 0.5 ? -1 : 1
    S.k.at(s * 10, 0, -30, 0, 1, () => S.k.stamp(CACHE.crane[0])); S.hold(s * 10, -30, 12)
    for (const z of [-12, -54]) { S.k.at(s * 52, 0, z, s * Math.PI / 2, 1, () => K.pier(S.k, 30)); S.hold(s * 36, z, 9) }
    for (let i = 0; i < 6; i++) { const c = [0xd9694a, 0x4a87a0, 0xe2b04f, 0x7c9a62][i % 4], x = -s * (22 + (i % 3) * 7), z = -44 - Math.floor(i / 3) * 6; S.k.g.box(x, 0, z, 6.4, 1, 5, 0x6e8c92); S.k.g.box(x, 1, z, 6, 2.8, 2.8, c, { pat: PAT.planks }); if (i % 2) S.k.g.box(x, 3.8, z, 6, 2.8, 2.8, shade(c, 0.2), { pat: PAT.planks }); S.k.solid(x, 0, z, 6.2, i % 2 ? 6.6 : 3.8, 3); S.hold(x, z, 5) }
    harborSea(S, { isles: 2, sails: 3 })
  },
}

/* ---------- Storm Scrapyard ---------- */
function stormYard(S, o = {}) {
  S.scatter(o.reams ?? 16, 24, 96, 5.5, (k, x, y, z) => st(S, 'ream', x, y, z, S.r() * 6, S.rnd(0.9, 1.3)), { land: true })
  S.scatter(o.heaps ?? 18, 16, 70, 4, (k, x, y, z) => st(S, 'heap', x, y, z, S.r() * 6, S.rnd(0.8, 1.3)), {})
  S.scatter(8, 40, 100, 3, (k, x, y, z) => st(S, 'pencil', x, y, z, 0, S.rnd(0.9, 1.4)), { land: true })
  skyBits(S, 'grey', 5, 24, 44)
}
const STORM = {
  stacks(S) {
    const side = S.r() < 0.5 ? -1 : 1
    const opening = S.z0 === 0
    for (const [offset, z, i] of [[6, -14, 2], [-11, -34, 3], [14, -50, 4], [-3, -70, 2]]) {
      const x = side * (opening ? Math.sign(offset) * Math.max(11, Math.abs(offset)) : offset)
      S.hold(x, z, 6)
      st(S, 'ream', x, 0, z, S.r() * 6, 1.05, i)
    }
    stormYard(S)
  },
  tape(S) { const x = S.rnd(-7, 7); S.hold(x, -40, 14); S.k.at(x, -1.5, -40, S.rnd(-0.12, 0.12), 1.15, () => K.tapeRoll(S.k)); stormYard(S) },
  pencils(S) { for (let i = 0; i < 9; i++) { const x = S.rnd(-24, 24), z = -8 - i * 8; if (!S.free(x, z, 5)) continue; S.hold(x, z, 5); st(S, 'pencil', x, S.foot(x, z, 1.5), z, S.r() * 6, 1.1) } stormYard(S) },
  clearing(S) { S.scatter(4, 22, 40, 4, (k, x, y, z) => st(S, 'heap', x, y, z, S.r() * 6, 1.1), {}); stormYard(S, { reams: 12, heaps: 8 }) },
  ruler(S) { for (const x of [-29, 0, 29]) S.hold(x, -36, 7); S.k.at(0, 0, -36, S.rnd(-0.14, 0.14), 1, () => K.rulerBridge(S.k, 76, 17)); stormYard(S) },
  gears(S) {
    const s = S.r() < 0.5 ? -1 : 1
    for (const [x, y, z, i, r] of [[s * 16, 14, -20, 1, 1.3], [-s * 15, 11, -44, 1, 1.2], [s * 10, 22, -64, 0, 1.2]]) { S.k.mover('gear', x, y, z, { i, s: r, spin: i ? 0.5 : -0.7 }); S.hold(x, z, 7); S.k.g.box(x, -1, z - 1.4, 1.6, y + 1, 1.2, 0x4d4168, { pat: PAT.checks }); S.k.solid(x, 0, z - 1, 2, y, 2) }
    stormYard(S)
  },
}

/* ---------- Golden Fold ---------- */
function goldenLand(S, o = {}) {
  S.scatter(o.trees ?? 26, 14, 74, 2, (k, x, y, z) => st(S, S.r() < 0.7 ? 'autumn' : 'cypress', x, y, z, S.r() * 6, S.rnd(0.8, 1.4)), { land: true })
  S.scatter(7, 18, 46, 6, (k, x, y, z) => K.wheat(k, x, y, z, 11, 9), { land: true })
  S.scatter(5, 18, 46, 4, (k, x, y, z, s) => st(S, 'farm', x, y, z, -s * 1.57, 0.95), { land: true })
  S.scatter(2, 34, 62, 4, (k, x, y, z, s) => st(S, 'mill', x, y, z, -s * 0.5, 1.2), { land: true })
  S.scatter(5, 0, 16, 2, (k, x, y, z) => st(S, 'boat', x, 0, z, S.rnd(-0.5, 0.5), 1.1), { water: true })
  skyBits(S, 'dusk', 3)
}
const SUNSET = {
  fields(S) { stairs(S, -58, 1); goldenLand(S); const s = S.r() < 0.5 ? -1 : 1, x = s * 19; st(S, 'mill', x, S.foot(x, -34, 3), -34, -s * 0.4, 1.35) },
  mesas(S) { const s = S.r() < 0.5 ? -1 : 1; for (const [x, z, r, h] of [[s * 15, -16, 7, 20], [-s * 17, -40, 9, 27], [s * 11, -66, 7, 24]]) { S.hold(x, z, r + 2); K.mesa(S.k, x, z, r, r * 1.2, h) } goldenLand(S) },
  arch(S) { const x = S.rnd(-6, 6); S.hold(x - 16, -40, 10); S.hold(x + 16, -40, 10); S.k.at(x, 0, -40, 0, 1.1, () => K.seaArch(S.k, { color: 0xc96a48, name: 'redrock arch', leaf: 0xe0a045, iw: 19, w: 38 })); goldenLand(S) },
  canyon(S) {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -8 - i * 21, x = s * (25 + wave(S.z0 + z, 4) * 5); S.hold(x, z, 11); K.mesa(S.k, x, z, 10.5, 13, 24 + S.rnd(0, 12)) }
    K.bunting(S.k, -20, 27, -30, 20, 25, -34, 18, 4); goldenLand(S, { trees: 12 })
  },
  crane(S) { const s = S.r() < 0.5 ? -1 : 1, t = K.stack(S.k, s * 14, -0.4, -44, 9, 9, 3, 1.6, [0xc2634a, 0xd67d52, 0xf0b56a], { cap: 0xf3cb70 }); S.hold(s * 14, -44, 11); S.k.at(t.x, t.y, t.z, s * 0.5, 2.1, () => { S.k.stamp(CACHE.bird[0]); S.k.solid(0, 0, 0, 3, 3, 6, 'bird'); S.k.solid(0, 3, 0.4, 14, 3, 1.6, 'wing') }); S.k.gate(t.x, t.y + 3, t.z - 1, 0.01, 0.01, '', 0); S.k.gates.pop(); goldenLand(S) },
}

/* ---------- Aurora Washi ---------- */
function snowLand(S, o = {}) {
  S.scatter(o.pines ?? 60, 15, 100, 2.1, (k, x, y, z) => st(S, 'pine', x, y, z, S.r() * 6, S.rnd(0.8, 1.6)), { land: true })
  S.scatter(4, 20, 44, 5, (k, x, y, z, s) => st(S, 'cabin', x, y, z, -s * S.rnd(1, 1.6), 1), { land: true })
  for (let i = 0; i < 5; i++) { const z = -S.rnd(4, 76), x = S.mid(z) + S.rnd(-10, 10); S.k.g.at(x, 0, z, S.r() * 6, 1, (g) => g.slab(blob(S.r, S.rnd(2, 4.4), S.rnd(1.6, 3), 7, 0.4), 0, 0.35, 0xeaf6fc, 0x8fc4dc)) }
}
const AURORA = {
  forest(S) { stairs(S, -30, -1); snowLand(S, { pines: 80 }) },
  ice(S) { const s = S.r() < 0.5 ? -1 : 1; for (const [x, z, i] of [[s * 7, -14, 2], [-s * 9, -34, 1], [s * 13, -52, 2], [-s * 4, -70, 1]]) { S.hold(x, z, 6); st(S, 'ice', x, -0.4, z, S.r() * 6, 1.35, i) } snowLand(S) },
  arch(S) { const x = S.rnd(-6, 6); S.hold(x - 15, -40, 9); S.hold(x + 15, -40, 9); S.k.at(x, 0, -40, 0, 1.05, () => K.seaArch(S.k, { color: 0x9fd2e6, name: 'ice arch', leaf: 0xf2f9fd, iw: 19, w: 36 })); snowLand(S) },
  viaduct(S) { for (let x = -45; x <= 45; x += 15) S.hold(x, -40, 6); S.k.at(0, 0, -40, 0, 1, () => K.aqueduct(S.k, { span: 15, count: 9, h: 29, open: 22, color: 0x9db4cf, name: 'snow viaduct', water: false })); S.k.mover('train', 0, 28.4, -40, {}); snowLand(S) },
  village(S) { S.scatter(14, 18, 48, 4.6, (k, x, y, z, s) => st(S, 'cabin', x, y, z, -s * S.rnd(1, 2), S.rnd(1, 1.3)), { land: true }); K.lanternString(S.k, -24, 14, -20, 24, 13, -26, 12, 3); K.lanternString(S.k, -24, 15, -52, 24, 14, -48, 12, 3); snowLand(S, { pines: 40 }) },
}

/* ---------- Midnight Origami ---------- */
function nightGarden(S, o = {}) {
  S.scatter(26, 27, 90, 2.2, (k, x, y, z) => st(S, S.r() < 0.6 ? 'violet' : 'blossom', x, y, z, S.r() * 6, S.rnd(0.8, 1.4)), { land: true })
  S.scatter(12, 24, 48, 2.4, (k, x, y, z) => S.k.at(0, y, 0, 0, 1, () => K.bamboo(S.k, x, z, 4)), { land: true })
  S.scatter(12, 2, 24, 2.4, (k, x, y, z) => K.lotus(k, x, 0.02, z, S.rnd(0.8, 1.3)), { water: true })
  if (o.pagodas !== false) S.scatter(2, 40, 66, 8, (k, x, y, z, s) => st(S, 'pagoda', x, y, z, -s * 0.3, S.rnd(1, 1.3)), { land: true })
  for (let i = 0; i < 9; i++) S.k.mover('lantern', S.rnd(-40, 40), S.rnd(9, 40), -S.rnd(2, 78), { s: S.rnd(0.8, 1.3), c: i % 4 })
}
const MIDNIGHT = {
  lake(S) { stairs(S, -40, 1); stairs(S, -12, -1); K.lanternString(S.k, -28, 17, -24, 28, 16, -30, 14, 4); K.lanternString(S.k, -28, 13, -58, 28, 15, -52, 14, 4); nightGarden(S) },
  moongate(S) { const x = S.rnd(-5, 5); S.hold(x, -40, 22); S.k.at(x, 0, -40, 0, 1.1, () => K.moonGate(S.k)); nightGarden(S) },
  pagodas(S) { const s = S.r() < 0.5 ? -1 : 1; for (const [x, z, i] of [[s * 10, -20, 1], [-s * 13, -56, 1]]) { const t = K.stack(S.k, x, -0.4, z, 9, 9, 2, 0.9, [0x3a3564, 0x5d5a8c]); S.hold(x, z, 10); st(S, 'pagoda', t.x, t.y, t.z, 0, 1.1, i) } nightGarden(S, { pagodas: false }) },
  bridges(S) { { const m = S.mid(-26); S.k.at(m, 0, -26, 0, 1, () => K.bridge(S.k, 60, 16, 0xb34a4f)); S.hold(m - 28, -26, 6); S.hold(m + 28, -26, 6) } const x = S.rnd(-12, 12); S.k.at(x, 0, -60, 0, 1, () => torii(S.k)); S.hold(x, -60, 12); nightGarden(S) },
  cranes(S) { for (let i = 0; i < 4; i++) S.k.mover('paperbird', S.rnd(-26, 26), S.rnd(12, 32), -10 - i * 18, { s: 1.4, i: i % 2 }); K.lanternString(S.k, -28, 20, -40, 28, 20, -44, 14, 5); nightGarden(S) },
}
function torii(k) {
  const g = k.g, c = 0xd2553f
  for (const x of [-9, 9]) { g.drum(x, 0, 0, 1, 0.8, 19, 8, c, { stripe: shade(c, 0.1) }); g.drum(x, 0, 0, 1.4, 1.3, 1.6, 8, 0x2f2850); k.post(x, 0, 0, 1, 19) }
  g.box(0, 15, 0, 22, 1.2, 1.1, c); g.box(0, 19, 0, 27, 1.5, 1.8, c, { top: 0x2f2850 }); g.box(0, 20.5, 0, 29, 0.8, 2.3, 0x2f2850); g.box(0, 16.2, 0.1, 2.4, 2.8, 0.9, 0xf0c46a, { glow: 0.3 })
  k.solid(0, 15, 0, 22, 1.2, 1.4); k.solid(0, 19, 0, 28, 2.3, 2)
  k.gate(0, 7.5, 0, 8, 7.4, 'red gate', 4)
}

/* ---------- First Light ---------- */
function cloudSea(S, o = {}) {
  S.scatter(o.puffs ?? 26, 0, 110, 3, (k, x, y, z) => st(S, 'cloud', x, -1.6, z, 0, S.rnd(1.2, 2.6)), {})
  const tops = [
    (k) => { for (let i = 0; i < 4; i++) K.roundTree(k, (k.r() - 0.5) * 8, 0.6, (k.r() - 0.5) * 8, 0.9, 0xf0a7b8, 0xfbd0d6) },
    (k) => { k.at(0, 0.6, 0, k.r() * 6, 0.9, () => k.stamp(CACHE.villa[Math.floor(k.r() * 4)])); K.roundTree(k, 4, 0.6, 2, 0.8, 0xf0a7b8, 0xfbd0d6) },
    (k) => { k.at(0, 0.6, 0, 0, 0.6, () => K.castle(k)) },
  ]
  S.scatter(o.far ?? 5, 44, 100, 9, (k, x, y, z) => K.floatIsland(k, x, S.rnd(10, 36), z, S.rnd(1, 1.7), { top: tops[Math.floor(S.r() * 3)] }), {})
  S.scatter(o.near ?? 2, 12, 36, 9, (k, x, y, z) => K.floatIsland(k, x, S.rnd(9, 26), z, S.rnd(0.8, 1.1), { top: tops[Math.floor(S.r() * 2)] }), {})
  skyBits(S, 'cloud', 5, 14, 46)
}
const DAWN = {
  islands(S) { cloudSea(S, { near: 5 }) },
  rainbow(S) { const x = S.rnd(-7, 7); S.hold(x - 18, -40, 6); S.hold(x + 18, -40, 6); S.k.at(x, 0, -40, 0, 1, () => K.rainbow(S.k, 18)); cloudSea(S) },
  open(S) { cloudSea(S, { near: 0 }) },
  castle(S) { const s = S.r() < 0.5 ? -1 : 1; S.hold(s * 15, -40, 14); K.floatIsland(S.k, s * 15, 10, -40, 1.7, { top: (k) => k.at(0, 0.6, 0, -k.g.m[1] * 2, 0.75, () => K.castle(k)) }); cloudSea(S) },
  chain(S) { for (let i = 0; i < 5; i++) { const x = Math.sin(i * 1.4 + S.z0) * 18, y = 8 + i * 4.5, z = -8 - i * 16; S.hold(x, z, 8); K.floatIsland(S.k, x, y, z, 0.85, { top: (k) => K.roundTree(k, 0, 0.6, 0, 1.2, 0xf0a7b8, 0xfbd0d6) }) } cloudSea(S, { near: 0 }) },
  balloons(S) { for (let i = 0; i < 6; i++) S.k.mover('balloon', S.rnd(-34, 34), S.rnd(10, 34), -6 - i * 13, { i, s: 1.1 }); cloudSea(S) },
}

/* ---------- Coral Deep ---------- */
function reefBed(S, o = {}) {
  S.scatter(o.coral ?? 26, 12, 62, 2.6, (k, x, y, z) => st(S, ['fan', 'tubes', 'table', 'brain', 'fan'][Math.floor(S.r() * 5)], x, y, z, S.rnd(-0.6, 0.6), S.rnd(0.8, 1.5)))
  S.scatter(o.kelp ?? 12, 22, 74, 2.4, (k, x, y, z) => st(S, 'kelp', x, y, z, 0, S.rnd(0.75, 1.15)), { land: true })
  S.scatter(16, 60, 104, 3, (k, x, y, z) => st(S, ['fan', 'tubes', 'kelp'][Math.floor(S.r() * 3)], x, y, z, 0, S.rnd(1.5, 2.6)), { land: true })
  S.scatter(o.rocks ?? 3, 24, 58, 6, (k, x, y, z) => { const t = K.stack(k, x, y - 0.4, z, S.rnd(4, 6), S.rnd(4, 5.4), 3 + Math.floor(S.r() * 3), 2.6, REEFROCK, { taper: 0.55, cap: 0xf0c4a6, wobble: 0.3 }); st(S, S.r() < 0.5 ? 'table' : 'tubes', t.x, t.y, t.z, 0, 1) })
  for (let i = 0; i < 3; i++) S.k.mover('jelly', S.rnd(-38, 38), S.rnd(14, 38), -S.rnd(4, 76), { s: S.rnd(0.8, 1.5), i: Math.floor(S.r() * 4) })
  for (let i = 0; i < 2; i++) S.k.mover('school', (S.r() < 0.5 ? -1 : 1) * S.rnd(16, 46), S.rnd(9, 30), -S.rnd(8, 72), { i: Math.floor(S.r() * 4), n: 6 + Math.floor(S.r() * 5) })
}
const REEFROCK = [0x6d6c9c, 0x8d7fae, 0xb98fb4, 0xe0a7a8]
const REEF = {
  garden(S) { S.scatter(14, 2, 20, 2.6, (k, x, y, z) => st(S, ['fan', 'tubes', 'table', 'brain'][Math.floor(S.r() * 4)], x, y, z, S.rnd(-0.6, 0.6), S.rnd(0.9, 1.6))); reefBed(S) },
  bones(S) { const m = S.mid(-36) * 0.5; for (let z = -4; z > -74; z -= 12) { S.hold(m - 13, z, 5); S.hold(m + 13, z, 5) } S.k.at(m, 0, -8, 0, 1, () => R.bones(S.k)); reefBed(S, { rocks: 1, coral: 20 }) },
  clam(S) { const s = S.r() < 0.5 ? -1 : 1, x = S.rnd(-5, 5); S.hold(x, -40, 19); S.k.at(x, 0, -40, s > 0 ? 0 : Math.PI, 1, () => R.clam(S.k)); for (const q of [-1, 1]) S.k.at(x - s * 17, 0, -40 + q * 12, 0, 1.6, () => S.k.stamp(CACHE.fan[q > 0 ? 0 : 2])); reefBed(S, { rocks: 2 }) },
  arch(S) { const x = S.rnd(-6, 6); S.hold(x - 15, -40, 9); S.hold(x + 15, -40, 9); S.k.at(x, 0, -40, 0, 1.08, () => { K.seaArch(S.k, { color: 0xb58fc0, name: 'coral arch', leaf: 0xf0a0a4, iw: 18, w: 36, green: false }); for (let i = 0; i < 6; i++) S.k.at(-12 + i * 4.8, 26.4 - Math.abs(i - 2.5) * 1.2, 2 - (i % 2) * 4, 0, 1.1, () => S.k.stamp(CACHE[['fan', 'tubes', 'table'][i % 3]][i % 5])) }); reefBed(S) },
  temple(S) { const m = S.mid(-40) * 0.6; for (const z of [-28, -40, -52]) { S.hold(m - 14, z, 9); S.hold(m + 14, z, 9) } S.k.at(m, 0, -40, 0, 1, () => R.temple(S.k)); reefBed(S, { rocks: 2 }) },
  sub(S) { const s = S.r() < 0.5 ? -1 : 1; S.k.at(s * 9, S.rnd(13, 18), -40, s * 0.5, 1, () => S.k.stamp(CACHE.sub[0])); S.hold(-s * 14, -30, 4); S.k.at(-s * 14, S.foot(-s * 14, -30, 2), -30, 0.6, 1.2, () => R.chest(S.k)); reefBed(S) },
  wreck(S) { const s = S.r() < 0.5 ? -1 : 1, x = s * 12; S.hold(x, -38, 15); S.k.at(x, -2.6, -38, s * 0.7, 1.1, () => S.k.stamp(CACHE.galleon[0])); S.hold(-s * 13, -58, 5); S.k.at(-s * 13, 0, -58, -0.4, 1.3, () => R.anchor(S.k)); S.hold(-s * 9, -22, 4); S.k.at(-s * 9, 0, -22, 0.3, 1.2, () => R.chest(S.k)); reefBed(S) },
  kelpwood(S) { for (let i = 0; i < 16; i++) { const x = S.rnd(-32, 32), z = -5 - i * 4.6; if (!S.free(x, z, 4.6)) continue; S.hold(x, z, 4); st(S, 'kelp', x, S.foot(x, z, 1), z, S.r() * 6, S.rnd(1.1, 1.6)) } reefBed(S, { kelp: 22, rocks: 2 }) },
}

/* ---------- Giant's Desk ---------- */
function deskTop(S, o = {}) {
  const big = ['pile', 'clock', 'pile', 'pot', 'cactus', 'ink', 'frame', 'pile', 'bookrow', 'domino', 'bookrow', S.r() < 0.4 ? 'globe' : 'pile']
  const seen = []
  S.scatter(o.big ?? 9, 27, 43, 7.4, (k, x, y, z, s) => { let n = big[Math.floor(S.r() * big.length)]; if (n !== 'pile' && seen.includes(n)) n = 'pile'; seen.push(n); st(S, n, n === 'bookrow' && s > 0 ? x - 6 : x, y, z, n === 'bookrow' ? 0 : -s * S.rnd(0.2, 0.7), S.rnd(0.86, 1.06)) })
  S.scatter(14, 50, 98, 6, (k, x, y, z, s) => st(S, S.r() < 0.62 ? 'pile' : S.r() < 0.5 ? 'bookrow' : ['pot', 'globe', 'cactus', 'clock', 'frame'][Math.floor(S.r() * 5)], x, y, z, -s * S.rnd(0.3, 0.9), S.rnd(1, 1.7)), { land: true })
}
const DESK = {
  blotter(S) { deskTop(S) },
  glasses(S) { const x = S.rnd(-3, 3); for (const q of [-25, 0, 25]) S.hold(x + q, -26, 6); S.hold(x - 25, -52, 7); S.hold(x + 25, -52, 7); S.k.at(x, 0, -26, S.rnd(-0.07, 0.07), 1.06, () => D.glasses(S.k)); deskTop(S, { big: 7 }) },
  cards(S) { const x = S.rnd(-6, 6); S.hold(x - 12, -42, 11); S.hold(x + 12, -42, 11); S.k.at(x, 0, -42, 0, 1, () => D.cards(S.k)); deskTop(S, { big: 7 }) },
  books(S) {
    const s = S.r() < 0.5 ? -1 : 1
    for (const [x, z, i] of [[s * 15, -14, 5], [-s * 20, -30, 4], [s * 22, -62, 5]]) { S.hold(x, z, 9); st(S, 'pile', x, 0, z, S.rnd(-0.3, 0.3), 1.1, i) }
    S.hold(-s * 2, -46, 15); S.k.at(-s * 2 - 11, 0, -46, 0, 1.12, () => D.bookRow(S.k, 3)); deskTop(S, { big: 6 })
  },
  mug(S) { const s = S.r() < 0.5 ? -1 : 1, x = -s * 5; S.hold(x, -40, 13); S.hold(x + s * 14, -40, 6); S.k.at(x, 0, -40, s > 0 ? 0 : Math.PI, 1.12, () => D.mug(S.k)); S.hold(x + s * 9, -58, 6); st(S, 'ink', x + s * 9, 0, -62, 0.3, 1); deskTop(S) },
  lamp(S) { const s = S.r() < 0.5 ? 0 : Math.PI; S.hold(s ? 25 : -25, -40, 9); S.k.at(0, 0, -40, s, 1, () => D.lamp(S.k)); deskTop(S, { big: 8 }) },
  dominoes(S) { for (let i = 0; i < 9; i++) { const z = -7 - i * 8, x = Math.sin(i * 0.9 + S.z0) * 17; S.hold(x, z, 4.4); st(S, 'domino', x, 0, z, Math.cos(i * 0.9 + S.z0) * 0.4, 1.15) } deskTop(S) },
  pots(S) { const s = S.r() < 0.5 ? -1 : 1; for (const [n, x, z] of [['pot', s * 8, -18], ['cactus', -s * 12, -38], ['globe', s * 13, -60]]) { S.hold(x, z, 9); st(S, n, x, 0, z, S.r() * 6, 1.15) } deskTop(S, { big: 7 }) },
}

export const SCENES = { city: CITY, harbor: HARBOR, storm: STORM, sunset: SUNSET, aurora: AURORA, midnight: MIDNIGHT, dawn: DAWN, reef: REEF, desk: DESK }
export const OPENERS = { city: 'quay', harbor: 'open', storm: 'stacks', sunset: 'fields', aurora: 'forest', midnight: 'lake', dawn: 'islands', reef: 'garden', desk: 'blotter' }
/** Room to move: laid under the big moments. */
export const ROOM = { city: 'quay', harbor: 'open', storm: 'clearing', sunset: 'fields', aurora: 'forest', midnight: 'lake', dawn: 'open', reef: 'garden', desk: 'blotter' }
/** The scene every place is remembered by; it is always dealt. */
export const LANDMARKS = { city: 'aqueduct', harbor: 'galleon', storm: 'tape', sunset: 'arch', aurora: 'viaduct', midnight: 'moongate', dawn: 'rainbow', reef: 'bones', desk: 'glasses' }

const SIGN = { city: 0xc75f3c, harbor: 0x3f8fae, storm: 0x6f5a9c, sunset: 0xe08a3c, aurora: 0x4aa58f, midnight: 0x5b4ba0, dawn: 0xe58fa0, reef: 0x2f9c9a, desk: 0x9c5a34 }
/** Two paper hoops at the end of a place; the one you fly through picks the next. */
function crossroads(S, choices) {
  const k = S.k
  choices.forEach((zone, i) => {
    const x = choices.length === 1 ? 0 : i ? 17 : -17, c = SIGN[zone], g = k.g, R = 11
    k.at(x, 17, -46, 0, 1, () => {
      const N = 24
      for (let j = 0; j < N; j++) {
        const a = (j / N) * TAU, b = ((j + 1) / N) * TAU, P = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z], col = j % 2 ? c : 0xfdf4e3
        g.quad(P(a, R, 0.6), P(a, R + 1.7, 0.6), P(b, R + 1.7, 0.6), P(b, R, 0.6), col, { plain: true, glow: 0.15 }); g.quad(P(b, R, -0.6), P(b, R + 1.7, -0.6), P(a, R + 1.7, -0.6), P(a, R, -0.6), col, { plain: true })
        g.quad(P(a, R, -0.6), P(a, R, 0.6), P(b, R, 0.6), P(b, R, -0.6), shade(c, -0.2), { plain: true }); g.quad(P(a, R + 1.7, 0.6), P(a, R + 1.7, -0.6), P(b, R + 1.7, -0.6), P(b, R + 1.7, 0.6), shade(c, 0.2), { plain: true })
      }
      k.gate(0, 0, 0, R * 0.86, R * 0.86, `to:${zone}`, 0)
      k.mover('sign', 0, R + 4.4, 0.4, { zone })
    })
  })
  // The bank of cloud that hides what comes next.
  for (let row = 0; row < 3; row++) for (let i = -5; i <= 5; i++) {
    const x = i * 25 + (row % 2) * 12 + S.rnd(-4, 4), y = 46 - row * 23 + S.rnd(-3, 3)
    st(S, S.zone === 'storm' ? 'grey' : S.zone === 'sunset' ? 'dusk' : 'cloud', x, y - 8, -70 + row * 4 + S.rnd(-1.5, 1.5), 0, S.rnd(4, 5))
  }
}

function finishLine(k) {
  const g = k.g
  for (const x of [-14, 14]) { g.drum(x, 0, 0, 0.7, 0.55, 30, 8, 0xfdf4e3, { stripe: 0xd9553f }); g.drum(x, 30, 0, 1.1, 0, 2, 6, 0xf0b429, { floor: true }); k.post(x, 0, 0, 0.7, 30) }
  for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) g.box(-13 + i * 2, 22.4 + j * 1.6, 0, 2, 1.6, 0.2, (i + j) % 2 ? 0x2f3a52 : 0xfdf4e3, { lid: false })
  K.bunting(k, -14, 21.6, 0.3, 14, 21.6, 0.3, 12, 2)
}

/**
 * Deal and cut one chunk.
 * @returns {{arrays, hits, gates, movers, lights, z0:number, zone:string, scene:string}}
 */
export function cutChunk({ zone, scene, index, rng, geo, choices = null, finish = null, extras = null }) {
  stock(mulberry32(1107))
  const k = new K.Cut(rng, geo.reset())
  const z0 = -index * CHUNK
  const S = new Set(k, zone, z0, rng)
  k.at(0, 0, z0, 0, 1, () => {
    terrain(k, zone, z0)
    if (extras) for (const e of extras) { const z = e.z - z0; S.hold(e.x, z, 7); K.stack(k, e.x, -0.3, z, 5, 5, 2, 0.8, [0xcfae84, 0xe5cfa6]); st(S, 'tower', e.x, 1.2, z, 0, 0.9, 0) }
    if (choices) { S.hold(-17, -46, 14); S.hold(17, -46, 14); S.hold(0, -46, 14); crossroads(S, choices); SCENES[zone][OPENERS[zone]](S) }
    else SCENES[zone][scene](S)
    DRESS[zone](S)
    if (finish !== null) { S.hold(-15, -finish, 5); S.hold(15, -finish, 5); k.at(S.mid(-finish), 0, -finish, 0, 1, () => finishLine(k)) }
  })
  return { arrays: k.g, hits: k.hits, gates: k.gates, movers: k.movers, lights: k.lights, z0, zone, scene }
}
export { SIGN, mixHex }
