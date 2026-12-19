import type { PlaceName } from "./doodle/places";

/**
 * Which art each surface uses, in one place, so the same style is never drawn two ways.
 *
 * Anidoodle draws people and the rooms of the home. Fluent emoji draws things, subjects and empty
 * places, at a glance. Photos are the family's own. Paper is anything handed to someone or marked by
 * hand: notes, days, celebration and what was made. Particles belong to Dream stories alone.
 *
 * A surface may only use the style chosen for it here. If two surfaces need the same drawing, they
 * share the style rather than inventing a second look for it.
 */
export const ART = {
  home: "anidoodle",
  chat: "anidoodle",
  profile: "anidoodle",
  stories: "anidoodle",
  discover: "anidoodle",
  empty: "emoji",
  rows: "emoji",
  toast: "paper",
  notice: "paper",
  calendar: "paper",
  countdown: "paper",
  confetti: "paper",
  make: "paper",
  memory: "photos",
  dream: "particles",
} as const;

export type Surface = keyof typeof ART;
export type ArtStyle = (typeof ART)[Surface];

/**
 * The emoji a place is recognised by when a screen has nothing in it yet. Two at most, so it reads
 * in one glance beside the words that say what to do.
 */
export const EMPTY_PLACES: Record<PlaceName, readonly string[]> = {
  kitchen: ["🍳", "🥣"],
  bedroom: ["🛏️", "🌙"],
  "living room": ["🛋️", "🪴"],
  classroom: ["✏️", "📚"],
  library: ["📚", "🪔"],
  shop: ["🛒", "🥕"],
  hospital: ["🩺", "💊"],
  train: ["🚆", "🎒"],
  castle: ["🏰", "🗝️"],
  cave: ["🕯️", "🪨"],
  ship: ["⛵", "🧭"],
  spaceship: ["🚀", "🪐"],
  street: ["🏘️", "🚲"],
  market: ["🧺", "🍎"],
  garden: ["🌷", "🌿"],
  park: ["🌳", "🦆"],
  beach: ["🏖️", "🐚"],
  sea: ["🌊", "⛵"],
  underwater: ["🐠", "🫧"],
  forest: ["🌲", "🦌"],
  mountains: ["⛰️", "🥾"],
  desert: ["🏜️", "🌵"],
  snow: ["❄️", "⛄"],
  farm: ["🚜", "🐓"],
  river: ["🛶", "🐟"],
  sky: ["☁️", "🪁"],
  space: ["🌌", "🪐"],
  balcony: ["🪴", "🌇"],
  terrace: ["🍽️", "🌿"],
  attic: ["📦", "🕯️"],
  nursery: ["🧸", "🌙"],
  workshop: ["🔨", "🪚"],
  bus: ["🚌", "🎫"],
};

/** Nothing has been chosen yet, so the art is the first sign of what could be. */
export const NOTHING_YET = ["🌱", "✨"] as const;
