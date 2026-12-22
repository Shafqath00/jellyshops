/**
 * What the mascot does and when, in seconds. A "scene" uses props (a sign, a coin, a parcel…); a "gesture" is a quick
 * body move that can happen on top of anything. No drawing here.
 */
export const SCENES = {
  open: { length: 2.6, hops: [[1.55, 0.34, 40]], blinks: [1.9], look: [[0, 0, 0], [0.3, 0, 0.75], [1.4, 0, 0.75], [1.9, 0.2, 0], [2.6, 0, 0]] },
  coin: { length: 2.4, hops: [[1.55, 0.36, 55]], blinks: [0.8], look: [[0, 0, 0], [0.1, -0.75, -0.2], [0.5, -0.6, 0.3], [0.95, -0.5, 1], [1.3, -0.6, 0.2], [1.45, -0.75, -0.25], [2, -0.4, 0], [2.4, 0, 0]] },
  order: { length: 3.4, hops: [[0.95, 0.4, 40]], blinks: [1.4, 2.3], look: [[0, 0, 0], [0.2, -0.9, -0.35], [1, -0.8, -0.25], [1.35, 0, 1], [2.3, 0, 1], [2.7, -0.8, -0.45], [3.2, -0.9, -0.3], [3.4, 0, 0]] },
  pay: { length: 2.2, hops: [[1, 0.4, 70]], blinks: [1.9], look: [[0, 0, 0], [0.2, 0.7, -0.3], [0.45, 0.6, -0.55], [0.9, -0.6, -0.55], [1.1, 0, 0.4], [2.1, 0, 0.2]] },
  restock: { length: 2.6, hops: [[1.55, 0.36, 60]], blinks: [2.05], look: [[0, 0, 0], [0.15, -0.7, 0.7], [0.4, -0.8, -0.4], [0.7, -0.75, 0], [1.05, -0.7, 0.35], [1.4, -0.6, 0.65], [1.8, 0, 0], [2.3, -0.5, 0], [2.6, 0, 0]] },
  review: { length: 2.4, hops: [[1, 0.45, 90]], blinks: [2.3], look: [[0, 0, 0], [0.15, -0.6, 0.7], [0.5, 0, 0.9], [0.8, 0.6, 0.7], [1.6, 0, 0.6], [2, 0, 0.9], [2.4, 0, 0]] },
  sale: { length: 2.2, hops: [[0.5, 0.34, 60], [0.95, 0.34, 60]], blinks: [1.7], look: [[0, 0, 0], [0.2, -0.7, 0.35], [1.3, -0.6, 0.2], [1.9, 0, 0]] },
  spin: { length: 2.6, hops: [[0.15, 0.95, 230], [1.5, 0.34, 35]], blinks: [1.8, 2.3], look: [[0, 0, 0], [1.4, 0.4, 0.1], [2, -0.3, 0.2], [2.6, 0, 0]] },
} as const satisfies Record<string, { length: number; hops: readonly Hop[]; blinks: readonly number[]; look: readonly LookKey[] }>;

/** Start, duration, height. */
export type Hop = readonly [number, number, number];
/** Time, sideways (-1 to 1), up (-1 to 1). */
export type LookKey = readonly [number, number, number];
export type MascotScene = keyof typeof SCENES;

export const GESTURES = { nod: 0.9, shake: 0.9, hello: 1.3, think: 1.8, twirl: 1.1 } as const;
export type MascotGesture = keyof typeof GESTURES;

/** Out of the logo: the tile lets go, the mascot jumps up, inflates, looks around and hops. */
export const EMERGE = { length: 3.6, hops: [[2.4, 0.42, 70]] as readonly Hop[], blinks: [1.7, 3.1, 3.35], look: [[1, 0, 0], [1.6, 0.6, 0.2], [2.3, 0.7, 0.1], [2.7, -0.5, 0.3], [3.3, 0, 0]] as readonly LookKey[] };
export const RETURN_LENGTH = 1.35;

export const WIDE_SHOW: readonly MascotScene[] = ["open", "coin", "order", "pay", "restock", "review", "sale", "spin"];
/** Scenes whose props stay close to the mascot, for the small sidebar logo. */
export const SMALL_SHOW: readonly MascotScene[] = ["open", "review", "sale", "spin"];
