/** The little that is on screen while you fly. Everything is built here so index.html stays a menu. */
import { LEG, PLACE_NAMES } from './course.js'
import { WIND_MARGIN, feverAt, comboWindow, flareReward, streakWindow, SKIM_MAX, SKIM_STEP } from './flight.js'

const h = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e }
export const FOLD_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12 22 3 15 21 11 14Z" class="a"/><path d="M22 3 11 14 11 20 14 16Z" class="b"/></svg>'
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6 5.6 21.3 7.2 14.2 1.8 9.4 9 8.6z"/></svg>'
const POWER = { shield: ['Shield', '#4e8fc0'], boost: ['Tailwind', '#e2703c'], magnet: ['Magnet', '#7a5bb0'], fever: ['Star rush', '#e6a33c'] }

export function createHud(root) {
  root.innerHTML = ''
  const el = {}
  const left = h('div', 'fh-left')
  el.dist = h('div', 'fh-dist', '<b id="distance">0</b><i>m</i>')
  const row = h('div', 'fh-row'); el.stars = h('div', 'fh-stars', `${STAR_SVG}<b id="stars">0</b>`)
  el.folds = h('div', 'fh-folds'); el.folds.setAttribute('role', 'img')
  const top = h('div', 'fh-readout')
  el.streak = h('div', 'fh-streak', '<b></b><i></i>')
  el.streak.hidden = true
  top.append(el.dist, el.streak)
  row.append(el.stars, el.folds); left.append(top, row)

  const mid = h('div', 'fh-mid')
  el.place = h('div', 'fh-place', '<span class="fh-name"></span><span class="fh-track"><i></i><em></em></span><span class="fh-next"></span>')
  el.chase = h('div', 'fh-chase', '<span></span><i><u></u></i>'); el.race = h('div', 'fh-race')
  mid.append(el.place, el.chase, el.race)
  el.name = el.place.querySelector('.fh-name'); el.fill = el.place.querySelector('i'); el.rival = el.place.querySelector('em'); el.next = el.place.querySelector('.fh-next')

  el.ruler = h('div', 'fh-ruler', '<span class="fh-air"></span><span class="fh-ground"></span><span class="fh-me"></span>')
  el.skim = h('div', 'fh-skim', '<b></b><i></i>')
  el.skim.hidden = true
  el.ruler.append(el.skim)
  el.ruler.setAttribute('role', 'img')
  el.air = el.ruler.querySelector('.fh-air')
  el.me = el.ruler.querySelector('.fh-me'); el.ground = el.ruler.querySelector('.fh-ground')

  const moves = h('div', 'fh-moves')
  el.dive = h('div', 'fh-dive', '<b></b><i></i>')
  el.roll = h('div', 'fh-roll')
  moves.append(el.dive, el.roll)
  el.powers = h('div', 'fh-powers')
  el.combo = h('div', 'fh-combo', '<b></b><span>close calls</span><i><u></u></i>')
  el.comboN = el.combo.querySelector('b'); el.comboFill = el.combo.querySelector('u')
  el.call = h('div', 'fh-call'); el.call.setAttribute('role', 'status'); el.call.setAttribute('aria-live', 'polite')
  el.warn = h('div', 'fh-warn')
  el.card = h('div', 'fh-card', '<small></small><strong></strong><span></span>')
  el.lesson = h('div', 'fh-lesson', '<strong></strong><span></span>')
  root.append(left, mid, moves, el.ruler, el.powers, el.combo, el.call, el.warn, el.card, el.lesson)

  const last = {}, most = {}
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v) } }
  let callT = 0, callRank = 0, cardT = 0, warnT = 0, warnedGust = null
  const bump = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls) }
  const hud = {
    el,
    reset({ best = 0, goal = '' } = {}) { for (const k in last) delete last[k]; for (const k in most) delete most[k]; el.call.className = 'fh-call'; el.card.classList.remove('on'); el.warn.className = 'fh-warn'; el.lesson.classList.remove('on'); el.powers.innerHTML = ''; callT = cardT = warnT = callRank = 0; hud.best = best; hud.goal = goal },
    /** One short line in the middle of the sky. A louder one replaces a quieter one. */
    call(text, { rank = 1, tone = '', time = 1.1 } = {}) { if (callT > 0.25 && rank < callRank) return; callRank = rank; callT = time; el.call.textContent = text; el.call.className = `fh-call ${tone}`; bump(el.call, 'on') },
    card(small, big, line, time = 2.6) { const [a, b, c] = el.card.children; a.textContent = small; b.textContent = big; c.textContent = line; cardT = time; bump(el.card, 'on') },
    warn(text, side = 0, time = 1.6, gust = null) { warnedGust = gust; el.warn.textContent = text; el.warn.className = `fh-warn on ${side < 0 ? 'from-left' : side > 0 ? 'from-right' : ''}`; warnT = time },
    lesson(title, text) { const [a, b] = el.lesson.children; a.textContent = title; b.textContent = text; el.lesson.classList.toggle('on', !!title) },
    /** Clear the middle of the screen for whatever just happened. */
    hush() { el.card.classList.remove('on'); el.warn.classList.remove('on'); el.lesson.classList.remove('on'); el.chase.classList.remove('on'); cardT = warnT = 0 },
    starPop() { bump(el.stars, 'pop') },
    foldPop() { bump(el.folds, 'pop') },
    update(run, dt) {
      const s = run.s
      set('unit', run.timeText ? 's' : 'm', (v) => { el.dist.lastChild.textContent = v })
      set('d', run.timeText ?? Math.floor(run.shown ?? s.dist), (v) => { el.dist.firstChild.textContent = v; el.dist.classList.toggle('best', hud.best > 0 && v > hud.best) })
      set('streak', s.streak, n => {
        el.streak.hidden = n < 2
        if (n < 2) return
        const goal = Math.ceil(n / 10) * 10
        el.streak.firstChild.textContent = `${n}/${goal}`
        el.streak.classList.toggle('earned', n === goal)
        el.streak.setAttribute('aria-label', `Star streak ${n} of ${goal}`)
      })
      if (s.streak >= 2) el.streak.lastChild.style.transform = `scaleX(${(s.streakT / streakWindow(s)).toFixed(2)})`
      set('s', s.stars, (v) => { el.stars.lastChild.textContent = v })
      set('f', `${s.folds}/${s.maxFolds}`, () => { el.folds.innerHTML = Array.from({ length: Math.min(9, s.maxFolds) }, (_, i) => `<span class="${i < s.folds ? '' : 'gone'}">${FOLD_SVG}</span>`).join(''); el.folds.setAttribute('aria-label', `${s.folds} of ${s.maxFolds} folds left`); el.folds.classList.toggle('last', s.folds === 1) })
      const zone = run.zoneAt(s.z)
      const wind = s.wind
      const drift = wind ? s.x - wind.entryX : 0
      const arrow = wind?.dir > 0 ? '→' : '←'
      const title = !wind ? PLACE_NAMES[zone] : wind.held ? `${arrow} +${3 + s.fx.windStarBonus}★` : `Wind ${arrow}`
      set('z', title, v => { el.name.textContent = v })
      set('wind', wind ? (wind.held ? 'hold' : 'drift') : '', v => { el.place.dataset.wind = v })
      if (wind?.held) el.place.style.setProperty('--drift', `${50 + 46 * drift / WIND_MARGIN}%`)
      const latest = run.legs.at(-1)
      const entering = latest.from > s.dist ? latest : null
      const from = (entering ? run.legs.at(-2) : latest).from, span = run.length || LEG
      const t = Math.max(0, Math.min(1, (s.dist - from) / span)), left_ = Math.max(0, Math.ceil((from + span - s.dist) / 10) * 10)
      el.fill.style.transform = `scaleX(${t.toFixed(3)})`
      const letter = run.letters.find(p => s.z >= p.z && s.z - p.z <= 155)
      let next = run.goalText ?? (run.length ? `${left_}m to land` : `Crossroads in ${left_}m`)
      if (entering) next = `Entering ${PLACE_NAMES[entering.zone]}`
      else if (run.pick) next = `Next · ${PLACE_NAMES[run.pick]}`
      else if (letter) {
        const dx = letter.x - s.x, dy = letter.y - s.y
        const aim = Math.hypot(dx, dy) < 3 ? '◎' : '→↗↑↖←↙↓↘'[(8 + Math.round(Math.atan2(dy, dx) * 4 / Math.PI)) % 8]
        next = `Letter ${(run.lost[letter.zone] ?? 0) + 1}/3  ${aim}  ${Math.ceil(s.z - letter.z)}m`
      }
      else if (!run.length && left_ <= 180) {
        const gate = run.gates.find(g => !g.done && g.name.startsWith('to:') && (g.x < 0) === (s.x < 0))
        if (gate) next = `${gate.x < 0 ? '←' : '→'} ${PLACE_NAMES[gate.name.slice(3)]} · +${5 + Math.round(s.fx.gateStarBonus)}★`
      }
      set('n', next, v => { el.next.textContent = v; el.next.classList.toggle('mail', !!letter) })
      if (run.rivalAt !== undefined) { el.rival.style.display = 'block'; el.rival.style.left = `${Math.min(100, ((run.rivalAt - from) / span) * 100)}%` } else if (run.friendAt !== undefined && run.friendAt > from) { el.rival.style.display = 'block'; el.rival.style.left = `${Math.min(100, ((run.friendAt - from) / span) * 100)}%` } else el.rival.style.display = 'none'
      set('race', run.raceText ?? '', (v) => { el.race.textContent = v; el.race.classList.toggle('on', !!v) })
      const c = run.chase, live = c && c.stage === 'on'
      set('chase', live ? c.kind : '', (v) => { el.chase.classList.toggle('on', !!v); if (v) el.chase.firstChild.textContent = { dragon: 'Catch the dragon', whale: 'Three rings of four', cranes: 'Stay in the flock', octopus: 'Catch five pearls', cat: 'Dodge four swipes' }[v] })
      if (live) { el.chase.lastChild.firstChild.style.transform = `scaleX(${Math.max(0.02, Math.min(1, c.fill)).toFixed(3)})`; set('wake', c.wake, (v) => el.chase.classList.toggle('wake', v)) }
      const g = run.world.ground(s.x, s.z)
      el.me.style.bottom = `${Math.min(100, (s.y / 46) * 100)}%`; el.ground.style.height = `${Math.min(80, (g / 46) * 100)}%`
      const clearance = s.y - g
      set('height', Math.max(0, Math.round(clearance)), v => {
        el.air.dataset.height = `${v}m`
        el.ruler.setAttribute('aria-label', `${v} metres above ground`)
      })
      const skimming = s.skim >= 2
      set('skimming', skimming, v => { el.skim.hidden = !v })
      if (skimming) {
        const progress = s.skimTier === SKIM_MAX ? 1 : (s.skim % SKIM_STEP) / SKIM_STEP
        el.skim.lastChild.style.transform = `scaleX(${progress.toFixed(2)})`
        set('skimLabel', s.skimTier ? `Climb +${1 + s.skimTier}★` : `Skim ${Math.ceil(SKIM_STEP - s.skim)}m`, v => {
          el.skim.firstChild.textContent = v
        })
      }
      set('diving', s.tucking, v => { el.dive.hidden = !v })
      if (s.tucking) {
        const { charge, low, pay, glide } = flareReward(s, clearance)
        set('flare', glide ? `Glide +${pay}★` : pay ? `Release +${pay}★` : 'Charging', v => { el.dive.firstChild.textContent = v })
        set('daring', low && pay > 0, v => el.dive.classList.toggle('daring', v))
        el.dive.lastChild.style.transform = `scaleX(${charge.toFixed(2)})`
      }
      set('roll', s.queuedRoll !== null ? 'Roll queued' : s.rollCool > 0 ? `Roll ${(Math.ceil(s.rollCool * 10) / 10).toFixed(1)}s` : '', v => {
        el.roll.hidden = !v
        el.roll.textContent = v
      })
      set('low', s.y - g < 6 ? 'low' : s.inDraft ? 'rise' : '', (v) => { el.ruler.dataset.state = v })
      set('c', s.fever > 0 ? -s.combo : s.combo, () => {
        const v = s.combo
        el.combo.classList.toggle('on', v > 1)
        if (v > 1) {
          el.comboN.textContent = `${v}×`
          el.comboN.nextElementSibling.textContent = s.fever > 0 || v >= feverAt(s) ? 'close calls' : `${feverAt(s) - v} to rush`
          bump(el.combo, 'pop')
        }
      })
      if (s.combo > 1) el.comboFill.style.transform = `scaleX(${Math.min(1, Math.max(0, s.comboT / comboWindow(s))).toFixed(2)})`
      for (const k of ['fever', 'shield', 'boost', 'magnet']) {
        const on = s[k] > 0
        set(`p${k}`, on, (v) => { if (v) { const n = h('div', `fh-power ${k}`, `<span>${POWER[k][0]}</span><b></b><i></i>`); n.style.setProperty('--c', POWER[k][1]); el[`p_${k}`] = n; el.powers.append(n) } else el[`p_${k}`]?.remove() })
        set(`seconds_${k}`, on ? Math.ceil(s[k]) : 0, v => {
          if (v) el[`p_${k}`].children[1].textContent = `${v}s`
        })
        most[k] = on ? Math.max(most[k] ?? 0, s[k]) : 0
        if (on) el[`p_${k}`].lastChild.style.transform = `scaleX(${(s[k] / most[k]).toFixed(2)})`
        set(`e${k}`, on && s[k] < 1.6 && most[k] > 2.5, (v) => el[`p_${k}`]?.classList.toggle('ending', v))
      }
      if (callT > 0 && (callT -= dt) <= 0) el.call.classList.remove('on')
      if (cardT > 0 && (cardT -= dt) <= 0) el.card.classList.remove('on')
      if (warnT > 0 && (warnedGust?.met || (warnT -= dt) <= 0)) {
        warnT = 0; warnedGust = null
        el.warn.classList.remove('on')
      }
    },
  }
  return hud
}
