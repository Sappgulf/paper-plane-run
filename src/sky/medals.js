/** Medal courses as the menu knows them: names, times to beat and what a time is worth. */
export const MISS = 3
export const MEDALS = Object.freeze(['gold', 'silver', 'bronze'])
export const PAY = Object.freeze({ gold: 40, silver: 20, bronze: 10 })

/** Each place's course: its name, its deal, and the times to beat in seconds. */
export const COURSES = Object.freeze({
  city: { name: 'Rooftop Run', seed: 103, times: [24.0, 28.0, 37] },
  harbor: { name: 'Lighthouse Loop', seed: 44, times: [22.5, 26.0, 34] },
  reef: { name: 'Bone Run', seed: 118, times: [23.0, 27.0, 35] },
  storm: { name: 'Scrap Dash', seed: 102, times: [22.5, 26.0, 34] },
  sunset: { name: 'Golden Mile', seed: 114, times: [23.5, 27.5, 36] },
  desk: { name: 'Paper Trail', seed: 104, times: [24.0, 28.0, 36] },
  aurora: { name: 'Ice Ribbon', seed: 110, times: [23.0, 27.0, 35] },
  midnight: { name: 'Lantern Line', seed: 41, times: [23.0, 27.0, 35] },
  dawn: { name: 'Cloud Steps', seed: 101, times: [23.5, 27.0, 35] },
})

export const medalFor = (zone, seconds) => { const i = COURSES[zone]?.times.findIndex((t) => seconds <= t) ?? -1; return i < 0 ? null : MEDALS[i] }
/** The next medal up from a time, and how far off it is. Null once gold is won. */
export function nextMedal(zone, seconds) {
  const t = COURSES[zone].times
  for (let i = 2; i >= 0; i--) if (seconds > t[i]) return { medal: MEDALS[i], gap: seconds - t[i] }
  return null
}
export const clockText = (s) => { const c = Math.max(0, Math.floor(s * 100 + 1e-6)), m = Math.floor(c / 6000); return `${m ? `${m}:` : ''}${String(Math.floor(c / 100) % 60).padStart(m ? 2 : 1, '0')}.${String(c % 100).padStart(2, '0')}` }
