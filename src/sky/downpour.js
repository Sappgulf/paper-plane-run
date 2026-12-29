/** Rain, snow and blown petals. One draw call: every scrap finds its own place around the camera on the card. */
import { BufferAttribute, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three'

const VERT = /* glsl */ `
in vec3 aSeed; in float aKind;
uniform vec3 uCam, uFall, uGo; uniform float uTime, uSize, uLong, uSpin; uniform vec3 uBox;
out vec2 vP; flat out float vK; out float vA;
void main(){
  float slow = 0.75 + 0.5*aKind;
  vec3 w = aSeed*uBox + uFall*slow*uTime;
  if (uSpin > 0.0) w += vec3(sin(uTime*1.3+aKind*40.0), 0.0, cos(uTime*1.1+aKind*31.0))*1.1;
  vec3 lo = uCam + vec3(-0.5*uBox.x, -0.5*uBox.y, -uBox.z);
  w = lo + mod(w - lo, uBox);
  vec2 q = position.xy; vec3 view = normalize(uCam - w), at;
  if (uSpin < 0.0) {
    at = w + (vec4(q * uSize * (0.6 + aKind), 0.0, 0.0) * viewMatrix).xyz;
  } else if (uSpin > 0.0) {
    float a = uTime*(2.0+3.0*aKind)*uSpin + aKind*50.0, b = uTime*(1.5+2.0*aKind) + aKind*20.0;
    vec3 r = vec3(cos(a), 0.0, sin(a)), u = vec3(sin(a)*sin(b), cos(b), -cos(a)*sin(b));
    at = w + (r*q.x + u*q.y)*uSize*(0.7+0.7*aKind);
  } else {
    vec3 run = uFall*slow - uGo; vec3 along = normalize(run), across = normalize(cross(along, view));
    at = w + along*q.y*uLong*(0.6+0.8*aKind) + across*q.x*uSize;
  }
  vP = q; vK = aKind;
  float d = uCam.z - w.z;
  vA = smoothstep(1.5, 7.0, d)*(1.0-smoothstep(uBox.z*0.7, uBox.z, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`
const FRAG = /* glsl */ `
precision highp float;
in vec2 vP; flat in float vK; in float vA;
uniform vec3 uTintA, uTintB; uniform float uStrength, uSpin, uLeaf, uBubble;
layout(location=0) out vec4 o;
void main(){
  float a = vA*uStrength;
  if (uBubble > 0.5) {
    float r = length(vP);
    float rim = smoothstep(0.54, 0.87, r) * (1.0 - smoothstep(0.87, 1.0, r));
    float glint = 1.0 - smoothstep(0.08, 0.32, length(vP - vec2(-0.35, 0.44)));
    a *= rim + glint;
  } else if (uSpin > 0.0) { if (uLeaf > 0.5) { if (abs(vP.x) > (1.0-vP.y*vP.y)*0.7) discard; } else if (max(abs(vP.x)*0.87+abs(vP.y)*0.5, abs(vP.y)) > 0.92) discard; }
  else a *= 1.0-abs(vP.y)*0.7;
  o = vec4(mix(uTintA, uTintB, vK)*(0.92+0.08*sign(vP.x)), a);
}`

const pick = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
const LEAVES = { city: [0xf6e2b8, 0xe08a5c], harbor: [0xffffff, 0xf0b9a0], storm: [0xd9cbe8, 0x9d86b8], sunset: [0xf0a24a, 0xc9502f], aurora: [0xffffff, 0xbfe0ee], midnight: [0xf7b9c8, 0xb892e0], dawn: [0xffd3dc, 0xf08fa9], reef: [0x9fd8a0, 0xf2a0b0], desk: [0xfffaf0, 0xf2d9a4] }
/** What hangs in the air of a place when nothing else is falling. */
const AMBIENT = { reef: 'bubbles', desk: 'dust' }
const KIND = {
  rain: { n: 1, fall: [-3, -44, 0], size: 0.035, long: 0.85, spin: 0, strength: 0.5, box: [46, 34, 58], tint: [0xdcefff, 0xa8cbe8] },
  thunder: { n: 1, fall: [-11, -48, 0], size: 0.04, long: 1.05, spin: 0, strength: 0.55, box: [46, 34, 58], tint: [0xe2dcff, 0xa9a4dc] },
  snow: { n: 0.9, fall: [-1.6, -4.2, 1], size: 0.15, long: 1, spin: 1, strength: 0.95, box: [54, 40, 62], tint: [0xffffff, 0xd9ecfa] },
  bubbles: { n: 0.13, fall: [0.4, 2.6, 0], size: 0.19, long: 1, spin: -1, strength: 0.72, box: [50, 40, 56], tint: [0xffffff, 0xbdf3ec] },
  dust: { n: 0.16, fall: [0.5, -0.3, 0.2], size: 0.05, long: 1, spin: 0.4, strength: 0.7, box: [44, 34, 46], tint: [0xfff3d0, 0xffd89a] },
  wind: { n: 0.2, fall: [-13, -2.2, 3], size: 0.24, long: 1, spin: 1.4, strength: 1, box: [64, 40, 70], leaf: 1 },
}
export function createDownpour(stage) {
  const MAX = { low: 340, mid: 620, phone: 620, high: 1000 }[stage.quality] ?? 1000
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  const seed = new Float32Array(MAX * 3), kind = new Float32Array(MAX)
  for (let i = 0; i < MAX; i++) { seed[i * 3] = (i * 0.7548776) % 1; seed[i * 3 + 1] = (i * 0.5698403) % 1; seed[i * 3 + 2] = (i * 0.3819) % 1; kind[i] = (i * 0.6180339) % 1 }
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 3)); g.setAttribute('aKind', new InstancedBufferAttribute(kind, 1))
  const v = () => ({ value: new Vector3() }), f = (n = 0) => ({ value: n })
  const u = { uCam: stage.kit.U.uCam, uTime: stage.kit.U.uTime, uFall: v(), uGo: v(), uBox: v(), uTintA: v(), uTintB: v(), uSize: f(), uLong: f(1), uSpin: f(), uStrength: f(), uLeaf: f(), uBubble: f() }
  const mesh = new Mesh(g, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: 2 }))
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; stage.scene.add(mesh)
  let now = null, amount = 0
  return {
    mesh,
    update(place, weather, speed, dt, night = 0) {
      if (AMBIENT[place] && (!KIND[weather] || weather === 'wind')) weather = AMBIENT[place]
      const want = KIND[weather] ? 1 : 0, key = `${weather}|${place}`
      const k = KIND[weather]
      if (key !== now) {
        now = key
        amount = Math.min(amount, 0.2)
        if (k) {
          u.uFall.value.set(...k.fall)
          u.uBox.value.set(...k.box)
          u.uSize.value = k.size
          u.uLong.value = k.long
          u.uSpin.value = k.spin
          u.uLeaf.value = k.leaf ?? 0
          u.uBubble.value = weather === 'bubbles' ? 1 : 0
          const [a, b] = k.leaf ? LEAVES[place] : k.tint
          u.uTintA.value.set(...pick(a))
          u.uTintB.value.set(...pick(b))
        }
      }
      if (k) g.instanceCount = Math.floor(MAX * k.n * (stage.reduced ? 0.35 : 1) * (stage.lean ? 0.5 : 1))
      amount += (want - amount) * Math.min(1, dt * 1.5)
      mesh.visible = !!want && amount > 0.02
      if (mesh.visible) { u.uStrength.value = KIND[weather].strength * amount * (1 - night * 0.35); u.uGo.value.set(0, 0, -speed) }
    },
  }
}
