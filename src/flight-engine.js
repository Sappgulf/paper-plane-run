/**
 * The flight itself: owns the canvas, the clock, the controls and the end of a
 * run. The world lives in src/sky/; this file introduces it to the menus, the
 * saves and the player.
 */
import { GameAudio } from './audio.js'
import { Haptic } from './haptics.js'
import { track } from './analytics.js'
import { dailyKey, dailySeed, hashString, mulberry32 } from './rng.js'
import { todaysTwist } from './twists.js'
import { foldById, thisWeeksFold, weeklyKey, weeklySeed } from './game/weekly-fold.js'
import { decodeChallenge, describeChallenge, encodeChallenge } from './game/challenge-share.js'
import { SKINS, addLifetimeStars, getEquippedSkinId, getSkin, refreshUnlocks } from './skins.js'
import { claimWeeklyStreakBonus, getPlayStreak, updateMissionsFromRun, updatePlayStreak } from './missions.js'
import { createGhostRecorder, ghostDistanceAtTime, ghostPoseAt, ghostTimeAt, loadGhost, saveGhostIfBest, saveRaceGhost } from './ghost.js'
import { addWallet, getUpgradeEffects, getWallet, listUpgrades } from './upgrades.js'
import { canPublishOnlineScore, startRemoteRun, submitLocalScore, submitRemoteScore } from './leaderboard.js'
import { normalizeLeaderboardName } from './game/leaderboard-contract.js'
import { getLayoutFinishDistance, parseCompact } from './editor.js'
import { applyDocumentA11y, loadSettings, saveSettings } from './settings.js'
import { seasonInfo } from './seasonal.js'
import { addLifetimeDistance, addLifetimeFever, addLifetimeGauntlets, addLifetimePopped, incrementRunCount } from './achievements.js'
import { pictureBlob, pictureUrl } from './game/picture.js'
import { createPace, heatCeiling } from './game/pace.js'
import { copyNative, isNativeShell, setScreenAwake, sharePhotoNative, shareNative } from './native-shell.js'
import { shareBaseUrl } from './share-url.js'
import { createNotificationQueue } from './game/notification-queue.js'
import { safeGetItem, safeSetItem, safeStorage } from './game/safe-storage.js'
import { SWEET, createSlingshot, isSweet } from './game/slingshot.js'
import { pollFirstActiveGamepad } from './game/gamepad.js'
import { isGameShortcut, isUiKeyboardTarget, rollDirection } from './game/input-boundary.js'
import { buildRunSummary } from './game/run-summary.js'
import { buildFlightDebrief, isCleanFlightEnd } from './game/flight-debrief.js'
import { renderFlightDebrief } from './ui/flight-debrief.js'
import { buildRunConfiguration, resolveJourneyFlight } from './journey.js'
import { applyJourneyRewardOnce, loadJourney, saveJourney } from './journey-storage.js'
import { savePostcardOnce } from './journey-postcards.js'
import { cosmeticLabel, renderJourneyResultProgress } from './journey-ui.js'
import { advanceRivalRace, createRivalState, getRivalCallout, getRivalRaceResult, sampleRivalPosition } from './journey-rival.js'
import { resolveJourneyObjective } from './journey-encounters.js'
import { getPilotMasteryView, resolveMasteryOutcome } from './journey-mastery.js'
import { loadMastery, saveMastery } from './journey-mastery-storage.js'
import { TUTORIAL_LENGTH, TUTORIAL_LESSONS, nextReadableTutorialLessonIndex, tutorialLessonText } from './game/tutorial-lessons.js'
import { selectLayoutForStart, synchronizeRuntimeSettings } from './engine-runtime.js'
import { applyPlaneTraits, PLANE_TRAITS } from './plane-models.js'
import { PLACE_NAMES, PLACE_ORDER, ROUTE_VERSION, clearAt } from './sky/course.js'
import { loadAtlas, markGiant, markLetter, markPlace, markRace } from './sky/atlas.js'
import { COURSES, MISS, clockText, medalFor, nextMedal } from './sky/medals.js'
import { RACE_LENGTH, RINGS, raceSeed } from './sky/race.js'
import { CHASE } from './sky/chase.js'
import { skyWords } from './sky/weather.js'
import { createRun, LAYOUT_SCALE } from './sky/run.js'
import { feverAt, trimSpeed } from './sky/flight.js'
import { createStage } from './sky/stage.js'
import { createShow } from './sky/show.js'
import { pulledTo } from './sky/launchpad.js'
import { createHud } from './sky/hud.js'
import { createPlanePreview } from './sky/preview.js'

export const MODES = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy', blurb: 'Slower air · four folds · gentle traffic' }),
  normal: Object.freeze({ id: 'normal', label: 'Normal', blurb: 'Balanced flight · three folds' }),
  hard: Object.freeze({ id: 'hard', label: 'Hard', blurb: 'Fast air · two folds · busy skies' }),
})
const DIFF_KEY = 'paper-plane-run-diff', BEST = 'paper-plane-run-best-', ONBOARD = 'paper-plane-run-hangar-onboard', TAUGHT = 'paper-plane-run-tutorial'
const ROUTE = { normal: 720, finale: 960 }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const $ = (id) => document.getElementById(id)

let instance = null
let failure = null

export function bootFlightEngine() {
  if (instance) return instance
  if (failure) throw failure
  try { return (instance = boot()) } catch (error) { failure = error; throw error }
}

