/** Draws the world: light, sky, chunks, creatures, plane, scraps of paper. Knows nothing about rules. */
import {
  AdditiveBlending, Box3, DynamicDrawUsage, GLSL3, PlaneGeometry, ShaderMaterial, Euler, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three'
import { aimShadow, createPaperKit, setLinear, toGeometry } from './material.js'
import { PALETTES } from './palettes.js'
import { OWN_TIME, paint } from './weather.js'
import * as M from './models.js'
import * as B from './beasts.js'
import { createDownpour } from './downpour.js'
import { createBand3 } from './launchpad.js'
import { SIGN } from './places.js'

const V = (x, y, z) => new Vector3(x, y, z)
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _p = V(0, 0, 0), _s = V(1, 1, 1)
const lin = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map((v) => Math.pow(v, 2.2))
const lerp = (a, b, t) => a + (b - a) * t

/** How many dots to draw for each point of the page. A big screen is held to a budget, so an iPad or a 5K display starts out smooth. */
export function sharpness(w, h, dpr, most, pixels) { return Math.min(dpr, most, Math.max(1, Math.sqrt(pixels / Math.max(1, w * h)))) }

// `pixels` is the most the picture may hold, whatever the size of the screen
export const QUALITY = Object.freeze({
  low: { shadow: 1024, dpr: 1.25, pixels: 1.6e6, ahead: 5, scraps: 70 },
  mid: { shadow: 1024, dpr: 1.5, pixels: 2.4e6, ahead: 5, scraps: 140 },
  // an iPhone or iPad says it has few cores, but it has the graphics for a sharp picture
  phone: { shadow: 1024, shadowInterval: 1 / 30, dpr: 2, pixels: 3e6, ahead: 5, scraps: 140 },
  high: { shadow: 2048, dpr: 2, pixels: 3.5e6, ahead: 6, scraps: 260 },
})

class Pool {
  constructor(stage, arrays, max, { mat = 'paper', cast = true } = {}) {
    const geometry = arrays.isBufferGeometry ? arrays : toGeometry(arrays)
    this.mesh = new InstancedMesh(geometry, typeof mat === 'string' ? stage.kit[mat] : mat, max)
    this.tint = new InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3)
    this.tint.setUsage(DynamicDrawUsage)
    this.mesh.geometry.setAttribute('aTint', this.tint)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.userData.cast = cast
    this.mesh.count = 0
    this.max = max
    this.n = 0
    stage.scene.add(this.mesh)
    stage.pools.push(this)
  }
  add(x, y, z, rx = 0, ry = 0, rz = 0, s = 1, tint = null, order = 'YXZ') {
    if (this.n >= this.max) return
    _p.set(x, y, z); _q.setFromEuler(_e.set(rx, ry, rz, order)); typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s)
    this.put(_m.compose(_p, _q, _s), tint)
  }
  put(m, tint) {
    if (this.n >= this.max) return
    m.toArray(this.mesh.instanceMatrix.array, this.n * 16)
    const t = tint ?? WHITE; this.tint.array[this.n * 3] = t[0]; this.tint.array[this.n * 3 + 1] = t[1]; this.tint.array[this.n * 3 + 2] = t[2]
    this.n++
  }
  flush(warm = false) {
    // Once, before the first flight, everything that can ever appear is drawn at no size at all, so
    // the graphics chip has it ready and nothing stutters the first time it flies past.
    if (warm && !this.n) this.put(NOWHERE)
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n) { this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16); this.mesh.instanceMatrix.needsUpdate = true; this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, this.n * 3); this.tint.needsUpdate = true }
    this.n = 0
  }
}
const WHITE = [1, 1, 1], NOWHERE = new Matrix4().makeScale(0, 0, 0)

