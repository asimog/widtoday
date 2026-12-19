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
