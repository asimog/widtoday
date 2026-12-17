import { z } from "zod/v4";
import { lookShape } from "./looks";

/**
 * Things people make and reuse: a character can be in any story, a world can hold several. Each kind
 * is a row of data here, so adding one needs no new tables, tools or permission checks.
 */
const words = (most: number) => z.string().trim().max(most);
const file = z.uuid().describe("the id of a photo, drawing or recording");
/** Drawn by our own code. The same kind and seed always draw the same picture. */
const art = z.object({ kind: z.string().max(40), seed: z.string().max(80) });
const day = z.iso.date().describe("like 2026-12-16");
const person = z.uuid().describe("the person's id");
/** Steps someone can tick. */
const steps = z.array(z.object({ name: words(160), done: z.boolean().optional() })).max(40);
const photos = z.array(file).max(30);

export const creationKinds = {
  character: {
    feature: "characters",
    plural: "characters",
    about: "someone who can appear in any story, picture or lesson",
    details: z.object({
      look: words(600).optional(),
      personality: words(600).optional(),
      history: words(1500).optional(),
      picture: file.optional(),
      art: art.optional(),
      drawn: lookShape.optional().describe("how they are drawn in stories"),
    }),
  },
  world: {
    feature: "characters",
    plural: "worlds",
    about: "a place stories can share, with its own places, rules and moods",
    details: z.object({
      description: words(1500).optional(),
      places: z.array(z.object({ name: words(80), description: words(400).optional() })).max(30).optional(),
      rules: z.array(words(200)).max(20).optional(),
      mood: words(200).optional(),
      picture: file.optional(),
      art: art.optional(),
    }),
  },
  memory: {
    feature: "memories",
    plural: "memories",
    about: "something someone remembers, in their own words or voice",
    screen: true,
    details: z.object({
      text: words(4000).optional().describe("a few lines written by the person, or by someone helping them"),
      when: words(80).optional().describe("as they say it, such as summer 1974"),
      place: words(120).optional(),
      recording: file.optional().describe("kept exactly as it was recorded"),
      photos: z.array(file).max(30).optional(),
    }),
  },
  object: {
    feature: "memories",
    plural: "treasured_objects",
    about: "a treasured thing, such as a watch, with the story behind it",
    screen: true,
    details: z.object({
      description: words(1500).optional(),
      came_from: words(200).optional(),
      kept_at: words(200).optional().describe("where it is kept"),
      photos: z.array(file).max(30).optional(),
    }),
  },
  relative: {
    feature: "memories",
    plural: "relatives",
    about: "someone in the family who isn't part of this home, such as a grandmother who has died or an aunt far away",
    details: z.object({
      born: words(40).optional().describe("as they say it, such as 1938"),
      died: words(40).optional(),
      note: words(1500).optional(),
      photos: photos.optional(),
    }),
  },
  album: {
    feature: "memories",
    plural: "albums",
    about: "photos gathered together, with captions",
    details: z.object({ photos: z.array(z.object({ file, caption: words(300).optional() })).max(300) }),
  },
  book: {
    feature: "memories",
    plural: "books",
    about: "pages that turn, made from stories, memories, photos or drawings",
    details: z.object({
      cover: art.optional(),
      pages: z
        .array(z.object({ text: words(3000).optional(), picture: file.optional(), from: z.uuid().optional().describe("the thing this page came from") }))
        .max(200),
    }),
  },
  quest: {
    feature: "collections",
    plural: "quests",
    about: "a few activities with one aim and something to keep at the end",
    details: z.object({
      aim: words(300),
      steps: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), name: words(160) })).min(1).max(12),
      reward: words(160).describe("something to keep, such as a sticker or a page in a book"),
    }),
  },

  // Everyday life. These can also be added from a screen.
  dream: {
    feature: "dreams",
    plural: "dreams",
    about: "a hope for one person, a couple or the family. It can stay just a dream",
    screen: true,
    details: z.object({
      why: words(1000).optional(),
      whose: z.array(person).max(20).optional(),
      steps: steps.optional(),
      by: words(80).optional().describe("when, as they say it"),
      cost: z.number().nonnegative().optional(),
      saved: z.number().nonnegative().optional(),
      photos: photos.optional(),
    }),
  },
  career: {
    feature: "careers",
    plural: "careers",
    about: "a path of work or learning: steps, skills, courses and achievements. For a child it is gentle exploring, never pressure",
    spoken: "career track",
    screen: true,
    details: z.object({
      person: person.optional(),
      aim: words(600).optional(),
      steps: steps.optional(),
      skills: z.array(words(80)).max(40).optional(),
      achievements: z.array(z.object({ name: words(160), date: day.optional() })).max(60).optional(),
    }),
  },
  milestone: {
    feature: "milestones",
    plural: "milestones",
    about: "a first, an achievement or a goal for someone or the family",
    screen: true,
    details: z.object({
      person: person.optional(),
      date: day.optional().describe("when it happened. Leave out for a goal still to come"),
      note: words(1000).optional(),
      photos: photos.optional(),
    }),
  },
  project: {
    feature: "projects",
    plural: "projects",
    about: "personal or shared work, such as a kitchen repair",
    screen: true,
    details: z.object({
      aim: words(600).optional(),
      steps: steps.optional(),
      notes: words(4000).optional(),
      cost: z.number().nonnegative().optional(),
      photos: photos.optional(),
      finished: z.boolean().optional(),
    }),
  },
  dependent: {
    feature: "dependents",
    plural: "dependents",
    about: "a child, an older relative or a pet who relies on others: for what, how often, who does it and who can step in",
    screen: true,
    details: z.object({
      person: person.optional().describe("if they are in the household"),
      needs: z
        .array(z.object({ what: words(160), how_often: words(80).optional(), done_by: person.optional(), stand_in: person.optional() }))
        .max(40),
      note: words(1000).optional(),
    }),
  },
  document_record: {
    feature: "documents",
    plural: "document_records",
    about: "where an important paper is, who knows, and when it was last checked. Never what it says",
    spoken: "document",
    sealed: true,
    screen: true,
    details: z.object({
      type: z.enum(["identity", "property", "finance", "insurance", "will", "account", "contact", "instructions", "other"]),
      kept_at: words(200).optional(),
      who_knows: z.array(person).max(20).optional(),
      belongs_to: person.optional(),
      last_checked: day.optional(),
      expires: day.optional(),
      file: file.optional(),
    }),
  },
  contact: {
    feature: "information",
    plural: "contacts",
    about: "someone to call, such as a doctor or a plumber",
    screen: true,
    details: z.object({
      phone: words(40),
      what_for: words(120).optional(),
      emergency: z.number().int().min(1).max(20).optional().describe("their place in the order to call in an emergency"),
    }),
  },
  household_fact: {
    feature: "information",
    plural: "household_facts",
    about: "something the home needs to know, such as the Wi-Fi name",
    spoken: "household fact",
    screen: true,
    details: z.object({ text: words(600) }),
  },
  decision: {
    feature: "information",
    plural: "decisions",
    about: "something the household decided, and why, so nobody has to ask again",
    screen: true,
    details: z.object({
      text: words(600).optional().describe("what was decided"),
      why: words(600).optional(),
      decided_on: day.optional(),
      decided_by: z.array(person).max(20).optional(),
    }),
  },
  responsibility: {
    feature: "information",
    plural: "responsibilities",
    about: "something that keeps the home running: who does it, who can step in, how often and how. The name is the job, such as Paying the rent",
    screen: true,
    details: z.object({
      done_by: person.optional().describe("the id of the person who does it"),
      stand_in: person.optional().describe("the id of who can step in"),
      how_often: words(80).optional(),
      how: words(1500).optional().describe("what someone would need to know to do it"),
    }),
  },
  how_to: {
    feature: "information",
    plural: "how_tos",
    about: "how something at home is done, such as restarting the boiler, step by step",
    spoken: "how-to",
    screen: true,
    details: z.object({ steps: z.array(z.object({ name: words(300) })).min(1).max(30), where: words(200).optional() }),
  },
  about_person: {
    feature: "information",
    plural: "people_cards",
    about: "what someone chose to share about themselves: birthday, interests, blood group, allergies, conditions",
    spoken: "card about someone",
    sealed: true,
    screen: true,
    details: z.object({
      person,
      birthday: day.optional(),
      interests: z.array(words(80)).max(40).optional(),
      blood_group: words(10).optional(),
      allergies: words(400).optional(),
      conditions: words(800).optional(),
      doctor: words(200).optional(),
      hospital: words(200).optional(),
    }),
  },

  // Care
  visit: {
    feature: "appointments",
    plural: "visits",
    about: "a visit to a doctor or similar: what to bring and ask before it, and what was said after",
    sealed: true,
    screen: true,
    details: z.object({
      date: day,
      time: z.iso.time({ precision: -1 }).optional(),
      place: words(160).optional(),
      person: person.optional().describe("who it is for"),
      going_along: person.optional(),
      bring: z.array(words(160)).max(20).optional(),
      questions: z.array(words(300)).max(30).optional(),
      said: words(3000).optional().describe("what the doctor said"),
      changed: words(1000).optional().describe("what changed. A medicine is never changed from here"),
      next_visit: day.optional(),
    }),
  },
  routine: {
    feature: "routines",
    plural: "routines",
    about: "a gentle shape for the day. Steps can be ticked or ignored",
    screen: true,
    details: z.object({ steps: z.array(z.object({ name: words(160), time: z.iso.time({ precision: -1 }).optional() })).min(1).max(30) }),
  },
} as const satisfies Record<
  string,
  {
    feature: string;
    plural: string;
    about: string;
    details: z.ZodObject;
    /** What people call it, when that isn't its kind. */
    spoken?: string;
    /** Kept encrypted, and only its name can be searched. */
    sealed?: boolean;
    /** Can also be added from a screen, not only while the AI is making something. */
    screen?: boolean;
  }
>;

/** What people call one of these. */
export const spokenName = (kind: CreationKind) =>
  kind === "object" ? "treasured object" : ((creationKinds[kind] as { spoken?: string }).spoken ?? kind);
export const isSealed = (kind: CreationKind) => Boolean((creationKinds[kind] as { sealed?: boolean }).sealed);
export const addedFromScreen = (kind: CreationKind) => Boolean((creationKinds[kind] as { screen?: boolean }).screen);

export type CreationKind = keyof typeof creationKinds;
export type Details<Kind extends CreationKind = CreationKind> = z.infer<(typeof creationKinds)[Kind]["details"]>;
export const KINDS = Object.keys(creationKinds) as CreationKind[];