// All lanterns and fixed lamps share one depth-tested batch. Move the
// glow slightly off its emitter so the folded housing does not hide it.
function lightHalos(stage) {
  const mat = new ShaderMaterial({
    glslVersion: GLSL3, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uNight: stage.kit.U.uNight, uBend: stage.kit.U.uBend },
    vertexShader: `
      in vec3 aTint;
      uniform vec4 uBend;
      out vec2 vDisc;
      out vec3 vTint;
      void main() {
        vec3 p = instanceMatrix[3].xyz;
        float dz = max(0.0, cameraPosition.z - p.z);
        p.xy += vec2(uBend.x, -uBend.y)*dz*dz;
        vec4 view = viewMatrix * vec4(p, 1.0);
        float radius = instanceMatrix[0][0];
        view.xy += position.xy * radius;
        view.z += min(1.4, radius * 0.32);
        vDisc = position.xy;
        vTint = aTint * smoothstep(4.0, 14.0, dz) * (1.0 - smoothstep(85.0, 185.0, dz));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uNight;
      in vec2 vDisc;
      in vec3 vTint;
      out vec4 colour;
      void main() {
        float r = dot(vDisc, vDisc);
        float halo = max(0.0, 1.0 - r);
        float strength = halo*halo*(0.3 + 0.7/(1.0 + 25.0*r));
        colour = vec4(vTint, strength * (0.22 + uNight * 0.54));
      }`,
  })
  return new Pool(stage, new PlaneGeometry(2, 2), 128, { mat, cast: false })
}

