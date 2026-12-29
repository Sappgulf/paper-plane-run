/** Distance selects a lesson; each lesson gets its own readable stretch of sky. */
export const TUTORIAL_LENGTH = 640
export const TUTORIAL_LESSON_MIN_SECONDS = 3.5
export const TUTORIAL_LESSONS = Object.freeze([
  { at: 0, title: 'Find your line', text: 'Move the mouse, or use the arrow keys, to steer through the rings.', touchText: 'Drag anywhere on the sky to steer through the rings.', joystickText: 'Drag the stick, or use the arrow keys, to steer through the rings.', touchJoystickText: 'Drag anywhere on the sky to steer through the rings.' },
  { at: 85, title: 'Height is fuel', text: 'A paper plane always sinks. Dive to gain speed, then spend that speed to climb.' },
  { at: 150, title: 'Ride the rising air', text: 'The green streamers are rising air. Fly through them to get your height back.' },
  { at: 250, title: 'Tuck, then flare', text: 'Hold Space or the mouse button to dive. Let go and you swoop back up.', touchText: 'Hold Tuck to dive. Let go and you swoop back up.' },
  { at: 350, title: 'Roll out of trouble', text: 'Tap an arrow key twice, press Q or E, or right-click to roll. Roll past hazards, but keep clear of the ground.', touchText: 'Tap Roll to spin sideways. Dodge hazards, but keep clear of the ground.' },
  { at: 460, title: 'Read the bank of planes', text: 'The little planes by your score are your folds. Every knock costs one, and tape brings one back.' },
  { at: 550, title: 'Choose your sky', text: 'Each place ends at two hoops. The one you fly through decides where you go next.' },
])

/** Explain the active controls without asking touch players to find a keyboard. */
export function tutorialLessonText(lesson, { touch = false, joystick = false } = {}) {
  if (touch && joystick && lesson.touchJoystickText) return lesson.touchJoystickText
  if (touch && lesson.touchText) return lesson.touchText
  if (joystick && lesson.joystickText) return lesson.joystickText
  return lesson.text
}

export function tutorialLessonAt(distance) {
  return TUTORIAL_LESSONS.findLast((lesson) => distance >= lesson.at) || TUTORIAL_LESSONS[0]
}

/** Keep a lesson readable even when pickups advance the distance counter quickly. */
export function nextReadableTutorialLessonIndex({ distance, elapsed, currentIndex, shownAt }) {
  const reachedIndex = TUTORIAL_LESSONS.findLastIndex((lesson) => distance >= lesson.at)
  const nextIndex = currentIndex + 1
  if (nextIndex > reachedIndex) return currentIndex
  if (currentIndex < 0 || elapsed - shownAt >= TUTORIAL_LESSON_MIN_SECONDS) return nextIndex
  return currentIndex
}
