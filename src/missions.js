import { dailyKey, dailySeed, mulberry32 } from './rng.js'
import { safeSetItem } from './game/safe-storage.js'

const KEY = 'paper-plane-run-missions'

const TEMPLATES = [
  { id: 'stars', label: (n) => `Collect ${n} stars in one flight`, type: 'stars', min: 14, max: 40 },
  { id: 'distance', label: (n) => `Fly ${n}m in one flight`, type: 'distance', min: 400, max: 1300, step: 50 },
  { id: 'combo', label: (n) => `Chain ${n} close calls`, type: 'combo', min: 3, max: 6 },
  { id: 'powers', label: (n) => `Pick up ${n} gift${n > 1 ? 's' : ''} in one flight`, type: 'powers', min: 1, max: 2 },
  { id: 'survive_wind', label: (n) => `Ride out ${n} gust${n > 1 ? 's' : ''} in one flight`, type: 'winds', min: 1, max: 3 },
  { id: 'hard_dist', label: (n) => `Reach ${n}m on Hard`, type: 'hard_distance', min: 250, max: 700, step: 50 },
  { id: 'no_crash_easy', label: (n) => `Fly ${n}m on Easy`, type: 'easy_distance', min: 600, max: 1500, step: 50 },
  { id: 'daily', label: (n) => `Fly ${n}m on today's Daily route`, type: 'daily_distance', min: 300, max: 900, step: 50 },
  { id: 'clean_run', label: (n) => `Fly ${n}m without a single gift`, type: 'clean_distance', min: 300, max: 800, step: 50 },
  { id: 'fever_once', label: () => 'Set off a star rush', type: 'fever', min: 1, max: 1 },
  { id: 'gap_threader', label: (n) => `Fly through ${n} arches in one flight`, type: 'threads', min: 3, max: 7 },
  { id: 'updraft_rider', label: (n) => `Ride ${n} columns of rising air in one flight`, type: 'updrafts', min: 2, max: 5 },
  { id: 'flare_master', label: (n) => `Tuck and flare ${n} times in one flight`, type: 'flares', min: 2, max: 6 },
  { id: 'giant_friend', label: () => 'Match a giant: the dragon, the whale or the cranes', type: 'chases', min: 1, max: 1 },
]

function loadState() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function saveState(s) {
  safeSetItem(KEY, JSON.stringify(s))
}

function createMission(template, index, rand) {
  const step = template.step ?? 1
  const target = template.min + Math.floor(rand() * ((template.max - template.min) / step + 1)) * step
  return {
    id: `${template.id}-${index}`, type: template.type, target,
    label: template.label(target), progress: 0, done: false, claimed: false,
  }
}

export function getDailyMissions() {
  const day = dailyKey()
  let state = loadState()
  if (state.day !== day || !Array.isArray(state.missions) || !state.missions.length) {
    const rand = mulberry32(dailySeed('missions'))
    const pool = [...TEMPLATES]
    const missions = []
    for (let i = 0; i < 3 && pool.length; i++) {
      const idx = (rand() * pool.length) | 0
      const t = pool.splice(idx, 1)[0]
      missions.push(createMission(t, i, rand))
    }
    state = { ...state, day, missions }
    saveState(state)
  } else {
    // Preserve earned rewards and other progress when retiring the Ink Blast.
    const assigned = new Set(state.missions.map((mission) => mission.type))
    let changed = false
    state.missions = state.missions.map((mission, index) => {
      if (mission.type !== 'popped' || mission.done || mission.claimed) return mission
      const rand = mulberry32(dailySeed(`mission-replacement-${index}`))
      const pool = TEMPLATES.filter((template) => !assigned.has(template.type))
      const template = pool[Math.floor(rand() * pool.length)]
      if (!template) return mission
      assigned.add(template.type)
      changed = true
      return createMission(template, index, rand)
    })
    if (changed) saveState(state)
  }
  return state.missions
}

export function updateMissionsFromRun(stats) {
  getDailyMissions()
  const s = loadState()
  let changed = false
  for (const m of s.missions) {
    if (m.done) continue
    let val = 0
    switch (m.type) {
      case 'stars':
        val = stats.stars
        break
      case 'distance':
        val = stats.distance
        break
      case 'combo':
        val = stats.maxCombo
        break
      case 'powers':
        val = stats.powers
        break
      case 'winds':
        val = stats.winds
        break
      case 'hard_distance':
        val = stats.mode === 'hard' ? stats.distance : 0
        break
      case 'easy_distance':
        val = stats.mode === 'easy' ? stats.distance : 0
        break
      case 'daily_distance':
        val = stats.daily ? stats.distance : 0
        break
      case 'clean_distance':
        val = stats.powers === 0 ? stats.distance : 0
        break
      case 'popped':
        val = stats.popped || 0
        break
      case 'fever':
        val = stats.fevers || 0
        break
      case 'gauntlets':
        val = stats.gauntlets ?? 0
        break
      case 'chases':
        val = stats.chases || 0
        break
      case 'updrafts':
        val = stats.updrafts || 0
        break
      case 'flares':
        val = stats.flares || 0
        break
      case 'threads':
        val = stats.threads ?? 0
        break
      default:
        val = 0
    }
    if (val > m.progress) {
      m.progress = val
      changed = true
    }
    if (m.progress >= m.target) {
      m.done = true
      m.progress = m.target
      changed = true
    }
  }
  if (changed) saveState(s)
  return s.missions
}

export function claimMission(id) {
  const s = loadState()
  const m = s.missions?.find((x) => x.id === id)
  if (!m || !m.done || m.claimed) return 0
  m.claimed = true
  const reward = 8 + Math.min(27, Math.floor(m.target / (/distance/.test(m.type) ? 50 : 10)))
  saveState(s)
  return reward
}

export function unclaimedRewards() {
  return getDailyMissions().filter((m) => m.done && !m.claimed).length
}

/** Consecutive-day play streak. Call once per finished run; every 7th day pays a bonus. */
export function updatePlayStreak() {
  const day = dailyKey()
  const s = loadState()
  if (s.lastPlayDay === day) return s.streakDays || 0
  const yesterday = dailyKey(new Date(Date.now() - 86400000))
  s.streakDays = s.lastPlayDay === yesterday ? (s.streakDays || 0) + 1 : 1
  s.lastPlayDay = day
  saveState(s)
  return s.streakDays
}

export function getPlayStreak() {
  return loadState().streakDays || 0
}

/** Returns a wallet-star bonus the first time a 7-day multiple streak is reached. */
export function claimWeeklyStreakBonus() {
  const s = loadState()
  const streak = s.streakDays || 0
  if (streak > 0 && streak % 7 === 0 && s.lastWeeklyClaim !== streak) {
    s.lastWeeklyClaim = streak
    saveState(s)
    return 40
  }
  return 0
}