function boot() {
  const root = $('game-root'), canvas = $('c'), hudRoot = $('hud')
  let settings = loadSettings()
  let audio = new GameAudio()
  let shell = null
  const season = () => seasonInfo(settings.forceSeason)
  let touchFirst = matchMedia?.('(pointer: coarse)').matches ?? false

  const apple = isNativeShell || /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const quality = settings.lowPower ? 'low' : apple ? 'phone' : (navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 3 ? 'mid' : 'high'
  const stage = createStage({ canvas, quality })
  const show = createShow(stage)
  const hud = createHud(hudRoot)
  const veil = $('cloud-veil')
  const toast = $('challenge-toast')
  const notes = createNotificationQueue({ show: (m) => { if (toast) { toast.textContent = m; toast.classList.remove('hidden') } }, hide: () => toast?.classList.add('hidden') })

  let state = 'menu' // menu, ready, flying, falling, arriving, over
  let run = null, kind = 'classic', diff = MODES[safeGetItem(DIFF_KEY, 'normal')] ?? MODES.normal
  let paused = false, hidden = document.hidden, clock = 0, fallT = 0, endReason = ''
  let layout = null, challenge = null, challengeMode = null, seed = 1, period = '', fold = null, twist = null
  let journey = null, route = null, mastery = null, journeyResult = null, rival = null
  let friend = null, passed = false, rolls = 6, skyT = 0, landed = 0
  let ghost = null, recorder = null, remote = null, generation = 0, lastRun = null, photo = null
  let lesson = -1, lessonAt = 0, veilT = 0, bestAtStart = 0, bestCalled = false, place = 'city', sceneSeen = 0

  const readBest = (id) => { if (id === 'normal') { const old = safeGetItem('paper-plane-run-best'); if (old && !safeGetItem(BEST + id)) safeSetItem(BEST + id, old) } const n = Number(safeGetItem(BEST + id)); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0 }
  const setDiff = (id) => { if (!MODES[id]) return; diff = MODES[id]; const b = $('diff-blurb'); if (b) b.textContent = diff.blurb; document.querySelectorAll('.diff-btn[data-diff]').forEach((e) => e.classList.toggle('active', e.dataset.diff === id)) }

  /* ---------------- controls ---------------- */
  const keys = new Set()
  const aim = { x: 0, y: 0, live: false }
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }
  const held = { tuck: false, tuckId: null, mouse: false }
  const taps = { left: 0, right: 0 }
  const pad = { roll: false, pause: false }
  const stickEl = $('stick-zone'), knob = $('stick-knob'), base = $('stick-base')
  const tuckBtn = $('fire-btn'), rollBtn = $('roll-btn')
  const usesStick = () => settings.controlMode === 'joystick' || touchFirst
  const flying = () => state === 'flying' && !paused && !hidden

  const dropStick = () => { stick.id = null; stick.x = stick.y = 0; stickEl?.classList.add('hidden') }
  const letGo = () => { keys.clear(); aim.live = false; taps.left = taps.right = 0; dropStick(); held.tuck = false; held.tuckId = null; held.mouse = false }
  const doRoll = (dir = 0, up = false) => { if (flying()) run.roll(dir, up) }

  // A tablet with a trackpad reports a fine pointer until a finger lands on it.
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !touchFirst) { touchFirst = true; syncChrome() } }, true)
  canvas.addEventListener('pointerdown', (e) => {
    if (state === 'falling' && fallT > 0.45) { finish(); return }
    if (state !== 'flying' || paused) return
    canvas.focus({ preventScroll: true })
    if (e.pointerType === 'mouse' && settings.controlMode !== 'joystick') { if (e.button === 0) held.mouse = true; if (e.button === 2) doRoll(0, aim.y > 0.4); return }
    if (stick.id !== null) return
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0
    if (base) { base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px` }
    if (knob) knob.style.transform = ''
    stickEl?.classList.remove('hidden')
    try { canvas.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!flying()) return
    if (e.pointerId === stick.id) {
      const R = settings.largeStick ? 78 : 58, dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1
      // Feather small thumb corrections while preserving full deflection.
      const response = 0.68 + 0.32 * Math.min(1, l / R)
      stick.x = dx * k * response / R; stick.y = -dy * k * response / R
      if (l > R * 1.25) { stick.ox += dx * (1 - (R * 1.25) / l); stick.oy += dy * (1 - (R * 1.25) / l); if (base) { base.style.left = `${stick.ox}px`; base.style.top = `${stick.oy}px` } }
      if (knob) knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`
      return
    }
    if (e.pointerType === 'mouse' && settings.controlMode !== 'joystick') {
      const r = canvas.getBoundingClientRect(), sens = Number(settings.mouseSensitivity) || 1
      aim.x = clamp((((e.clientX - r.left) / r.width) * 2 - 1) * 1.75 * sens * Math.max(1, r.width / r.height / 1.4), -1, 1)
      aim.y = clamp((1 - ((e.clientY - r.top) / r.height) * 2 + 0.06) * 1.75 * sens, -1, 1)
      aim.live = true
    }
  })
  const up = (e) => { if (e.pointerId === stick.id) dropStick(); if (e.pointerType === 'mouse') held.mouse = false }
  addEventListener('pointerup', up); addEventListener('pointercancel', up)
  canvas.addEventListener('lostpointercapture', (e) => { if (e.pointerId === stick.id) dropStick() })
  canvas.addEventListener('contextmenu', (e) => { if (state === 'flying') e.preventDefault() })

  tuckBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!flying() || held.tuckId !== null) return; held.tuck = true; held.tuckId = e.pointerId; try { tuckBtn.setPointerCapture(e.pointerId) } catch { /* synthetic */ } })
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) tuckBtn?.addEventListener(n, (e) => { if (e.pointerId === held.tuckId) { held.tuck = false; held.tuckId = null } })
  rollBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const { x, y } = readStick(); doRoll(rollDirection(x), y > 0.4) })

  addEventListener('keydown', (e) => {
    if (!isGameShortcut(e)) return
    if (e.code === 'Escape') { if (['ready', 'flying'].includes(state) && !e.repeat) { e.preventDefault(); setPaused(!paused) } return }
    // Fly Again answers the press, not the release, so a held Space runs straight on into the next pull
    if (state === 'over' && e.code === 'Space' && !e.repeat && e.target?.id === 'retry-btn') { e.preventDefault(); retry(); return }
    if (isUiKeyboardTarget(e.target)) return
    if (e.code === 'KeyM' && !e.repeat) { toggleMute(); return }
    if (paused) return
    if (state === 'flying') {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
      if (!e.repeat) {
        const climb = keys.has('ArrowUp') || keys.has('KeyW'), side = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[e.code]
        if (side) { const now = performance.now(); if (taps[side] && now - taps[side] < 240) { doRoll(side === 'left' ? -1 : 1, climb); taps[side] = 0 } else taps[side] = now }
        if (e.code === 'KeyQ') doRoll(-1, climb); if (e.code === 'KeyE') doRoll(1, climb)
      }
      keys.add(e.code)
      return
    }
    if (e.code !== 'Space' || e.repeat) return
    if (state === 'falling' && fallT > 0.45) { e.preventDefault(); finish(); return }
    if (state === 'menu' && !$('menu')?.classList.contains('hidden')) { e.preventDefault(); void startMode('classic') } else if (state === 'over') { e.preventDefault(); retry() }
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('blur', () => { letGo(); if (state === 'flying') setPaused(true) })

  function readStick() {
    let x = 0, y = 0
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0)
    const kx = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), ky = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS')
    if (kx || ky) { x = kx; y = ky; aim.live = false } else if (stick.id !== null) { x = stick.x; y = stick.y } else if (aim.live && !usesStick()) { const c = (v) => (Math.abs(v) < 0.07 ? 0 : v); x = c(aim.x); y = c(aim.y) }
    const g = pollFirstActiveGamepad(navigator.getGamepads?.() ?? [])
    if (g && (Math.abs(g.x) > 0.01 || Math.abs(g.y) > 0.01)) { x = g.x; y = g.y }
    if (settings.invertY) y = -y
    if (settings.invertX) x = -x
    if (settings.autoLevel && (keys.has('ShiftLeft') || keys.has('ShiftRight'))) { x = 0; y = 0 }
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), g }
  }

  /* ---------------- launch ---------------- */
  const launcher = createSlingshot({
    reducedMotion: () => settings.reducedMotion,
    onStretch: (charge, out, good) => { audio.stretch?.(charge, out, good); if (settings.haptics && out) (good ? Haptic.collect : Haptic.tap)() },
    onRelease: ({ power, aim: way, sweet }) => {
      if (state !== 'ready') return
      // from the hand straight into the air: the same frame that lets go is already flying
      state = 'flying'; show.release(power, sweet); run.launch(power, way, sweet); show.pull = show.strain = 0; show.path = null
      audio.snap?.(power, sweet); audio.startFlight?.(); if (settings.haptics) Haptic.power()
      show.burst(run.s.x, run.s.y, run.s.z, 10 + Math.round(power * 16), { vz: -26, speed: 7, gold: sweet })
      syncChrome(); canvas.focus({ preventScroll: true })
      if (sweet) hud.call('Perfect snap!', { rank: 4, tone: 'gold', time: 1.3 })
    },
  })
  /** The plane sits in the band wherever the pull has put it. */
  function hang(dt) {
    launcher.tick(dt)
    const c = launcher.charge, x = launcher.x, s = run.s
    ;[s.x, s.y, s.z] = pulledTo(c, x)
    show.pull = c; show.aim = x; show.strain = launcher.over > 0 || (launcher.pulling && c > SWEET[1]) ? 1 : 0; show.good = launcher.pulling && isSweet(c)
    show.path = launcher.pulling && c > 0.16 ? run.foresee(c, -x, show.good) : null
  }
  const cardLine = () => (kind === 'race' ? `${PLACE_NAMES[place]} · ${friend ? `your best is ${clockText(friend.time)} s` : `gold in ${clockText(COURSES[place].times[0])} s`}` : kind === 'journey' ? route.objective?.label ?? '' : friend?.self ? `Same sky · beat ${friend.distance}m` : friend ? `${friend.name} flew ${friend.distance}m. Your turn!` : twist?.desc || `${skyWords(run.legs[0].sky)} · ${bestAtStart ? `best so far ${bestAtStart}m` : 'fly through the arches for stars'}`)

  function hidePanels() { for (const id of ['race-invite', 'menu', 'courses-panel', 'journey-panel', 'hangar-panel', 'gameover']) $(id)?.classList.add('hidden') }
  function syncChrome() {
    const live = state === 'flying' || state === 'arriving'
    hudRoot.classList.toggle('hidden', !live)
    $('pause-btn')?.classList.toggle('hidden', !['ready', 'flying'].includes(state))
    const buttons = state === 'flying' && usesStick()
    tuckBtn?.classList.toggle('hidden', !buttons); rollBtn?.classList.toggle('hidden', !buttons)
    $('pause-btn')?.setAttribute('aria-pressed', String(paused))
    root.dataset.flight = state
    root.classList.toggle('joystick-mode', usesStick()); root.classList.toggle('mouse-mode', !usesStick())
    if (state !== 'flying') letGo()
  }
  function setPaused(v) {
    if (!['ready', 'flying'].includes(state)) v = false
    paused = v
    setScreenAwake(!v && !hidden && (state === 'ready' || state === 'flying'))
    audio.setPaused?.(v || hidden)
    const box = $('pause-overlay')
    box?.classList.toggle('hidden', !v)
    $('pause-btn')?.setAttribute('aria-pressed', String(v))
    if (!v && state === 'flying') wake = 0.9
    if (v) {
      letGo()
      const s = run.s
      s.queuedRoll = null
      const zone = run.zoneAt(s.z)
      $('pause-context').textContent = [PLACE_NAMES[zone], state === 'ready' ? 'Ready to launch' : `${s.folds} of ${s.maxFolds} ${s.maxFolds === 1 ? 'fold' : 'folds'} left`].join(' · ')
      $('pause-place').dataset.zone = zone
      $('pause-distance').textContent = `${Math.floor(run.shown ?? s.dist)}m`
      $('pause-stars').textContent = `${s.stars}★`
      syncMute()
      $('pause-resume')?.focus()
    } else if (state === 'flying') canvas.focus({ preventScroll: true })
    if (state === 'ready') launcher.setPaused(v)
  }
  const syncMute = () => { const m = audio.muted; const b = $('mute-btn'); if (b) { b.dataset.muted = String(m); b.setAttribute('aria-label', m ? 'Unmute' : 'Mute') } const p = $('pause-mute'); if (p) p.textContent = m ? 'Unmute' : 'Mute' }
  const toggleMute = () => { audio.toggleMute(); syncMute(); dispatchEvent(new CustomEvent('paperplane:mute-changed', { detail: { muted: audio.muted } })) }

  async function startMode(want = 'classic', opts = {}) {
    if (opts.engineAudio) audio = opts.engineAudio
    if (opts.shellBridge) shell = opts.shellBridge
    shell?.settingsApplied?.(await syncSettings(opts.settings || loadSettings()))
    if (state === 'falling') finish()
    setDiff(safeGetItem(DIFF_KEY, 'normal'))
    if (opts.challenge) challenge = opts.challenge
    if (challenge && MODES[challenge.mode]) {
      setDiff(challenge.mode); if (want === 'classic') want = challenge.kind || want
      // A dated route is only today's or this week's while it lasts. After that it is simply a route to race on.
      if ((challenge.kind === 'daily' && challenge.seed !== dailySeed(diff.id)) || (challenge.kind === 'weekly' && challenge.seed !== weeklySeed(diff.id))) { challenge = { ...challenge, kind: 'classic' }; want = 'classic' }
    }
    challengeMode = challenge?.mode ?? null
    void audio.unlock?.()?.catch?.(() => {})
    audio.uiClick?.()
    kind = want; layout = selectLayoutForStart(layout, kind, opts)
    if (kind === 'layout' && !layout) kind = 'classic'
    if (kind === 'journey') {
      journey = loadJourney(safeStorage).journey
      const c = opts.journeyConfig
      route = c?.risk === 'risky' && c.routeId && c.zone && c.pilotId ? c : buildRunConfiguration(journey)
      if (!route) { shell?.openJourney?.(); return }
    } else route = null
    hidePanels(); $('sw-update-banner')?.classList.add('hidden')
    prepare(opts)
    state = 'ready'; paused = false
    setScreenAwake(true)
    $('pause-overlay')?.classList.add('hidden')
    syncChrome(); launcher.prepare({ title: kind === 'race' ? COURSES[place].name : kind === 'journey' ? route.label ?? PLACE_NAMES[place] : PLACE_NAMES[place], text: cardLine(), touch: usesStick() })
    audio.setPaused?.(false)
    if (settings.haptics) Haptic.tap()
    track('game_start', { kind, mode: diff.id, season: season().id, routeId: route?.routeId })
  }

  function prepare(opts) {
    const skin = getSkin(getEquippedSkinId()), fx = applyPlaneTraits(getUpgradeEffects(), skin.silhouette)
    const atlas = loadAtlas()
    fold = null; twist = null; period = ''; let bias = {}
    let zone = 'city', length = 0
    if (kind === 'daily') { seed = dailySeed(diff.id); period = dailyKey(); twist = { ...todaysTwist() }; zone = PLACE_ORDER[Math.floor(mulberry32(dailySeed('place'))() * PLACE_ORDER.length)] } else if (kind === 'weekly') { fold = (challenge && foldById(challenge.foldId)) || thisWeeksFold(); seed = weeklySeed(diff.id); period = weeklyKey(); twist = { ...fold }; bias = fold.hazardBias ?? {}; zone = fold.zone ?? 'city' } else if (kind === 'journey') {
      seed = route.seed; zone = route.zone; length = route.finale ? ROUTE.finale : ROUTE.normal
      twist = { windMul: route.modifier === 'crosswind' ? 0.4 : 1, fogMul: route.modifier === 'low-visibility' ? 0.55 : 1, starMul: route.modifier === 'star-trail' ? 1.6 : route.modifier === 'shortcut-gates' ? 1.35 : 1 }
      if (route.modifier === 'moving-formation' || route.modifier === 'shortcut-gates') bias = { bird: 1.6 }
    } else if (kind === 'race') { zone = COURSES[opts.zone] ? opts.zone : atlas.last; seed = raceSeed(zone); length = RACE_LENGTH } else if (kind === 'tutorial') { seed = 7; length = TUTORIAL_LENGTH } else if (kind === 'layout') { seed = hashString(JSON.stringify(layout)); length = getLayoutFinishDistance(layout) * LAYOUT_SCALE } else {
      seed = (Math.random() * 0xffffffff) >>> 0 || 1
      if (atlas.places.includes(opts.zone)) zone = opts.zone
    }
    const rematch = kind === 'classic' && !challenge ? opts.rematch : null
    if (rematch) {
      seed = rematch.seed
      zone = rematch.legs[0]
    }
    if (challenge && challenge.kind === kind) {
      seed = challenge.seed || seed
      if (challenge.legs[0]) zone = challenge.legs[0]
    }
    place = zone
    const letters = ['classic', 'daily', 'weekly'].includes(kind) ? { ...atlas.letters } : null
    // everyone flies a course in the same plain plane, so a time means the same for everybody
    const plain = kind === 'race'
    run = createRun({ view: true, kind, seed, diff: plain ? 'normal' : diff.id, zone, length, fx: plain ? {} : fx, flare: plain ? 1 : PLANE_TRAITS[skin.silhouette]?.flareMul ?? 1, twist: twist ?? {}, bias, layout, letters, ahead: stage.Q.ahead, initialChunks: 3, pilot: route?.pilotId, danger: route?.risk === 'risky' ? 1.3 : kind === 'journey' ? 0.85 : 1 })
    stage.clearChunks(); stage.setSkin(skin); show.skin = skin
    show.setTrail(fx.trailLevel ?? 0, fx.synergyGold, skin.accent)
    stage.fogMul = 1 / Math.max(0.45, (twist?.fogMul ?? 1) * (run.s.fx.fogDistanceMul ?? 1))
    if (run.legs[0].sky.weather === 'mist') stage.fogMul = Math.min(1.15, stage.fogMul)
    paintSky(); feedStage(); stage.sling.build(zone, run.world.ground(0, 0)); show.reset(run.s); show.floor = run.world.ground; show.solid = (x, y, z) => !clearAt(run.hits, x, y, z, 1.6)
    audio.setMusicZone?.(zone); audio.setIntensity?.(0)
    bestAtStart = readBest(diff.id); bestCalled = false; lesson = -1; lessonAt = 0; veilT = 0; fallT = 0; endReason = ''; sceneSeen = 0; journeyResult = null
    hud.reset({ best: ['classic', 'daily', 'weekly'].includes(kind) ? bestAtStart : 0 })
    recorder = createGhostRecorder()
    friend = challenge && challenge.kind === kind && challenge.route === ROUTE_VERSION && challenge.path.length > 1 ? challenge : null
    if (rematch) friend = rematch
    if (kind === 'race') { const mine = loadGhost(ghostKey()); if (mine?.time) friend = { name: 'Your best', path: mine.path, time: mine.time, distance: RACE_LENGTH, legs: [zone], skin: SKINS.indexOf(skin) } }
    passed = false; landed = 0; rolls = 6
    if (friend) stage.setFriend(SKINS[friend.skin] ?? SKINS[0])
    show.nameTag(friend ? friend.name : '')
    // where the last good flight came down, hung across the valley for the next one to pass
    if (friend && kind !== 'race') show.finishLine(`${friend.name} · ${friend.distance}m`, friend.distance, '#4e8f9c'); else if (['classic', 'daily', 'weekly'].includes(kind) && bestAtStart > 120) show.finishLine(`Your best · ${bestAtStart}m`, bestAtStart); else show.finishLine('')
    ghost = friend ? null : ['classic', 'layout', 'tutorial', 'journey', 'race'].includes(kind) ? null : loadGhost(ghostKey())
    rival = kind === 'journey' && route.rival ? createRivalState({ seed: route.seed, targetDistance: length, chase: true, speed: { easy: 21, normal: 26, hard: 32 }[diff.id] }) : null
    remote = ['classic', 'daily', 'weekly'].includes(kind) && canPublishOnlineScore() ? startRemoteRun({ mode: diff.id, kind, seed }) : null
    generation++
    mastery = loadMastery(safeStorage).mastery
    veil.style.opacity = 0; pendingPlace = null; pace.fresh(); wake = 0
    firstFlight = kind === 'classic' && bestAtStart === 0 && safeGetItem(TAUGHT) !== '1'
  }
  const ghostKey = () => kind === 'race' ? `race-r${seed}-${place}` : `sky-r${ROUTE_VERSION}-${kind === 'daily' ? `daily-${period}-` : kind === 'weekly' ? `weekly-${period}-` : ''}${diff.id}`

  function feedStage() {
    for (const c of run.added.splice(0)) c.view = stage.addChunk(c)
    for (const c of run.dropped.splice(0)) if (c.view) stage.dropChunk(c.view)
  }

  /** Light and weather for where the plane is now. */
  function paintSky() {
    const leg = run.legs.length - 1, over = pendingPlace && !pendingPlace.turned ? leg - 1 : leg
    const q = run.legs[Math.max(0, over)], now = run.sky(), turn = q.zone === run.zoneAt(run.s.z) && now.from === q.sky.from ? now.turn : 0
    stage.setPlace(place = q.zone, q.sky, turn)
    if (audio.weather !== q.sky.weather) audio.setWeather?.(q.sky.weather)
  }

  /* ---------------- what happened ---------------- */
  const CALLS = ['Close one', 'Slick', 'Razor thin', 'Threading it', 'Unreal']
  function tell(e) {
    const s = run.s
    switch (e.t) {
      case 'star': {
        const gold = e.at.gold
        if (e.bonus) {
          audio.starStreak?.(Math.min(4, e.streak / 10))
          hud.call(`${e.streak} in a row  +${e.pay}★`, { rank: 3, tone: 'gold' })
          show.punch(0.35)
        } else if (gold) {
          audio.goldenStar?.()
          hud.call(`Gold star  +${e.pay}★`, { rank: 2, tone: 'gold' })
        } else audio.collectStar?.(e.streak)
        hud.starPop()
        if (gold || e.bonus) {
          show.burst(e.at.x, e.at.y, e.at.z, 16, { gold: true, vz: -s.v * 0.7 })
          if (settings.haptics) Haptic.collect()
        } else {
          show.burst(e.at.x, e.at.y, e.at.z, 5, { gold: true, speed: 6, vz: -s.v * 0.5, life: 0.6, size: 0.8 })
          if (settings.haptics && e.streak % 3 === 0) Haptic.tap()
        }
        break
      }
      case 'near': audio.nearMiss?.(e.combo); hud.call(e.combo > 1 ? `${CALLS[Math.min(4, e.combo >> 1)]}  ×${e.combo}` : 'Close one', { rank: 1 }); if (settings.haptics) Haptic.nearMiss(); break
      case 'fever': audio.fever?.(); addLifetimeFever(1); if (!e.quiet) hud.call('Star rush! Stars count double', { rank: 5, tone: 'gold', time: 1.8 }); show.burst(s.x, s.y, s.z, 30, { gold: true, speed: 14, vz: -s.v }); if (settings.haptics) Haptic.power(); break
      case 'gate':
        if (!e.ok) break
        if (e.sign) {
          audio.hoopWhoosh?.()
          hud.call(`${PLACE_NAMES[e.g.name.slice(3)]}  +${e.pay}★`, { rank: 4, tone: 'gold' })
          show.burst(s.x, s.y, s.z - 2, 15, { gold: true, vz: -s.v * 0.7 })
          break
        }
        audio.threadGap?.()
        if (e.perfect) { hud.starPop(); show.punch(0.45) }
        hud.call(e.perfect ? `Perfect arch${e.chain > 1 ? ` ×${e.chain}` : ''}  +${e.pay}★` : `Through the ${e.g.name}  +${e.pay ?? e.g.pay}★`, { rank: 3, tone: 'gold', time: 1.4 })
        show.burst(s.x, s.y, s.z - 4, 20, { gold: e.perfect, speed: 12, vz: -s.v * 0.8 })
        if (settings.haptics) Haptic.collect()
        break
      case 'ring': if (kind === 'race') {
        if (e.ok) { const row = run.ringsInRow = (run.ringsInRow ?? 0) + 1; audio.hoopWhoosh?.(); if (row % 5 === 0) audio.starStreak?.(Math.min(4, row / 5)); show.punch(0.55); show.burst(s.x, s.y, s.z - 2, 12, { gold: true, vz: -s.v * 0.7 }); if (row % 5 === 0) hud.call(`${row} rings in a row`, { rank: 2, tone: 'gold' }); if (settings.haptics) Haptic.collect() } else { run.ringsInRow = 0; audio.windGust?.(); hud.call(`Missed a ring  +${MISS} s`, { rank: 5, tone: 'bad', time: 1.3 }); if (settings.haptics) Haptic.nearMiss() }
      } else if (e.ok) { audio.hoopWhoosh?.(); show.burst(s.x, s.y, s.z, 12, { vz: -s.v * 0.7 }); hud.call('Through the ring  +1★', { rank: 2 }) } break
      case 'core':
        audio.hoopWhoosh?.()
        hud.starPop()
        hud.call(`Perfect lift  +${e.pay}★`, { rank: 3, tone: 'gold' })
        show.punch(0.55)
        show.burst(s.x, s.y - 1, s.z, 16, { gold: true, speed: 6, up: 9, vz: -s.v * 0.7 })
        if (settings.haptics) Haptic.collect()
        break
      case 'draft': audio.windGust?.(); hud.call('Rising air', { rank: 1, tone: 'sky' }); break
      case 'flare': audio.flare?.(e.charge); show.punch(0.5 + e.charge * 0.6); show.burst(s.x, s.y - 0.5, s.z, 12, { speed: 8, vz: -s.v * 0.6 }); hud.call(e.glide ? `Glide  +${e.pay}★` : e.low ? `Daring flare  +${e.pay}★` : `Flare  +${e.pay}★`, { rank: 2 }); break
      case 'skim': audio.gateClear?.(); hud.call(`Skim ${e.tier}  +${e.pay}★`, { rank: 1, tone: 'sky' }); break
      case 'skimExit':
        audio.starStreak?.(Math.min(4, e.pay))
        hud.starPop()
        hud.call(`Clean climb  +${e.pay}★`, { rank: 3, tone: 'gold' })
        show.burst(s.x, s.y - 0.6, s.z, 14, { gold: true, vz: -s.v * 0.7 })
        if (settings.haptics) Haptic.nearMiss()
        break
      case 'perfectRoll':
        audio.nearMiss?.(s.combo)
        hud.starPop()
        hud.call(`Perfect roll  +${e.pay}★`, { rank: 4, tone: 'gold', time: 1.35 })
        show.burst(s.x, s.y, s.z - 2, 14, { gold: true, vz: -s.v * 0.8 })
        if (settings.haptics) Haptic.nearMiss()
        break
      case 'roll': audio.whoosh?.(); break
      case 'loop': audio.whoosh?.(1.4); hud.call(`Loop the loop  +${e.pay ?? 4}★`, { rank: 3, tone: 'gold' }); break
      case 'gift': audio.powerUp?.(e.kind); hud.call(e.extended ? 'Power extended!' : { shield: 'Shield up', boost: 'Tailwind!', magnet: 'Star magnet', tape: e.mended ? 'Taped up, one fold back' : 'Spare tape  +5★' }[e.kind], { rank: 3 }); if (e.kind === 'boost') audio.boostRoar?.(); if (e.kind === 'tape') hud.foldPop(); show.burst(s.x, s.y, s.z, 14, { vz: -s.v * 0.7 }); if (settings.haptics) Haptic.power(); break
      case 'letter': { const n = markLetter(e.zone); audio.missionComplete?.(); hud.call(n >= 3 ? `All three ${PLACE_NAMES[e.zone]} letters found!  +${e.pay}★` : `Lost letter ${n} of 3  +${e.pay}★`, { rank: 6, tone: 'gold', time: 2.4 }); show.burst(s.x, s.y, s.z, 26, { gold: true, vz: -s.v * 0.7 }); break }
      case 'warn': audio.incoming?.(); hud.warn(e.kind === 'bolt' ? 'Lightning ahead, steer clear' : e.kind === 'hawk' ? 'Hawk above! Swerve when it dives' : 'Biplane ahead', 0); break
      case 'bolt': { const far = Math.min(1, Math.abs(e.f.x - s.x) / 26); stage.flash = 1; audio.thunder?.(1 - far * 0.35); show.cam.shake = Math.max(show.cam.shake, 0.9 - far * 0.5); if (settings.haptics && far < 0.5) Haptic.wind(); break }
      case 'chaseIn': audio.gong?.(); audio.setChase?.(true); show.punch(1.2); show.cam.shake = Math.max(show.cam.shake, 0.6); hud.card('', CHASE[e.kind].name, CHASE[e.kind].line, 1.9); if (settings.haptics) Haptic.power(); break
      case 'wake': audio.whoosh?.(1.2); hud.call(e.c.kind === 'dragon' ? 'In its tail wind' : 'In the flock', { rank: 2, tone: 'sky' }); break
      case 'breach': audio.splash?.(1.5); show.splash(e.p.x, run.world.ground(e.p.x, e.p.z), e.p.z, 1.9); show.cam.shake = Math.max(show.cam.shake, 0.45); break
      case 'spray': if (e.ok) { audio.hoopWhoosh?.(); audio.splash?.(0.8); show.punch(0.9); show.burst(s.x, s.y, s.z - 3, 22, { speed: 11, vz: -s.v * 0.7, colors: [[1, 1, 1], [0.55, 0.85, 0.95]] }); hud.call(`Through the spray  +3★`, { rank: 3, tone: 'sky' }) } break
      case 'toss': audio.whoosh?.(1.5); break
      case 'catch': if (e.ok) { audio.threadGap?.(); show.burst(s.x, s.y, s.z - 2, 16, { gold: true, speed: 9, vz: -s.v * 0.7 }); hud.call('Caught it  +2★', { rank: 3, tone: 'gold' }); if (settings.haptics) Haptic.star?.() } break
      case 'paw': hud.warn(`Paw from the ${e.side < 0 ? 'left' : 'right'}!`, e.side, 1); audio.incoming?.(); break
      case 'swat': audio.whoosh?.(0.6); show.cam.shake = Math.max(show.cam.shake, 0.35); break
      case 'dodge': if (e.ok) { audio.nearMiss?.(); hud.call('Missed!  +2★', { rank: 3, tone: 'sky' }) } else { audio.boing?.(); show.cam.shake = 0.8; hud.call('Batted!', { rank: 3 }); show.burst(s.x, s.y, s.z, 14, { speed: 9, vz: -s.v * 0.4 }); if (settings.haptics) Haptic.wind() } break
      case 'chaseOut': audio.setChase?.(false)
        if (e.ok) {
          markGiant(e.kind)
          const extra = { dragon: 'star rush!', whale: 'and a shield', cranes: e.c.mended ? 'and one fold mended' : '', octopus: 'and a star magnet', cat: 'full speed!' }[e.kind]
          audio.newRecord?.(); show.punch(1.4); show.burst(s.x, s.y + 2, s.z - 10, 60, { gold: true, speed: 17, up: 6, vz: -s.v * 0.8, life: 1.8 }); if (settings.haptics) Haptic.power()
          hud.call(`${CHASE[e.kind].won}  +${CHASE[e.kind].stars}★${extra ? ` ${extra}` : ''}`, { rank: 9, tone: 'gold', time: 2.6 })
        } else hud.call(CHASE[e.kind].lost, { rank: 3, time: 1.6 })
        break
      case 'gust': audio.windGust?.(); hud.warn(`Wind from the ${e.w.dir > 0 ? 'left' : 'right'}`, -e.w.dir, 6, e.w); if (settings.haptics) Haptic.wind(); break
      case 'gustEnd':
        if (e.pay) {
          audio.gateClear?.()
          hud.starPop()
          hud.call(`Held the line  +${e.pay}★`, { rank: 3, tone: 'gold' })
          show.burst(s.x, s.y, s.z, 12, { gold: true, vz: -s.v * 0.65 })
          if (settings.haptics) Haptic.collect()
        }
        break
      case 'boing': audio.boing?.(); hud.call('Boing!', { rank: 2 }); break
      case 'spring': audio.boing?.(); hud.call('Spring fold!', { rank: 3 }); show.burst(s.x, s.y, s.z, 14, { up: 8 }); break
      case 'secondWind': audio.boostRoar?.(); hud.call('Second wind!', { rank: 4 }); show.burst(s.x, s.y, s.z, 18, { up: 6 }); break
      case 'shoot': audio.shoot?.(); break
      case 'pop': audio.popTarget?.(); show.burst(e.p.x, e.p.y, e.p.z, 16, { speed: 10, vz: -s.v * 0.4 }); break
      case 'shieldHit': audio.shieldHit?.(); show.cam.shake = 0.7; hud.call('Shield took it', { rank: 3 }); break
      case 'glance': show.cam.shake = 0.4; break
      case 'hurt': audio.crumple?.(); show.cam.shake = 1; hud.foldPop(); hud.call(`${e.reason}. ${e.left === 1 ? 'Last fold!' : `${e.left} folds left`}`, { rank: 7, tone: 'bad', time: 1.7 }); show.burst(s.x, s.y, s.z, 18, { up: e.kind === 'splash' ? 10 : 4, colors: e.kind === 'splash' ? [[0.8, 0.95, 1], [0.5, 0.8, 0.9]] : undefined }); if (e.kind === 'splash') { audio.splash?.(1); show.splash(s.x, run.world.ground(s.x, s.z), s.z, 1) } flash('bad'); if (settings.haptics) Haptic.crash(); break
      case 'crash': audio.crash?.(); show.cam.shake = 1.3; flash('bad'); show.burst(s.x, s.y, s.z, 40, { speed: 13 }); if (settings.haptics) Haptic.crash(); endReason = e.reason; state = 'falling'; fallT = 0; landed = 0; show.spin = [0, 0]; s.vy = 7; s.v *= 0.42; audio.crumple?.(); if (e.kind === 'splash') { audio.splash?.(1.4); show.splash(s.x, run.world.ground(s.x, s.z), s.z, 1.4) } hud.hush(); hud.update(run, 0); hud.call(e.reason, { rank: 9, tone: 'bad', time: 9 }); syncChrome(); hudRoot.classList.remove('hidden'); break
      case 'arrive': endReason = e.reason; state = 'arriving'; fallT = 0; show.home = 0; syncChrome(); hudRoot.classList.add('hidden'); audio.missionComplete?.(); show.burst(s.x, s.y, s.z - 8, 50, { speed: 15, up: 7, life: 2 }); break
      case 'place': enterPlace(e); break
      default:
    }
  }
  function flash(cls) { const f = $('warn-flash'); if (!f || settings.reducedMotion) return; f.className = ''; void f.offsetWidth; f.className = cls }
  function enterPlace(e) {
    veilT = 1
    const fresh = markPlace(e.zone)
    pendingPlace = { zone: e.zone, from: e.from, fresh }
  }
  let pendingPlace = null, firstFlight = false

  /* ---------------- the clock ---------------- */
  const pace = createPace()
  let last = 0, ceiling = 1, raf = 0, wake = 0
  function frame(now) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); const raw = now - last; last = now
    if (!run || state === 'menu' || state === 'over' || hidden || paused) return
    // Trim the picture before the flight ever stutters.
    if (pace.frame(raw)) resize()
    tick(dt)
  }
  let resizeW = 0, resizeH = 0
  function resize() { const w = root.clientWidth || innerWidth, hh = root.clientHeight || innerHeight; resizeW = w; resizeH = hh; stage.scale = Math.min(pace.scale, ceiling, settings.lowPower ? 0.8 : 1); stage.resize(w, hh, devicePixelRatio || 1) }
  // Resizing wipes the canvas, so whatever is standing still has to be drawn again.
  const refit = () => { resize(); if (run && state !== 'menu' && (paused || state === 'over')) draw(0) }
  addEventListener('resize', refit); addEventListener('orientationchange', () => setTimeout(refit, 120))

  function tick(dt) {
    clock += dt
    const s = run.s
    if (state === 'flying') {
      const c = readStick(), b = c.g
      if (b) { if (b.roll) { if (!pad.roll) doRoll(rollDirection(c.x), c.y > 0.4); pad.roll = true } else pad.roll = false; if (b.pause) { if (!pad.pause) { pad.pause = true; setPaused(true); return } } else pad.pause = false }
      const input = { x: c.x, y: c.y, tuck: held.tuck || held.mouse || keys.has('Space') || !!b?.tuck }
      // after a pause the flight picks up speed again, so there is time to find the stick
      let slowMo = wake > 0 ? 1 - 0.8 * (wake / 0.9) : 1; wake = Math.max(0, wake - dt)
      if (s.safe > 1.45 && s.stats.hits) slowMo = Math.min(slowMo, 0.45) // a beat to read a hit
      const n = Math.max(1, Math.ceil((dt * slowMo) / (1 / 100)))
      for (let i = 0; i < n && state === 'flying'; i++) { run.step(input, (dt * slowMo) / n); while (run.events.length) { const list = run.events.splice(0); for (const e of list) tell(e) } }
      if (state === 'flying' || state === 'arriving') after(dt)
    } else if (state === 'falling') {
      // a ball of paper now: up, over, and a couple of bounces before it settles
      const slowMo = fallT < 0.25 ? 0.4 : 1, q = dt * slowMo, wet = run.world.water(s.x, s.z), low = run.world.ground(s.x, s.z) + (wet ? 0.25 : 0.65)
      fallT += dt; show.crash = Math.min(1.4, fallT); s.vy -= 26 * q
      if (!clearAt(run.hits, s.x, s.y + s.vy * q, s.z - s.v * q, 0.7)) { if (s.vy < -2 && clearAt(run.hits, s.x, s.y + 0.2, s.z, 0.6)) { s.vy *= -0.35; s.v *= 0.7 } else if (Math.abs(s.v) > 0.4) { s.v *= -0.4; s.vx *= 0.4 } }
      s.z -= s.v * q; s.x += s.vx * 0.4 * q; s.y += s.vy * q
      show.spin[0] -= s.v * 0.45 * q; show.spin[1] += s.vx * 0.12 * q
      if (s.y < low) {
        const hit = -s.vy; s.y = low
        if (wet) { if (!landed) { audio.splash?.(0.9); show.splash(s.x, low - 0.25, s.z, 0.9) } s.vy = 0; s.v *= 1 - Math.min(1, 5 * dt); s.y = low + Math.sin(fallT * 5) * 0.12; landed ||= fallT } else if (hit > 3) { audio.thump?.(Math.min(1, hit / 16)); show.burst(s.x, s.y, s.z, 9, { up: 3, speed: 5, life: 0.8 }); s.vy = hit * 0.42; s.v *= 0.62; landed ||= fallT } else { s.vy = 0; s.v *= 1 - Math.min(1, 6 * dt) }
      }
      hud.update(run, dt)
      if (fallT > 2.6 || (landed && fallT > landed + 1)) { finish(); return }
    } else if (state === 'arriving') {
      fallT += dt; show.home = fallT; s.pitch = 0.16; { const k = Math.exp(-2.45 * dt); s.bank *= k; s.vx *= k } s.z -= s.v * dt; s.x += s.vx * dt; s.y += (fallT < 0.6 ? 1 : 7) * dt; s.y = Math.max(s.y, run.world.ground(s.x, s.z) + 5)
      if (fallT > 2.1) { finish(); return }
    } else if (state === 'ready') {
      const g = navigator.getGamepads ? pollFirstActiveGamepad(navigator.getGamepads()) : null
      launcher.gamepad(g ? !!g.tuck : null, g?.x ?? 0)
      if (state === 'ready') {
        hang(dt)
        run.tend(1)
        if (run.added.length) feedStage()
      }
    }
    draw(dt)
  }

  function after(dt) {
    const s = run.s
    run.tend(1); feedStage()
    // into the cloud and out the other side
    if (pendingPlace) {
      const past = -s.z - pendingPlace.from
      if (past >= -2 && !pendingPlace.turned) { pendingPlace.turned = true; paintSky(); audio.setMusicZone?.(pendingPlace.zone); audio.zoneTransition?.() }
      const o = past < 0 ? clamp((past + 26) / 24, 0, 1) : clamp(1 - (past - 10) / 34, 0, 1)
      veil.style.opacity = o.toFixed(3)
      if (past > 22 && !pendingPlace.shown) { pendingPlace.shown = true; hud.card(pendingPlace.fresh ? 'New place found' : `Leg ${run.legs.length}`, PLACE_NAMES[pendingPlace.zone], pendingPlace.fresh ? 'You can take off from here now' : skyWords(run.legs.at(-1).sky, pendingPlace.zone)); track('zone_entered', { zone: pendingPlace.zone }) }
      if (past > 46) { veil.style.opacity = 0; pendingPlace = null }
    }
    if ((skyT -= dt) <= 0 && !pendingPlace) { skyT = 0.12; if (Math.abs(run.sky().turn - stage.turn) > 0.003) paintSky() }
    if (stage.sky.weather === 'thunder' && (rolls -= dt) <= 0) { rolls = 4 + Math.random() * 7; stage.flash = Math.max(stage.flash, 0.55); audio.thunder?.(0.15 + Math.random() * 0.3) }
    { const low = s.y - run.world.ground(s.x, s.z); audio.setSkim?.(low < 4 && s.v > 16 ? 1 - low / 4.4 : 0) }
    if (kind === 'race') course(); else if (friend) race()
    if (hud.best && !bestCalled && Math.floor(s.dist) > hud.best && hud.best > 60) { bestCalled = true; audio.newRecord?.(); hud.call('New best!', { rank: 6, tone: 'gold', time: 2 }); show.burst(s.x, s.y, s.z, 34, { gold: true, speed: 14, vz: -s.v }) }
    recorder.push(s.dist, s.x, s.y, s.time)
    const sp = clamp((s.v - 20) / 40, 0, 1)
    audio.setFlightWind?.(0.2 + sp * 0.8); audio.setIntensity?.(clamp(s.combo / feverAt(s) + (s.fever > 0 ? 0.6 : 0) + sp * 0.3, 0, 1)); audio.setAltitudeTier?.(s.y > 30 ? 2 : s.y > 14 ? 1 : 0)
    if (kind === 'layout') run.shown = Math.min(s.dist, run.length) / LAYOUT_SCALE
    if (kind === 'tutorial') teach()
    if (firstFlight) hintFirst()
    if (kind === 'journey') {
      if (rival) { advanceRivalRace(rival, s.dist, dt); run.rivalAt = getRivalRaceResult(rival).rivalDistance; const f = s.dist / run.length; const line = f < 0.05 ? getRivalCallout(rival, 'start') : f > 0.45 && f < 0.55 ? getRivalCallout(rival, 'halfway') : f > 0.8 ? getRivalCallout(rival, 'final') : null; if (line) notes.show(line, { duration: 2600 }) }
      const r = resolveJourneyObjective(route.objective, telemetry(false)), left = Math.max(0, Math.ceil((run.length - s.dist) / 10) * 10)
      run.goalText = `${left}m to land · ${route.objective.kind === 'shieldless' ? (s.usedShield ? 'Shield used' : 'No shield so far') : route.objective.kind === 'rival' ? (rival && run.rivalAt > s.dist ? `Red Dart +${Math.round(run.rivalAt - s.dist)}m` : 'Ahead of Red Dart') : route.objective.kind === 'completion' ? 'Reach the ribbon' : `${goalWord(route.objective.kind)} ${Math.min(r.value, r.target)}/${r.target}`}`
    }
    hud.update(run, dt)
  }
  /** A medal course: the clock, the rings, and what the time is worth so far. */
  function course() {
    const now = run.clock(), done = run.ringsHit + run.ringsMissed, metal = medalFor(place, now), s = run.s
    run.timeText = clockText(now)
    run.goalText = `Ring ${Math.min(RINGS, done + 1)} of ${RINGS}${run.ringsMissed ? ` · ${run.ringsMissed} missed` : ''}`
    const aim = metal ? `${metal[0].toUpperCase()}${metal.slice(1)} ${clockText(COURSES[place].times[['gold', 'silver', 'bronze'].indexOf(metal)])}` : 'Reach the ribbon'
    if (!friend) { run.raceText = aim; return }
    const gap = now - (ghostTimeAt(friend.path, s.dist) ?? now)
    run.raceText = `${aim} · ${Math.abs(gap) < 0.05 ? 'level with' : `${Math.abs(gap).toFixed(1)} s ${gap < 0 ? 'ahead of' : 'behind'}`} your best`
  }
  /** A friend's flight, replayed against the same clock. */
  function race() {
    const s = run.s, at = ghostDistanceAtTime(friend.path, s.time) ?? 0, end = friend.distance
    const down = at >= friend.path.at(-1)[0] - 1
    run.friendAt = down ? end : at
    run.raceText = passed ? `You passed ${friend.name}` : down ? `${friend.name} landed at ${end}m` : Math.abs(at - s.dist) < 3 ? `Neck and neck with ${friend.name}` : at > s.dist ? `${friend.name} is ${Math.round(at - s.dist)}m ahead` : `${friend.name} is ${Math.round(s.dist - at)}m behind`
    if (!passed && Math.floor(s.dist) > end) {
      passed = true
      if (friend.self && hud.best === end && end > 60) return // The personal-best callout already covers this crossing.
      audio.newRecord?.(); hud.call(`You beat ${friend.name}!`, { rank: 8, tone: 'gold', time: 2.4 }); show.burst(s.x, s.y, s.z, 40, { gold: true, speed: 14, vz: -s.v }) }
  }
  /** Three quiet tips on a pilot's very first flight, then never again. */
  const firstHints = () => [[10, 82, 'Steer', touchFirst ? 'Drag anywhere on the sky.' : 'Move the mouse, or use the arrow keys.'], [98, 172, 'Green streamers lift you', 'Fly through the center to earn 3 stars.'], [186, 246, touchFirst ? 'Hold Tuck, then let go' : 'Hold Space, then let go', 'You dive for speed and swoop back up.']]
  function hintFirst() { const h = firstHints().find(([a, b]) => run.s.dist > a && run.s.dist < b); hud.lesson(h ? h[2] : '', h ? h[3] : ''); if (run.s.dist > 260) firstFlight = false }
  const goalWord = (k) => ({ 'near-miss': 'Close calls', 'star-trail': 'Stars', 'shortcut-gates': 'Arches' })[k] ?? 'Goal'
  const telemetry = (done) => ({ completed: done, nearMisses: run.s.stats.nearMisses, shortcutGatesCleared: run.s.stats.threads, shortcutGatesTotal: 3, formationsCleared: run.s.stats.gauntlets, shieldUsed: !!run.s.usedShield, collectedJourneyStars: run.s.stars, rivalBeaten: done && !!rival && getRivalRaceResult(rival).won })

  function teach() {
    const s = run.s, next = nextReadableTutorialLessonIndex({ distance: s.dist, elapsed: s.time, currentIndex: lesson, shownAt: lessonAt })
    if (next !== lesson) { lesson = next; lessonAt = s.time; const L = TUTORIAL_LESSONS[lesson]; hud.lesson(L.title, tutorialLessonText(L, { touch: touchFirst, joystick: settings.controlMode === 'joystick' })) }
    s.folds = Math.max(s.folds, 3)
  }

  function draw(dt) {
    const s = run.s, mode = state === 'ready' ? 'ready' : state === 'falling' || state === 'over' && !isCleanFlightEnd(endReason) ? 'fall' : state === 'arriving' || state === 'over' ? 'home' : 'fly'
    show.camera(run, dt, mode, resizeW / Math.max(1, resizeH))
    show.world(run, dt, clock); show.plane(s, dt, mode, clock)
    const g = ghost && state === 'flying' ? ghostPoseAt(ghost.path, s.dist + 9) : null
    stage.ghost.visible = !!g && !g.done
    if (stage.ghost.visible) { stage.ghost.position.set(g.x, g.y, s.z - 9); stage.ghost.scale.setScalar(1.1) }
    if (friend && state !== 'over') {
      const at = ghostDistanceAtTime(friend.path, state === 'ready' ? 0 : s.time) ?? 0, p = ghostPoseAt(friend.path, at), same = run.legs.every((q, i) => !friend.legs[i] || friend.legs[i] === q.zone)
      const f = stage.friend; f.visible = !p.done && same && at - s.dist > -3.5 && at - s.dist < 240 && Math.hypot(p.x - s.x, p.y - s.y, at - s.dist) > 2.2
      if (f.visible) { const q = ghostPoseAt(friend.path, at + 6); f.position.set(p.x + (state === 'ready' ? 6.4 : 0), p.y, -at); f.rotation.set(clamp((q.y - p.y) / 6, -0.7, 0.7), clamp((p.x - q.x) / 9, -0.5, 0.5), clamp((p.x - q.x) / 5, -1, 1), 'YXZ'); f.scale.setScalar(1.2 * clamp((at - s.dist + 3.5) / 3, 0.05, 1)) }
      show.tag(f.visible ? f.position : null)
    } else { stage.friend.visible = false; show.tag(null) }
    if (rival && state !== 'ready') { const at = getRivalRaceResult(rival).rivalDistance, p = sampleRivalPosition(rival, at); stage.rival.visible = Math.abs(at - s.dist) < 260; const x = p.x * 2, y = Math.max(run.world.ground(x, -at) + 6, p.y * 1.8 + 3); stage.rival.rotation.set(0, 0, -Math.cos(at * 0.027) * 0.6); stage.rival.position.set(x, y, -at); stage.rival.scale.setScalar(1.5) } else stage.rival.visible = false
    stage.render(dt, s)
  }

  /* ---------------- landing ---------------- */
  function finish() {
    const s = run.s, reason = endReason, won = isCleanFlightEnd(reason), stars = s.stars
    state = 'over'; setScreenAwake(false)
    $('gameover').dataset.medal = ''
    const record = ['classic', 'daily', 'weekly'].includes(kind)
    const d = Math.floor(s.dist), shown = kind === 'layout' ? Math.floor(Math.min(s.dist, run.length) / LAYOUT_SCALE) : d
    const raced = kind === 'race' && won ? markRace(place, run.clock()) : null
    if (raced) saveRaceGhost(ghostKey(), raced.time, s.dist, recorder.toJSON())
    draw(0.016); takePhoto(d, stars, raced ? `${clockText(raced.time)} s` : `${d}m`)
    lastRun = { d, s: stars, m: diff.id, seed, kind, foldId: fold?.id || '', path: recorder.toJSON(), legs: run.legs.map((q) => q.zone), skin: Math.max(0, SKINS.findIndex((q) => q.id === getEquippedSkinId())), route: ROUTE_VERSION }
    const previous = readBest(diff.id), best = record && d > previous && d > 0
    const close = record && !best && previous > 200 && d >= previous * 0.88
    if (best) { safeSetItem(BEST + diff.id, String(d)); if (!bestCalled) audio.newRecord?.() }
    $('new-best-badge')?.classList.toggle('hidden', !best)
    if (record) saveGhostIfBest(ghostKey(), d, recorder.toJSON(), stars)
    if (stars > 0) { addLifetimeStars(stars); addWallet(stars) }
    let bonus = raced?.pay ?? 0
    if (bonus) { addLifetimeStars(bonus); addWallet(bonus) }
    const arrived = kind === 'journey' && won
    if (kind === 'journey') bonus = settleJourney(arrived, d, stars)
    if (kind === 'tutorial' && won) safeSetItem(TAUGHT, '1')
    let weekly = 0
    if (kind !== 'tutorial' && kind !== 'layout') {
      addLifetimeDistance(d); addLifetimePopped(s.stats.popped); if (s.stats.gauntlets) addLifetimeGauntlets(s.stats.gauntlets)
      incrementRunCount(); updatePlayStreak(); weekly = claimWeeklyStreakBonus()
      if (weekly > 0) { addLifetimeStars(weekly); addWallet(weekly) }
    }
    const shop = listUpgrades()
    const summary = buildRunSummary({ stars, journeyBonus: bonus, weeklyBonus: weekly, distance: d, previousBest: previous, maxCombo: s.maxCombo, reason, recordEligible: record, walletAfterRun: getWallet(), affordableUpgrades: shop.filter((u) => u.canAfford).map((u) => ({ id: u.id, name: u.name, cost: u.cost })), remainingUpgrades: shop.filter((u) => !u.maxed) })
    refreshUnlocks(season().id)
    updateMissionsFromRun({ stars, distance: d, maxCombo: s.maxCombo, powers: s.stats.powers, winds: s.stats.winds, popped: s.stats.popped, fevers: s.fevers, gauntlets: s.stats.gauntlets, threads: s.stats.threads, updrafts: s.stats.updrafts, flares: s.stats.flares, chases: s.stats.chases, mode: diff.id, daily: kind === 'daily' })
    const name = normalizeLeaderboardName($('pilot-name')?.value)
    const sync = $('score-sync-status'); sync?.classList.add('hidden')
    if (record) {
      submitLocalScore({ name, distance: d, stars, mode: diff.id, daily: kind === 'daily', dailyKey: period, weekly: kind === 'weekly', weeklyKey: period })
      if (remote && canPublishOnlineScore()) {
        const mine = generation
        if (sync) { sync.textContent = 'Saving online score…'; sync.classList.remove('hidden') }
        void Promise.resolve(remote).then((runId) => (runId ? submitRemoteScore({ runId, name, distance: d, stars }) : null)).then((r) => { if (r === null) { if (mine === generation) sync?.classList.add('hidden'); return } if (sync && mine === generation) sync.textContent = r?.ok ? 'Online score submitted.' : 'Online score unavailable. Saved on this device.' })
      }
    }
    $('gameover-title').textContent = arrived ? (journey.status === 'complete' ? 'Journey complete!' : 'Route complete!') : won ? reason : best ? 'What a flight!' : close ? 'So close!' : 'Down you come'
    // a course writes its own time there, and a running count would write over it
    if (kind !== 'race') countUp($('final-score'), shown, `m · ${stars}★ · ${diff.label}${kind === 'daily' ? ' · Daily' : kind === 'weekly' ? ' · Weekly' : ''}`)
    $('final-detail').textContent = arrived ? `Stamp earned${bonus ? ` · +${bonus}★ route bonus` : ''}` : reason === 'Tutorial complete!' ? 'You have the controls. Now take them into a real flight.' : `${reason}${record && run.legs.length > 1 ? ` · ${run.legs.length} places crossed` : ''}${close ? ` · ${previous - d + 1}m from a new best` : ''}`
    $('retry-btn').textContent = kind === 'journey' ? (arrived ? (journey.status === 'complete' ? 'View Journey' : 'Continue Journey') : 'Retry Route') : reason === 'Tutorial complete!' ? 'Fly Classic' : 'Fly Again'
    $('practice-again-btn')?.classList.toggle('hidden', reason !== 'Tutorial complete!')
    if (kind === 'race') paintCourse(raced)
    $('courses-from-gameover')?.classList.toggle('hidden', kind !== 'race')
    paintSummary(summary, best)
    renderFlightDebrief($('flight-debrief'), buildFlightDebrief({ reason, tucking: s.crashedTucked, stats: { ...s.stats, fevers: s.fevers, weaponPops: s.stats.popped } }))
    renderJourneyResultProgress($('journey-result-progress'), kind === 'journey' ? journeyResult : null)
    if (journeyResult?.unlockedCosmetic) notes.show(`Mastery unlocked · ${cosmeticLabel(journeyResult.unlockedCosmetic)}`, { duration: 3000 })
    if (arrived && journey.status === 'complete' && journey.postcard) requestAnimationFrame(() => shell?.showPostcardReveal?.(journey.postcard))
    const cr = $('challenge-result')
    const rematch = $('rematch-btn')
    rematch.classList.toggle('hidden', kind !== 'classic' || !!challenge || lastRun.path.length < 2)
    rematch.textContent = `Race last flight · ${d}m`
    if (friend?.self) {
      const delta = d - friend.distance
      cr.textContent = delta === 0 ? 'You matched your previous flight.' : delta > 0 ? `You flew ${delta}m farther this time!` : `${1 - delta}m more to beat your previous flight.`
      cr.classList.remove('hidden')
    } else if (challenge && challengeMode === diff.id) { cr.classList.remove('hidden'); const gap = Math.abs(d - challenge.distance); cr.textContent = d > challenge.distance ? `You beat ${challenge.name} by ${gap}m!` : d === challenge.distance ? `A dead heat with ${challenge.name} at ${d}m!` : `${challenge.name} wins by ${gap}m. They flew ${challenge.distance}m.` } else cr?.classList.add('hidden')
    const raceable = ['classic', 'daily', 'weekly'].includes(kind)
    $('share-btn').classList.toggle('hidden', !raceable)
    $('share-btn').textContent = challenge && challengeMode === diff.id ? `Send ${challenge.name} your flight` : 'Race a friend'
    if (challenge && raceable) $('retry-btn').textContent = 'Race again'
    const badge = $('streak-badge'); if (badge) { badge.textContent = `🔥 ${getPlayStreak()}-day streak${weekly > 0 ? ` · +${weekly}★ bonus!` : ''}`; badge.classList.toggle('hidden', getPlayStreak() < 2) }
    $('share-status').textContent = ''
    $('result-details').open = false
    onboard(reason, summary)
    syncChrome(); $('gameover').classList.remove('hidden'); $('gameover').scrollTop = 0; $('retry-btn')?.focus?.({ preventScroll: true })
    shell?.refreshProgression?.()
    track('game_over', { kind, mode: diff.id, distance: d, stars })
  }

  const metalName = (m) => ({ gold: 'Gold medal!', silver: 'Silver medal!', bronze: 'Bronze medal!' })[m]
  function paintCourse(raced) {
    const done = run.ringsHit, detail = $('final-detail'), up = raced && nextMedal(place, raced.time)
    $('retry-btn').textContent = 'Race again'
    if (!raced) { detail.textContent = `${endReason} · ${done} of ${RINGS} rings. Reach the ribbon for a medal.`; $('final-score').textContent = COURSES[place].name; return }
    const newMedal = raced.medal && raced.pay > 0
    $('gameover-title').textContent = newMedal ? metalName(raced.medal) : raced.best && raced.was !== null ? 'New best time!' : 'Course complete'
    $('gameover').dataset.medal = raced.medal ?? ''
    $('new-best-badge')?.classList.toggle('hidden', !(raced.best && raced.was !== null))
    $('final-score').textContent = `${clockText(raced.time)} s`
    detail.textContent = `${COURSES[place].name} · ${done} of ${RINGS} rings${run.ringsMissed ? `, +${run.ringsMissed * MISS} s` : ''}${raced.best ? '' : ` · best ${clockText(raced.was)}`}. ${up ? `${Math.max(0.01, up.gap).toFixed(2)} s from ${up.medal}.` : 'Nothing left to win but your own time.'}`
    if (newMedal) { audio.newRecord?.(); if (settings.haptics) Haptic.power() }
  }

  function settleJourney(arrived, d, stars) {
    let bonus = arrived ? Math.max(0, Math.round(stars * (route.rewardMultiplier - 1))) : 0
    if (bonus > 0) { if (applyJourneyRewardOnce(safeStorage, { id: `${route.attemptId}:bonus` })) { addLifetimeStars(bonus); addWallet(bonus) } else bonus = 0 }
    const facts = Object.freeze({ receiptId: route.attemptId, pilotId: route.pilotId, routeId: route.routeId, chapter: route.chapter || 1, stepId: route.stepId || '', destinationId: route.zone, risky: route.risk === 'risky', distance: d, stars: stars + bonus, completedEventIds: Object.freeze([]), ...telemetry(arrived) })
    const objectiveResult = resolveJourneyObjective(route.objective, facts), before = getPilotMasteryView(mastery, route.pilotId)
    mastery = resolveMasteryOutcome(mastery, facts)
    const now = getPilotMasteryView(mastery, route.pilotId)
    const outcome = Object.freeze({ ...facts, objectiveResult, masteryLevel: now?.level || 0, decorationIds: Object.freeze([...(now?.cosmetics || [])]) })
    try { saveMastery(safeStorage, mastery) } catch (error) { console.warn('Journey mastery save failed', error) }
    journeyResult = Object.freeze({ outcome, objectiveResult, masteryBefore: before, masteryAfter: now, unlockedCosmetic: now?.cosmetics.find((id) => !before?.cosmetics.includes(id)) || null })
    journey = resolveJourneyFlight(journey, outcome); saveJourney(safeStorage, journey)
    if (journey.postcard && savePostcardOnce(safeStorage, journey.postcard)) track('journey_postcard_completed', { journeyId: journey.id, rivalBeaten: journey.postcard.rivalBeaten })
    track(arrived ? 'journey_flight_completed' : 'journey_flight_crashed', { journeyId: journey.id, routeId: route.routeId, step: route.stepIndex, distance: d })
    return bonus
  }

  function countUp(el, to, tail) {
    if (!el) return
    if (settings.reducedMotion) { el.textContent = `${to}${tail}`; return }
    const t0 = performance.now(), mine = generation
    const go = (now) => { if (mine !== generation) return; const t = Math.min(1, (now - t0) / 700); el.textContent = `${Math.floor(to * (1 - Math.pow(1 - t, 3)))}${tail}`; if (t < 1) requestAnimationFrame(go) }
    go(t0)
  }
  function paintSummary(sum, best) {
    const box = $('run-summary'); if (!box) return
    box.innerHTML = ''
    const s = run.s, rows = [['Banked', `+${sum.bankedStars}★`, 'run-summary-banked']]
    if (best) rows.push(['Personal best', `+${sum.improvementMeters}m`]); else if (s.maxCombo > 1) rows.push(['Best chain', `${s.maxCombo}×`])
    if (s.stats.winds) rows.push(['Gusts held', `${s.stats.steadyWinds} of ${s.stats.winds}`])
    if (s.stats.bestStreak >= 3) rows.push(['Best star streak', String(s.stats.bestStreak)])
    if (s.stats.bestArchChain > 1) rows.push(['Best perfect streak', String(s.stats.bestArchChain)])
    if (s.stats.skims) rows.push(['Skim tiers', s.stats.cleanExits ? `${s.stats.skims} · ${s.stats.cleanExits} clean climb${s.stats.cleanExits === 1 ? '' : 's'}` : String(s.stats.skims)])
    if (s.stats.perfectRolls) rows.push(['Perfect rolls', String(s.stats.perfectRolls)])
    if (s.stats.threads) rows.push(['Arches', s.stats.perfectArches ? `${s.stats.threads} · ${s.stats.perfectArches} perfect` : String(s.stats.threads)])
    if (s.stats.wingmateStars) rows.push(['Wingmates gathered', `${s.stats.wingmateStars}★`])
    if (s.stats.chases) rows.push(['Giants matched', String(s.stats.chases)])
    if (s.stats.letters) rows.push(['Letters', `+${s.stats.letters}`])
    for (const [k, v, c] of rows) { const r = document.createElement('div'); if (c) r.className = c; const a = document.createElement('span'), b = document.createElement('strong'); a.textContent = k; b.textContent = v; r.append(a, b); box.append(r) }
    box.classList.remove('hidden')
    const cta = $('hangar-from-gameover')
    if (cta) { const on = sum.nextActionKind !== 'fly'; cta.classList.toggle('hidden', !on); cta.textContent = sum.ctaLabel; if (sum.focusUpgradeId) cta.dataset.focusUpgrade = sum.focusUpgradeId; else delete cta.dataset.focusUpgrade }
  }
  function onboard(reason, sum) {
    if (safeGetItem(ONBOARD) === '1') return
    const buy = listUpgrades().some((u) => u.canAfford)
    if (reason !== 'Tutorial complete!' && !buy) return
    safeSetItem(ONBOARD, '1')
    notes.show(buy ? 'You can afford your first upgrade. The Hangar has it.' : 'Stars you bank buy upgrades in the Hangar.', { duration: 5000 })
    void sum
  }

  /* ---------------- photo and sharing ---------------- */
  function takePhoto(d, stars, headline = `${d}m`) {
    const wrap = $('photo-wrap')
    try {
      const c = document.createElement('canvas'), W = Math.min(1280, canvas.width), H = Math.round((W * canvas.height) / canvas.width)
      c.width = W; c.height = H
      const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, W, H)
      // the label is cut to fit whatever is written on it
      const u = Math.min(W, H * 1.4) / 100, bh = u * 13, big = `800 ${u * 6}px Georgia, "Times New Roman", serif`, small = `800 ${u * 3}px Nunito, system-ui, sans-serif`, about = `${stars}★ · ${PLACE_NAMES[place]}`
      g.font = big; const w = g.measureText(headline).width; g.font = small; const bw = Math.min(W - u * 6, u * 9 + w + Math.max(g.measureText(about).width, g.measureText('Paper Plane Run').width))
      g.fillStyle = 'rgba(255,250,240,.95)'; g.beginPath(); g.roundRect(u * 3, H - bh - u * 3, bw, bh, u * 1.6); g.fill()
      g.fillStyle = '#2b2430'; g.textBaseline = 'middle'; g.font = big; g.fillText(headline, u * 6, H - bh / 2 - u * 3)
      g.fillStyle = '#c0563a'; g.font = small; g.fillText(about, u * 9 + w, H - bh / 2 - u * 4.6); g.fillStyle = '#6b6170'; g.fillText('Paper Plane Run', u * 9 + w, H - bh / 2 - u * 0.6)
      photo = c.toDataURL('image/jpeg', 0.88)
      const img = $('photo-img'); img.alt = `Flight over ${PLACE_NAMES[place]} · ${headline}`; if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src); img.src = pictureUrl(photo); $('photo-caption').textContent = `${headline} · ${stars}★ · ${PLACE_NAMES[place]}`
      wrap?.classList.remove('hidden')
    } catch { photo = null; wrap?.classList.add('hidden') }
  }
  function shareUrl() {
    const u = new URL(shareBaseUrl()); u.search = ''; u.hash = ''
    const code = encodeChallenge({ kind: lastRun.kind, mode: lastRun.m, seed: lastRun.seed, distance: lastRun.d, stars: lastRun.s, name: normalizeLeaderboardName($('pilot-name')?.value), foldId: lastRun.foldId, path: lastRun.path, legs: lastRun.legs, skin: lastRun.skin, route: lastRun.route })
    if (code) u.searchParams.set('c', code); else { u.searchParams.set('d', lastRun.d); u.searchParams.set('s', lastRun.s); u.searchParams.set('m', lastRun.m) }
    return u.toString()
  }
  async function shareFlight() {
    if (!lastRun) return
    const say = (t) => { $('share-status').textContent = t }, url = shareUrl()
    const text = `I flew ${lastRun.d}m · ${lastRun.s}★ on ${MODES[lastRun.m].label}${lastRun.kind === 'daily' ? ` · Daily ${dailyKey()}` : lastRun.kind === 'weekly' ? ` · Weekly ${weeklyKey()}` : ''} in Paper Plane Run. Race me!`
    if (shareNative({ text, url })) return say('Share sheet opened!')
    try { if (navigator.share) { await navigator.share({ title: 'Paper Plane Run', text, url }); return say('Shared!') } } catch (e) { if (e?.name === 'AbortError') return undefined }
    try { if (!copyNative(`${text}\n${url}`)) await navigator.clipboard.writeText(`${text}\n${url}`); say('Race link copied. Send it to a friend.') } catch { say(url) }
    return undefined
  }

  const click = (id, fn) => $(id)?.addEventListener('click', (e) => { e.preventDefault(); fn(e) })
  click('pause-btn', () => setPaused(!paused)); click('pause-resume', () => setPaused(false)); click('pause-mute', toggleMute)
  click('pause-menu', () => toMenu()); click('pause-restart', () => { setPaused(false); retry() })
  click('rematch-btn', () => {
    if (state !== 'over' || kind !== 'classic' || challenge || lastRun.path.length < 2) return
    const { seed, legs, path, skin, d } = lastRun
    void startMode('classic', { rematch: { self: true, name: 'Last flight', seed, legs, path, skin, distance: d } })
  })
  click('retry-btn', () => retry()); click('practice-again-btn', () => startMode('tutorial'))
  click('courses-from-gameover', () => { toMenu(false); shell?.openCourses?.() })
  click('hangar-from-gameover', () => { const f = $('hangar-from-gameover').dataset.focusUpgrade || null; toMenu(false); shell?.openHangar?.('upgrades', { focusUpgradeId: f }) })
  click('menu-btn', () => toMenu()); click('share-btn', () => void shareFlight())
  click('photo-save', () => { if (!photo) return; if (sharePhotoNative(photo, 'paper-plane.jpg')) return; const a = document.createElement('a'); a.href = photo; a.download = 'paper-plane.jpg'; a.click() })
  click('photo-share', async () => {
    if (!photo || sharePhotoNative(photo, 'paper-plane.jpg')) return
    try { const f = new File([pictureBlob(photo)], 'paper-plane.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Paper Plane Run' }); $('share-status').textContent = 'Shared!' } else $('photo-save').click() } catch (e) { if (e?.name !== 'AbortError') $('share-status').textContent = 'Could not share the photo here. Save it instead.' }
  })

  function retry() {
    if (friend?.self && state !== 'over') return void startMode('classic', { rematch: friend })
    if (kind === 'tutorial' && endReason === 'Tutorial complete!') return void startMode('classic')
    if (kind === 'journey') { journey = loadJourney(safeStorage).journey; if (!journey?.selectedRouteId) { toMenu(false); shell?.openJourney?.(); return undefined } return void startMode('journey', { journeyConfig: buildRunConfiguration(journey) }) }
    return void startMode(kind, ['classic', 'race'].includes(kind) ? { zone: run?.legs[0].zone } : {})
  }
  function toMenu(home = true) {
    notes.clear?.()
    launcher.hide(); paused = false; state = 'menu'; challenge = friend = null; audio.setWeather?.('clear'); audio.setSkim?.(0); audio.setChase?.(false)
    $('pause-overlay')?.classList.add('hidden'); $('gameover')?.classList.add('hidden')
    veil.style.opacity = 0; audio.setPaused?.(false); audio.setFlightWind?.(0); audio.stopMusic?.(); setScreenAwake(false)
    syncChrome(); if (home) shell?.showMenu?.()
  }

  async function syncSettings(next) {
    const result = await synchronizeRuntimeSettings(next, {
      persist: saveSettings, applyDocumentA11y,
      applyPerformance: (v) => { settings = { ...settings, ...v }; stage.reduced = !!v.reducedMotion; document.documentElement.dataset.renderQuality = v.lowPower ? 'low' : stage.quality; stage.setDetail(v.lowPower); if (stage.size) refit() },
    })
    settings = { ...settings, ...result.settings }
    audio.setMusic?.(settings.music !== false)
    syncMute()
    return result
  }

  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (hidden && state === 'flying') setPaused(true); if (hidden) audio.sleep?.(); else void audio.wake?.(); audio.setPaused?.(hidden || paused) })
  addEventListener('pageshow', () => void audio.wake?.())
  // A phone call or another app can stop the sound for good; the next touch brings it back.
  addEventListener('pointerdown', () => void audio.wake?.(), true)
  addEventListener('paperplane:native-paused', () => { if (['ready', 'flying'].includes(state)) setPaused(true) })
  addEventListener('paperplane:native-runtime', ({ detail = {} }) => {
    void audio.wake?.()
    pace.halfRate(!!detail.lowPowerMode)
    const want = detail.memoryPressure ? Math.min(ceiling, heatCeiling(detail)) : heatCeiling(detail)
    if (want !== ceiling) { ceiling = want; refit() }
  })
  addEventListener('paperplane:mute-changed', syncMute)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (state === 'flying') setPaused(true); notes.show('Graphics paused. Reloading…', { duration: 4000 }); setTimeout(() => location.reload(), 1800) })

  // Challenge links that reach the engine directly
  const q = new URLSearchParams(location.search)
  if (q.get('c')) { challenge = decodeChallenge(q.get('c')); if (challenge) notes.show(describeChallenge(challenge), { duration: 4200 }) }
  if (q.get('layout')) layout = parseCompact(q.get('layout'))

  setDiff(diff.id); resize(); syncMute(); applyDocumentA11y(settings)
  raf = requestAnimationFrame((t) => { last = t; frame(t) })
  void raf; void sceneSeen; void veilT; void trimSpeed

  const text = () => JSON.stringify({
    state, kind, mode: diff.id, paused, rematchDistance: friend?.self ? friend.distance : null, coordinates: 'x right, y up, forward is -z; metres',
    ...(run ? { distance: Math.floor(run.s.dist), stars: run.s.stars, streak: run.s.streak, folds: run.s.folds, place: run.zoneAt(run.s.z), plane: { x: +run.s.x.toFixed(1), y: +run.s.y.toFixed(1), speed: +run.s.v.toFixed(1), ground: run.world.ground(run.s.x, run.s.z) }, combo: run.s.combo, updrafts: run.drafts.filter((d) => d.z < run.s.z).slice(0, 2).map((d) => ({ x: Math.round(d.x), ahead: Math.round(run.s.z - d.z) })), arches: run.gates.filter((g) => !g.done && g.z < run.s.z).slice(0, 3).map((g) => ({ name: g.name, x: Math.round(g.x), y: Math.round(g.y), ahead: Math.round(run.s.z - g.z) })), traffic: run.foes.filter((f) => !f.done && f.z < run.s.z).slice(0, 4).map((f) => ({ kind: f.kind, ahead: Math.round(run.s.z - f.z) })) } : {}),
  })
  window.render_game_to_text = text
  return {
    startMode, returnToMenu: () => toMenu(), renderGameToText: text, syncSettings,
    advanceTime: (ms) => { if (!run || paused) return; for (let t = 0; t < ms; t += 16) tick(0.016) },
    createPlanePreview: (o) => createPlanePreview(o),
    get debug() { return { run, stage, show, hud, state } },
  }
}
