/** Place names, kept apart from the world so the menu can use them without loading it. */
export const PLACE_ORDER = Object.freeze(['city', 'harbor', 'reef', 'storm', 'sunset', 'desk', 'aurora', 'midnight', 'dawn'])
export const PLACE_NAMES = Object.freeze({ city: 'Paper City', harbor: 'Cloud Harbor', reef: 'Coral Deep', storm: 'Storm Scrapyard', sunset: 'Golden Fold', desk: 'Giant’s Desk', aurora: 'Aurora Washi', midnight: 'Midnight Origami', dawn: 'First Light' })
/** The numbers places go by inside a race link. Only ever add to the end. */
export const PLACE_CODES = Object.freeze(['city', 'harbor', 'storm', 'sunset', 'aurora', 'midnight', 'dawn', 'reef', 'desk'])
/** Bump when a seed would deal a different route, so old ghosts are not raced through new walls. */
export const ROUTE_VERSION = 4
