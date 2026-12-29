/** UI controls own their keyboard events, even after the engine has loaded. */
export function isUiKeyboardTarget(target) {
  return Boolean(target?.closest?.(
    'input, textarea, select, button, summary, a[href], [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="tab"]',
  ))
}

export function isGameShortcut(event) {
  return !event.defaultPrevented && !event.isComposing
    && !event.ctrlKey && !event.metaKey && !event.altKey
}

// Zero lets the current bank choose the roll when the stick is near centre.
export function rollDirection(x) {
  return Math.abs(x) >= 0.25 ? Math.sign(x) : 0
}
