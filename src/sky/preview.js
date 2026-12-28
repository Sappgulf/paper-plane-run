/** The Hangar's turntable: the same folded plane, on a desk mat. */
import { Color, DoubleSide, Mesh, MeshBasicMaterial, CircleGeometry, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { getSkin } from '../skins.js'
import { createPaperKit, setLinear, toGeometry } from './material.js'
import { planeModel } from './models.js'

export function createPlanePreview({ canvas, skinId, reducedMotion = false }) {
  if (!canvas) throw new TypeError('Plane preview requires a canvas')
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(new Color(0), 0)
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  const kit = createPaperKit({ shadowSize: 16 }), U = kit.U
  kit.prime(renderer)
  U.uShadowOn.value = 0; U.uFogK.value = 0; U.uBend.value.set(0, 0, 0, 0); U.uEdge.value = 0.35
  U.uSun.value.set(-0.5, 0.75, 0.45).normalize(); U.uSunView.value.set(0, 1, 0)
  setLinear(U.uSunCol.value, 0xffe9cc, 1.55); setLinear(U.uAmbSky.value, 0xeaf0f6, 0.95); setLinear(U.uAmbGround.value, 0xe0bfa0, 0.7)
  const scene = new Scene(), cam = new PerspectiveCamera(32, 1, 0.1, 60)
  const eye = new Vector3(0.62, 0.52, 0.86).normalize()
  const disc = new CircleGeometry(2.1, 56)
  const drop = new Mesh(disc, new MeshBasicMaterial({ color: 0xb9ab8f })), mat = new Mesh(disc, new MeshBasicMaterial({ color: 0xf3e9d6 }))
  drop.rotation.x = mat.rotation.x = -Math.PI / 2; drop.position.set(0.1, -0.84, 0.1); mat.position.y = -0.8
  scene.add(drop, mat)
  const shade = new Mesh(undefined, new MeshBasicMaterial({ color: 0xcdbd9e, side: DoubleSide })), plane = new Mesh(undefined, kit.paper)
  plane.frustumCulled = shade.frustumCulled = false
  scene.add(shade, plane)
  let frame = 0, dead = false, w = 0, h = 0
  const updateSkin = (id) => { const s = getSkin(id); plane.geometry?.dispose?.(); plane.geometry = toGeometry(planeModel(s.silhouette, s.body, s.accent)); shade.geometry = plane.geometry }
  const size = () => { const r = canvas.getBoundingClientRect(), a = Math.max(1, Math.round(r.width)), b = Math.max(1, Math.round(r.height)); if (a === w && b === h) return; w = a; h = b; renderer.setSize(w, h, false); cam.aspect = w / h; const far = 7.6 * Math.max(1, 1.15 / cam.aspect); cam.position.copy(eye).multiplyScalar(far); cam.lookAt(0, -0.3, 0); U.uCam.value.copy(cam.position); cam.updateProjectionMatrix() }
  const watch = new ResizeObserver(size); watch.observe(canvas)
  const paint = (t) => {
    const a = reducedMotion ? 0.5 : t * 0.00055
    plane.rotation.set(0.1, a, Math.sin(t * 0.0012) * 0.09, 'YXZ'); plane.position.y = 0.12 + (reducedMotion ? 0 : Math.sin(t * 0.0016) * 0.07)
    shade.rotation.set(0, a, 0); shade.scale.set(1, 0.001, 1); shade.position.set(0.24, -0.78, 0.14)
    renderer.render(scene, cam)
  }
  const loop = (t) => { if (dead) return; paint(t); if (!reducedMotion) frame = requestAnimationFrame(loop) }
  updateSkin(skinId); size(); loop(900)
  return {
    canvas,
    updateSkin: (id) => { updateSkin(id); if (reducedMotion) paint(0) },
    dispose() { if (dead) return; dead = true; cancelAnimationFrame(frame); watch.disconnect(); plane.geometry.dispose(); renderer.dispose() },
  }
}
