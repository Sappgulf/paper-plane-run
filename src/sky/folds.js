/** How each plane is folded. The flying model and the Hangar's pictures are both cut from these sizes. */
export const FOLDS = {
  // nose z, tail z, half span, tip z, tip lift, body half width, keel depth, flap reach
  classic: { nose: -1.75, tail: 1.2, span: 1.62, tip: 1.2, lift: 0.5, root: 0.13, keel: 0.55, flap: 0.5 },
  dart: { nose: -2.15, tail: 1.35, span: 1.18, tip: 1.35, lift: 0.4, root: 0.11, keel: 0.5, flap: 0.55 },
  glider: { nose: -1.3, tail: 1.05, span: 2.1, tip: 0.72, lift: 0.6, root: 0.15, keel: 0.45, flap: 0.42, square: 0.62 },
  stunt: { nose: -1.55, tail: 1.1, span: 1.5, tip: 0.8, lift: 0.44, root: 0.14, keel: 0.5, flap: 0.46, fin: 0.62, square: 0.4 },
}
