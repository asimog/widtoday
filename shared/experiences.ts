import { isLife, LIFE_IDS, type LifeId } from "./life";

/**
 * Every experience, and the component library each one uses. The kind of experience decides the
 * library, and the AI is shown only that one. Adding one here gives it a card, a prompt and a check.
 */
export const LIBRARIES = ["module", "book", "slides", "dream", "guided", "discover", "make", "treasure", ...LIFE_IDS] as const;
export type LibraryId = (typeof LIBRARIES)[number];
/** A screen that loads and changes the family's records, plain or for one side of family life. */
export const isScreen = (library: string): library is "module" | LifeId => library === "module" || isLife(library);

export const CARDS = ["story", "guided", "discover", "make", "treasure"] as const;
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
    example: "A mystery in our house, with Grandpa as the detective",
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
    id: "make",
    name: "Make something",
    about: "Scrapbooks, cards, drawings and tunes",
    ask: "What would you like to make?",
    example: "A birthday card for Grandma with a garden on it",
    feature: "studio",
    styles: [{ id: null, name: "Start me off" }],
    when: "making a scrapbook page, a greeting card, a poster, a drawing or a tune",
  },
  {
    id: "treasure",
    name: "Treasured object",
    about: "Keep something precious, and turn it around",
    ask: "What is the treasured thing?",
    example: "Grandpa's gold watch with a brown strap. His father gave it to him",
    feature: "memories",
    styles: [{ id: null, name: "Build it from what I say" }],
    when: "keeping or showing one real, precious belonging, such as a watch, a toy, a ring or a kettle, with its story and a view to turn around",
  },
];
export const cardOf = (id: string) => cards.find((card) => card.id === id);

/** The look each story theme is told in. */
export const THEME_LIBRARY = { storybook: "book", cinematic: "slides", dream: "dream", retro: "guided", console: "guided" } as const satisfies Record<string, LibraryId>;
