import { isLife, LIFE_IDS, type LifeId } from "./life";

/**
 * Every experience, and the component library each one uses. The kind of experience decides the
 * library, and the AI is shown only that one. Adding one here gives it a card, a prompt and a check.
 */
export const LIBRARIES = ["module", "book", "slides", "dream", "guided", "discover", "learn", "make", "memory", ...LIFE_IDS] as const;
export type LibraryId = (typeof LIBRARIES)[number];
/** A screen that loads and changes the family's records, plain or for one side of family life. */
export const isScreen = (library: string): library is "module" | LifeId => library === "module" || isLife(library);

export const CARDS = ["story", "guided", "discover", "learn", "make", "memory"] as const;
export type CardId = (typeof CARDS)[number];

export type Card = {
  id: CardId;
  name: string;
  /** One line under the name. */
  about: string;
  /** What the one box asks for. */
  ask: string;
  example: string;
  feature: string;
  /** How it can be told or look. The first is already chosen. No value means WidToday decides. */
  styles: { id: string | null; name: string }[];
  /** For the quick sort of what people type without a card. */
  when: string;
};

export const cards: Card[] = [
  {
    id: "story",
    name: "Story",
    about: "Sit back and turn the pages",
    ask: "What is the story about?",
    example: "A whale who is afraid of water",
    feature: "stories",
    styles: [{ id: null, name: "Surprise me" }, { id: "book", name: "Picture book" }, { id: "slides", name: "Slideshow" }, { id: "dream", name: "Dream" }],
    when: "a story to read or watch, with nothing to choose",
  },
  {
    id: "guided",
    name: "Story with choices",
    about: "You decide what happens next",
    ask: "What adventure would you like?",
    example: "A mystery in our house, with Grandad as the detective",
    feature: "stories",
    styles: [{ id: "eight_bit", name: "8-bit" }, { id: "console", name: "Console" }],
    when: "a story the reader steers, plays or decides in",
  },
  {
    id: "discover",
    name: "Discover",
    about: "Try it and see why",
    ask: "What do you wonder about?",
    example: "Why do things fall slower on the Moon?",
    feature: "science",
    styles: [{ id: null, name: "Best way to show it" }],
    when: "finding out how something in the world works or what it is made of: engines, machines, the heart and the body, volcanoes, stars and galaxies, things falling, molecules, planets, elements, animals, plants, countries, floating, flying, electricity, sound, light, how things spread, how savings and loans work",
  },
  {
    id: "learn",
    name: "Learn",
    about: "A tutor who asks, so you work it out",
    ask: "What would you like to learn?",
    example: "How fractions work",
    feature: "learning",
    styles: [{ id: null, name: "Start with a few questions" }],
    when: "being taught, tutored, quizzed or drilled on a subject step by step until it is really understood, such as teach me fractions, quiz me on the planets, or help me master photosynthesis",
  },
  {
    id: "make",
    name: "Make something",
    about: "Scrapbooks, cards and drawings",
    ask: "What would you like to make?",
    example: "A birthday card for Grandma with a garden on it",
    feature: "studio",
    styles: [{ id: null, name: "Start me off" }],
    when: "making a scrapbook page, a greeting card or a drawing",
  },
  {
    id: "memory",
    name: "Treasured memory",
    about: "Keep a precious memory, in your own words",
    ask: "What is the memory?",
    example: "The day we drove to the sea in the old blue car, and it rained",
    feature: "memories",
    styles: [{ id: null, name: "Keep it as I tell it" }],
    when: "keeping one precious memory of something that happened, in someone's own words, with photos, a recording, who was there and how it felt",
  },
];
export const cardOf = (id: string) => cards.find((card) => card.id === id);

/** The look each story theme is told in. */
export const THEME_LIBRARY = { storybook: "book", cinematic: "slides", dream: "dream", retro: "guided", console: "guided" } as const satisfies Record<string, LibraryId>;
