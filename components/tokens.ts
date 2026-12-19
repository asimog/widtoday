/**
 * Words a screen may choose from, defined once. Components, the prompt and the checker all read these.
 * Saved screens store these words, so a word is only ever added, never renamed or removed.
 */

/** How something stands. */
export const TONES = ["normal", "good", "bad"] as const;
export type Tone = (typeof TONES)[number];

/** What a card is about, for its colour. Each is a colour token in `app/globals.css`. */
export const ACCENTS = ["plain", "money", "care", "family", "story", "urgent", "food"] as const;
export type Accent = (typeof ACCENTS)[number];

/** The named icons a Heading may show. New ones go at the end. */
export const ICON_NAMES = ["home", "money", "care", "family", "paper", "key", "pet", "gift", "story", "date", "warning", "info", "school", "food", "car", "health", "repairs", "travel"] as const;
export type IconName = (typeof ICON_NAMES)[number];

/**
 * How long a thing takes, in milliseconds. One set for the whole app: a press is quick, a card
 * arrives, a page settles, and a scene may take its time once. Nothing decorative runs longer.
 */
export const DURATIONS = { fast: 120, base: 220, slow: 420, scene: 800 } as const;
export type DurationName = keyof typeof DURATIONS;

/** Curves written the way the browser and `motion` both read them. */
export const EASINGS = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  in: [0.4, 0, 1, 1],
  soft: [0.33, 0, 0.2, 1],
} as const;
export type EasingName = keyof typeof EASINGS;
export type Cubic = readonly [number, number, number, number];

/** The same curves as CSS, for anything that cannot take an array. */
export const CSS_EASINGS: Record<EasingName, string> = {
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  in: "cubic-bezier(0.4, 0, 1, 1)",
  soft: "cubic-bezier(0.33, 0, 0.2, 1)",
};

/** A spring for the few things that should feel physical, not timed. */
export const SPRING = { stiffness: 170, damping: 22, mass: 1 } as const;
export type SpringConfig = typeof SPRING;

/** The reduced-motion branch: every timed motion falls back to none, and this says so in one place. */
export const MOTION = {
  press: { duration: DURATIONS.fast / 1000, ease: EASINGS.out },
  arrive: { duration: DURATIONS.base / 1000, ease: EASINGS.out },
  settle: { duration: DURATIONS.slow / 1000, ease: EASINGS.inOut },
  scene: { duration: DURATIONS.scene / 1000, ease: EASINGS.out },
} as const;