export function createStage({ canvas, quality = 'high', preserve = false }) {
  const Q = QUALITY[quality] ?? QUALITY.high
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: preserve })
  renderer.setClearColor(0xf0d8ac, 1)
  renderer.autoClear = false
  const kit = createPaperKit({ shadowSize: Q.shadow || 16 })
  kit.prime(renderer)
  const scene = new Scene(), camera = new PerspectiveCamera(62, 1, 0.4, 900)
  scene.add(kit.sky)
  const stage = { renderer, kit, scene, camera, pools: [], chunks: [], quality, Q, time: 0, shake: 0, fov: 62, reduced: false, sky: { from: 'day', to: 'day', weather: 'clear' } }
  const P = (name, arrays, max, o) => { stage[name] = new Pool(stage, arrays, max, o) }

  P('archGuides', M.liftMarkerModel(), 48, { cast: false })
  P('archMarkers', M.archMarker(), 24, { cast: false })
  P('glints', M.glintModel(), 48, { cast: false })
  P('stars', M.starModel(), 140); P('gold', M.starModel(0xffe89a, 0xffb52e), 12)
  const bird = M.birdModel(0xfdf6e6, 0xf3dcc0), hawk = M.birdModel(0x7c4a3c, 0xa8644a, 0xf0c04a)
  P('birds', bird.body, 120); P('wings', bird.wing, 120); P('wings2', bird.wing2, 120); P('hawks', hawk.body, 4); P('hawkWings', hawk.wing, 4); P('hawkWings2', hawk.wing2, 4)
  P('kites', M.kiteModel(), 10)
  for (const [i, c] of [[0xd9553f, 0xfdf0d6], [0x3f86a3, 0xf8e3b0], [0xe6a33c, 0xfdf4e3]].entries()) P(`balloon${i}`, M.balloonModel(...c), 12)
  P('biplanes', M.biplaneModel(), 6); P('props', M.propModel(), 6)
  P('blades', M.scissorModel(false), 8); P('blades2', M.scissorModel(true), 8)
  for (const k of Object.keys(M.GIFTS)) P(`gift_${k}`, M.GIFTS[k](), 6)
  P('letters', M.letterModel(), 6); P('lanterns', M.lanternModel(), 90, { cast: false }); P('sails', M.sailsModel(), 24)
  P('gear0', gearArrays(0), 8); P('gear1', gearArrays(1), 8)
  P('train', M.trainModel(), 3); P('hooks', M.hookModel(), 4); P('beams', M.beamModel(), 3, { mat: 'veil', cast: false })
  P('windRibbons', M.windRibbon(), 32, { cast: false })
  P('wakeFoam', M.wakeModel(), 1, { mat: 'veil', cast: false })
  P('liftMarkers', M.liftMarkerModel(), 36, { cast: false })
  P('curls', M.ribbonModel(), 160, { mat: 'veil', cast: false }); P('scraps', M.scrapModel(), 420, { cast: false })
  P('darts', M.dartModel(), 24, { cast: false }); P('rings', M.ringModel(0xe2703c), 16, { cast: false }); P('streaks', M.gustModel(), 90, { mat: 'veil', cast: false })
  P('paperbirds', craneArrays(), 24)
  { const q = B.craneParts(); P('craneBodies', q.body, 22); P('craneLeft', q.left, 22); P('craneRight', q.right, 22) }
  P('dragonHeads', B.dragonHead(0xd8432f, 0xf2b23a), 1); P('dragonFins', B.dragonFin(0xf2b23a), 24); P('dragonLegs', B.dragonLeg(0xc93a2a, 0xf2b23a), 3); P('dragonTails', B.dragonTail(0xf2b23a), 1); P('pearls', B.pearl(), 10, { cast: false })
  P('whaleFaces', B.whaleFace(), 1); P('whaleFins', B.whaleFin(), 1); P('whaleFlukes', B.whaleFluke(), 1); P('sprays', B.sprayRing(), 4, { cast: false })
  P('octoHeads', B.octoHead(), 1); P('octoArms', B.armBit(), 90); P('catHeads', B.catHead(), 1); P('catPaws', B.catPaw(), 1)
  { const f = M.fishModel(); P('fish', f.body, 150); P('fishTails', f.tail, 150); P('jellies', M.jellyModel(), 40, { cast: false }); P('bubbles', M.bubbleModel(), 90, { mat: 'veil', cast: false }) }
  P('bolts', B.boltModel(), 3, { cast: false }); P('boltWarnings', B.warnModel(), 6, { mat: 'veil', cast: false }); P('halo', M.haloModel(), 26, { mat: 'veil', cast: false }); P('ripples', B.rippleModel(), 40, { mat: 'veil', cast: false })
  stage.dragon = B.createWorm(stage, { rings: 24, sides: 8, ring: (i) => { const r = i < 2 ? 1.3 + i * 0.2 : 1.75 * Math.min(1, (25 - i) / 13); return [r, r * 0.95] }, paint: (i, j) => (j === 0 || j === 7 ? 0xf7d489 : j === 3 || j === 4 ? 0xb52f27 : i % 2 ? 0xd8432f : 0xe5604a) })
  const GIRTH = [[0.7, 0.6], [2, 1.8], [2.8, 2.5], [3.05, 2.7], [2.85, 2.5], [2.3, 2], [1.6, 1.45], [0.95, 0.9], [0.45, 0.4]]
  stage.whale = B.createWorm(stage, { rings: 9, sides: 12, ring: (i) => GIRTH[i], paint: (i, j) => { const low = j <= 2 || j >= 9 ? (j === 0 || j === 11 || j === 1 || j === 10 ? 1 : 0.5) : 0; return low === 1 ? (i % 2 ? 0xf7efdc : 0xe6dcc6) : low ? 0x9dbfd0 : i % 2 ? 0x34668d : 0x3f759c } })
  stage.catArm = B.createWorm(stage, { rings: 8, sides: 9, ring: (i) => [2.5 + i * 0.42, 2.4 + i * 0.4], paint: (i, j) => (i % 2 ? 0xa85f2c : j % 2 ? 0xe39a4c : 0xeaa75c) })
  const lights = lightHalos(stage)
  stage.downpour = createDownpour(stage)
  stage.sling = createBand3(stage); P('dots', M.dotModel(), 20, { cast: false })

  // the plane
  stage.plane = new Group()
  stage.planeMesh = new Mesh(toGeometry(M.planeModel('classic', 0xf6ecd8, 0xd9694a)), kit.fold)
  stage.planeMesh.userData.cast = true
  stage.plane.add(stage.planeMesh)
  scene.add(stage.plane)
  stage.ball = new Mesh(toGeometry(B.ballModel(0xf6ecd8, 0xd9694a)), kit.body); stage.ball.visible = false; stage.ball.userData.cast = true; scene.add(stage.ball)
  stage.mates = [0, 1].map(() => { const m = new Mesh(stage.planeMesh.geometry, kit.body); m.visible = false; m.userData.cast = true; scene.add(m); return m })
  stage.rival = new Mesh(toGeometry(M.planeModel('dart', 0xd33a30, 0xfbe9d2)), kit.body); stage.rival.visible = false; stage.rival.userData.cast = true; scene.add(stage.rival)
  stage.ghost = new Mesh(toGeometry(M.planeModel('classic', 0xffffff, 0xcfe3f2)), kit.veil); stage.friend = new Mesh(stage.ghost.geometry, kit.body); stage.friend.visible = false; stage.friend.userData.cast = true; scene.add(stage.friend); stage.ghost.visible = false; scene.add(stage.ghost)

  /** A friend flies their own plane. */
  stage.setFriend = (skin) => { if (stage.friend.geometry !== stage.ghost.geometry) stage.friend.geometry.dispose(); stage.friend.geometry = toGeometry(M.planeModel(skin.silhouette ?? 'classic', skin.body, skin.accent)) }
  let currentSkin
  stage.setSkin = (skin) => {
    if (skin === currentSkin) return
    currentSkin = skin
    const old = stage.planeMesh.geometry
    stage.planeMesh.geometry = toGeometry(M.planeModel(skin.silhouette ?? 'classic', skin.body, skin.accent))
    stage.mates.forEach((m) => { m.geometry = stage.planeMesh.geometry })
    old.dispose()
    stage.ball.geometry.dispose(); stage.ball.geometry = toGeometry(B.ballModel(skin.body, skin.accent))
  }

  /* ---- light ---- */
  const U = kit.U
  const KEYS = ['skyTop', 'skyMid', 'skyLow', 'waterA', 'waterB', 'cloud', 'cloudShade', 'sunDisc']
  const cur = {}
  const bake = (p) => {
    const o = {}
    for (const k of KEYS) o[k] = lin(p[k])
    for (const k of ['sunGlow', 'sunCol', 'ambSky', 'ambGround']) o[k] = lin(p[k][0]).map((v) => v * p[k][1])
    p.ridges.forEach((c, i) => { o[`ridge${i}`] = lin(c) })
    o.sun = V(...p.sun).normalize().toArray(); o.sunView = V(...p.sunView).normalize().toArray(); o.ridge = p.ridge
    for (const k of ['night', 'fog', 'clouds', 'stars', 'aurora', 'moon', 'deep']) o[k] = [p[k] ?? 0]
    return o
  }
  const baked = new Map()
  const look = (zone, time, weather) => { const key = `${zone}|${time}|${weather}`; let b = baked.get(key); if (!b) baked.set(key, (b = bake(paint(PALETTES, zone, time, weather)))); return b }
  const apply = () => {
    const set = (u, k) => U[u].value.set(...cur[k])
    set('uSkyTop', 'skyTop'); set('uSkyMid', 'skyMid'); set('uSkyLow', 'skyLow'); set('uWaterA', 'waterA'); set('uWaterB', 'waterB'); set('uCloud', 'cloud'); set('uCloudShade', 'cloudShade'); set('uSunDisc', 'sunDisc')
    set('uSunGlow', 'sunGlow'); set('uSunCol', 'sunCol'); set('uAmbSky', 'ambSky'); set('uAmbGround', 'ambGround'); set('uSun', 'sun'); set('uSunView', 'sunView')
    for (let i = 0; i < 4; i++) set(`uRidge${i}`, `ridge${i}`)
    U.uSun.value.normalize(); U.uSunView.value.normalize()
    U.uFloorLight.value.set(...cur.sunCol.map((v, i) => v * 0.62 + cur.ambSky[i] * 0.85))
    U.uRidgeKind.value.set(...cur.ridge)
    const w = stage.sky.weather; U.uSnow.value = w === 'snow' ? 1 : 0; U.uWet.value = w === 'rain' || w === 'thunder' ? 1 : 0
    U.uNight.value = cur.night[0]; U.uFogK.value = Math.min(0.0078, cur.fog[0] * (stage.fogMul ?? 1)); U.uClouds.value = cur.clouds[0]; U.uStars.value = cur.stars[0]; U.uAurora.value = cur.aurora[0]; U.uMoon.value = cur.moon[0]; U.uDeep.value = cur.deep[0]
  }
  stage.setPlace = (zone, sky = { from: OWN_TIME[zone], to: OWN_TIME[zone], weather: 'clear' }, turn = 0) => {
    const A = look(zone, sky.from, sky.weather), B = look(zone, sky.to, sky.weather), t = turn
    stage.place = zone; stage.sky = sky; stage.turn = turn
    for (const k in A) cur[k] = t <= 0 ? [...A[k]] : A[k].map((v, i) => lerp(v, B[k][i], t))
    // The sun goes down behind the hills before the moon comes up, and the other way round.
    if (A.moon[0] !== B.moon[0]) { cur.moon = [t > 0.5 ? B.moon[0] : A.moon[0]]; const src = t > 0.5 ? B : A, down = 1 - Math.abs(t * 2 - 1); cur.sunView = [src.sunView[0], src.sunView[1] - down * 0.55, src.sunView[2]]; cur.sunDisc = [...src.sunDisc] }
    stage.night = cur.night[0]
    apply()
  }
  stage.setPlace('city')

  /* ---- chunks ---- */
  stage.addChunk = (c) => {
    const mesh = new Mesh(toGeometry(c.arrays.arrays ? c.arrays.arrays() : c.arrays), kit.paper)
    mesh.frustumCulled = false
    mesh.userData.cast = true
    scene.add(mesh)
    const item = { mesh, z0: c.z0, movers: c.movers, lights: c.lights.map(([x, y, z, r, color]) => [x, y, z, r, lin(color)]), box: reach(mesh.geometry.getAttribute('position').array) }
    stage.chunks.push(item)
    return item
  }
  stage.dropChunk = (item) => { scene.remove(item.mesh); item.mesh.geometry.dispose(); stage.chunks.splice(stage.chunks.indexOf(item), 1) }
  stage.clearChunks = () => { while (stage.chunks.length) stage.dropChunk(stage.chunks[0]); lastShadow = -Infinity }

  /* Only what can be seen is drawn, and only what can throw a shadow into view goes in the shadow picture. */
  const frustum = new Frustum(), _box = new Box3(), corner = V(0, 0, 0)
  const inView = (b) => { const far = Math.max(0, camera.position.z - b.min.z); _box.copy(b); _box.min.y -= far * far * U.uBend.value.y; return frustum.intersectsBox(_box) }
  const inShade = (b) => {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9
    for (let i = 0; i < 8; i++) { corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(U.uShadowM.value); x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y) }
    return x1 > -1 && x0 < 1 && y1 > -1 && y0 < 1
  }

  const signs = new Map()
  stage.addFish = (x, y, z, yaw, s, tint, beat, rx = 0) => { stage.fish.add(x, y, z, rx, yaw, 0, s, tint); stage.fishTails.add(x + Math.sin(yaw) * 1.05 * s, y, z + Math.cos(yaw) * 1.05 * s, rx, yaw + Math.sin(beat) * 0.55, 0, s, tint) }
  /* ---- moving furniture ---- */
  stage.drawMovers = (t) => {
    for (const c of stage.chunks) for (const m of c.movers) {
      const { kind, x, y, z, ry, s, o } = m
      if (kind === 'lantern') {
        const lx = x + Math.sin(t * 0.3 + z) * 1.5, ly = y + Math.sin(t * 0.5 + x) * 1.2
        const tint = LANTERN[o.c ?? 0]
        stage.lanterns.add(lx, ly, z, 0, t * 0.2 + x, 0, s, tint)
        if (!stage.lean && z < camera.position.z && z > camera.position.z - 185) lights.add(lx, ly, z, 0, 0, 0, 3.6 * s, tint)
      }
      else if (kind === 'sails') stage.sails.add(x, y, z, 0, ry, t * 0.6 + x, s, null, 'YXZ')
      else if (kind === 'gear') stage[`gear${o.i}`].add(x, y, z, 0, ry, t * o.spin, s)
      else if (kind === 'beam') stage.beams.add(x, y, z, 0, t * 0.5, 0, s)
      else if (kind === 'train') stage.train.add(((t * 11 + 60) % 190) - 110, y, z, 0, Math.PI, 0, 1)
      else if (kind === 'hook') stage.hooks.add(x, y, z, Math.sin(t * 0.8) * 0.12, ry, Math.sin(t * 0.6) * 0.1, s)
      else if (kind === 'paperbird') stage.paperbirds.add(x + Math.sin(t * 0.4 + z) * 6, y + Math.sin(t * 0.9 + x), z, 0, Math.cos(t * 0.4 + z) * 0.5 + 0.4, Math.sin(t * 1.4 + x) * 0.12, s, o.i ? [0.98, 0.72, 0.68] : null)
      else if (kind === 'balloon') stage[`balloon${o.i % 3}`].add(x, y + Math.sin(t * 0.6 + o.i) * 1.4, z, 0, t * 0.1 + o.i, 0, s)
      else if (kind === 'jelly') stage.jellies.add(x + Math.sin(t * 0.23 + z) * 2, y + Math.sin(t * 0.7 + x) * 1.6, z, 0, t * 0.15 + x, 0, [s * (1 - Math.sin(t * 1.4 + x) * 0.07), s * (1 + Math.sin(t * 1.4 + x) * 0.1), s * (1 - Math.sin(t * 1.4 + x) * 0.07)], JELLY[o.i ?? 0])
      else if (kind === 'steam') { for (let i = 0; i < 4; i++) { const u = (i / 4 + t * 0.11 + o.i * 0.3) % 1; stage.curls.add(x + Math.sin(u * 5 + o.i) * 1.2, y + u * 13, z, 0, t * 0.8 + i * 2, 0, [2.6 * Math.sin(u * Math.PI), 2.2, 2.6 * Math.sin(u * Math.PI)]) } }
      else if (kind === 'school') {
        // round and round, each one a little behind the next
        const w = t * 0.42 + x, R = 7
        for (let i = 0; i < o.n; i++) { const a = w - (i % 3) * 0.16 - Math.floor(i / 3) * 0.34, r = R + ((i * 7) % 5) * 0.7, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r * 1.3, Y = y + ((i * 3) % 4) * 0.9 + Math.sin(t + i) * 0.5, yaw = Math.PI - a - Math.sin(t * 7 + i) * 0.12; stage.addFish(X, Y, Z, yaw, 1.15, FISH[o.i], t * 9 + i) }
      }
      else if (kind === 'sign') {
        let mesh = signs.get(o.zone)
        if (!mesh) { mesh = stage.makeSign?.(o.zone); if (!mesh) continue; signs.set(o.zone, mesh); scene.add(mesh) }
        mesh.position.set(x, y, z); mesh.visible = true; mesh.userData.seen = t
      }
    }
    for (const m of signs.values()) if (m.userData.seen !== t) m.visible = false
  }

  stage.resize = (w, h, dpr = 1) => { stage.size = [w, h, dpr]; renderer.setPixelRatio(sharpness(w, h, dpr, stage.lean ? 1.25 : Q.dpr, Q.pixels) * (stage.scale ?? 1)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }

  /** Low-power mode: fewer pixels and no shadow pass, without rebuilding anything. */
  stage.setDetail = (low) => { const was = stage.lean; stage.lean = !!low; if (was !== stage.lean && stage.size) { lastShadow = -Infinity; stage.resize(...stage.size) } }
  const casters = []
  let warm = true, lastShadow = -Infinity
  stage.render = (dt, focus) => {
    stage.time += dt
    U.uTime.value = stage.time
    stage.flash = Math.max(0, (stage.flash ?? 0) - dt * 3.2); { const k = stage.reduced ? 0 : stage.flash * stage.flash * 1.6; U.uFlash.value.set(k * 0.92, k * 0.9, k * 1.1); U.uClouds.value = cur.clouds[0]; const lit = 1 + k * 0.6; U.uSkyMid.value.set(...cur.skyMid).multiplyScalar(lit); U.uSkyTop.value.set(...cur.skyTop).multiplyScalar(lit) }
    stage.downpour.update(stage.place, stage.sky.weather, focus.v ?? 0, dt, cur.night[0])
    if (warm && !signs.size) { const m = stage.makeSign?.('city'); if (m) { m.scale.setScalar(0); m.frustumCulled = false; signs.set('city', m); scene.add(m) } } else if (!warm) signs.get('city')?.scale.setScalar(1)
    // Distant paper layers move less than the near ridges as the pilot banks.
    U.uScroll.value.set(camera.position.x / 540, (camera.position.y - 20) / 950)
    if (!stage.lean) for (const c of stage.chunks) {
      for (const [x, y, z, radius, tint] of c.lights) {
        const depth = camera.position.z - z
        if (depth > 4 && depth < 185) lights.add(x, y, z, 0, 0, 0, radius, tint)
      }
    }
    for (const p of stage.pools) p.flush(warm)
    if (warm) { warm = false; renderer.compile(scene, camera) }
    U.uCam.value.copy(camera.position)
    kit.sky.position.copy(camera.position)
    camera.updateMatrixWorld()
    const casting = !!Q.shadow && !stage.lean
    if (casting && stage.time - lastShadow + 0.001 >= (Q.shadowInterval ?? 0)) {
      // Reuse both the depth map and its transform between mobile shadow passes.
      lastShadow = stage.time
      aimShadow(kit, _p.set(focus.x * 0.5, 6, focus.z - 40))
      casters.length = 0
      for (const c of stage.chunks) c.mesh.visible = inShade(c.box)
      scene.traverseVisible((o) => { if (o.isMesh && !o.userData.cast) { casters.push(o); o.visible = false } })
      scene.overrideMaterial = kit.depth
      renderer.setRenderTarget(kit.shadow.target)
      renderer.clear(false, true, false)
      renderer.render(scene, kit.shadow.cam)
      scene.overrideMaterial = null
      renderer.setRenderTarget(null)
      for (const o of casters) o.visible = true
    }
    frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const c of stage.chunks) c.mesh.visible = inView(c.box)
    U.uShadowOn.value = casting ? 1 : 0
    renderer.clear()
    renderer.render(scene, camera)
  }
  stage.dispose = () => { stage.clearChunks(); renderer.dispose() }
  return stage
}
/** The box around a cut chunk, with room for leaves that sway. */
function reach(p) {
  const b = new Box3(V(1e9, 1e9, 1e9), V(-1e9, -1e9, -1e9)), { min, max } = b
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < min.x) min.x = x; if (x > max.x) max.x = x; if (y < min.y) min.y = y; if (y > max.y) max.y = y; if (z < min.z) min.z = z; if (z > max.z) max.z = z }
  return b.expandByScalar(1)
}
const FISH = [lin(0xf7a04a), lin(0xf0d25a), lin(0x6fc6d8), lin(0xf08aa8)], JELLY = [lin(0xffb7d0), lin(0xb7d9ff), lin(0xffd9a0), lin(0xc9b7ff)]
const LANTERN = [lin(0xff9a5c), lin(0xffc46b), lin(0xff7a6b), lin(0xf9e0a0)]
export { FISH, JELLY, Pool, SIGN, lin }

import { Cut, craneBird, gearT } from './kit.js'
import { Geo } from './geo.js'
function gearArrays(i) { const k = new Cut(() => 0.5, new Geo(1024)); gearT(k, 7 + i * 3, [0xb9785f, 0x7f7aa8][i]); return k.g.arrays() }
function craneArrays() { const k = new Cut(() => 0.5, new Geo(256)); craneBird(k, 0xffffff); return k.g.arrays() }
