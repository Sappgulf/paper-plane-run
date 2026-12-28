export const isCleanFlightEnd = reason => ['Tutorial complete!', 'Journey route complete!', 'Custom route complete!', 'Course complete!'].includes(reason)

const count = (value) => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0

/** What to do about whatever ended the flight. */
const MET = {
  'Singed by lightning': ['Read the ground', 'The bright ring shows where lightning will strike. Turn away from it early and hold your line.'],
  'Caught by the hawk': ['Swerve late', 'The hawk picks its spot, then dives. Wait for the dive, then bank hard or roll.'],
  'Met a biplane head on': ['Pick a side', 'A biplane comes straight at you and barely turns. Choose left or right as soon as you see the warning.'],
  'Snipped by the scissors': ['Time the snip', 'Scissors rise and fall in a steady beat. Pass above or below while they are at the far end of it.'],
  'Flew into a flock': ['Leave the flock room', 'Birds cross from one side to the other. Aim behind them, or roll and nothing can touch you.'],
  'Tangled with a kite': ['Go around the kite', 'A kite swings from side to side. Pass on the side it has just left.'],
  'Bumped a balloon basket': ['Bounce off the top', 'The top of a balloon throws you up for free. Only the basket hurts.'],
}

/** Copy follows the observed ending, without changing flight or reward rules. */
export function buildFlightDebrief({ reason = '', tucking = false, stats = {} } = {}) {
  let title = 'Find your next line'
  let advice = 'Bank toward the clear gap early, then ease the turn to keep more height.'
  if (reason === 'Tutorial complete!') {
    title = 'Practice complete'
    advice = 'Take your banks, updrafts and short Tucks into Classic. The open sky adds hazards to the same moves.'
  } else if (reason === 'Journey route complete!') {
    title = 'A clean arrival'
    advice = 'Your route is stamped. Choose the next stop in your journal and read its objective before launching.'
  } else if (reason === 'Custom route complete!') {
    title = 'A clean finish'
    advice = 'Your custom course is complete. Replay it, or return to the Hangar to change the route.'
  } else if (reason === 'Course complete!') {
    title = 'Where the time goes'
    advice = 'Every ring gives a push, so a clean line beats a fast one. Look one ring ahead and start the turn early.'
  } else if (reason === 'Nosed into the paper ground' || reason === 'Came down in the water') {
    title = tucking ? 'Give the flare some sky' : 'Height is your fuel'
    advice = tucking
      ? 'Release Tuck while you still have height. Start with short holds, then build a deeper flare.'
      : 'Green streamers mark rising air. Fly through them to win height back, and dive before you climb.'
  }
  else if (MET[reason]) [title, advice] = MET[reason]
  const highlights = [
    ['threads', 'Arch flown', 'Arches flown'],
    ['flares', 'Clean flare', 'Clean flares'],
    ['chases', 'Giant matched', 'Giants matched'],
    ['updrafts', 'Updraft ridden', 'Updrafts ridden'],
    ['fevers', 'Star rush', 'Star rushes'],
    ['weaponPops', 'Ink pop', 'Ink pops'],
    ['powers', 'Gift caught', 'Gifts caught'],
  ].map(([id, singular, plural]) => {
    const value = count(stats?.[id])
    return { id, label: value === 1 ? singular : plural, value }
  }).filter(({ value }) => value > 0).slice(0, 3)
  return { title, advice, highlights }
}
