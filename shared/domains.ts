import type { Capability } from "@/components/registry";

/**
 * What the AI knows about each subject a request can be about: groceries, chores, money, medicines.
 * A subject has the same id as the feature that turns it on or off for someone (config/features.ts),
 * but this file is about how its screens are made, and that one about who may use them.
 *
 * - about: when the AI should use it, in a few words. The request sort reads it.
 * - capabilities: general behaviours its screens need, beyond the core every screen has.
 * - pieces: components made for this subject only, such as Chore for tasks.
 * - notes: what the AI should know when it writes for it, one line each. They go into the prompt.
 * - safety: rules for its records wherever they are shown. They go into the prompt, and the tools and
 *   the checker enforce them.
 */
export type Domain = { about: string; capabilities?: Capability[]; pieces?: string[]; notes?: string[]; safety?: string[] };

const SECRET = "Never show a code, a password, a number that opens something, or what a paper says.";

export const domains: Record<string, Domain> = {
  modules: { about: "any module or app", capabilities: ["records", "charts", "time"] },
  stories: { about: "told and playable stories", capabilities: ["starting"] },
  characters: { about: "characters, worlds and places to reuse in stories and pictures" },
  science: { about: "molecules, planets and how things work, with trusted facts" },
  learning: { about: "being taught a subject step by step by a tutor who asks questions and gives things to try" },
  studio: { about: "scrapbooks, greeting cards and drawings" },
  memories: {
    about: "memories, recordings, photos, albums, family recipes, the family tree and the family's history",
    capabilities: ["media", "history", "people"],
    pieces: ["Recipe"],
    notes: ["Someone's own words are shown as they said them, with Quote. Never rewrite them.", "A family recipe is a Recipe, in the words it was given.", "Several photos at once are a Gallery, laid out rows, grid or masonry; one photo is a Photo.", "A Recipe with a photo or steps is a card; with neither it stays a quiet row."],
    safety: ["Never say who a treasured thing goes to outside the private planner."],
  },
  collections: { about: "things someone has made, found or finished", capabilities: ["starting", "records"] },

  lists: { about: "groceries, packing and other simple lists people tick", capabilities: ["records"], notes: ["Only ticked: CheckItem, one for each row with @Each."] },
  trackers: { about: "recording something again and again over time", capabilities: ["records", "charts"] },
  tasks: {
    about: "jobs someone does, given to people, with days and repeats",
    capabilities: ["records", "people", "time"],
    pieces: ["Chore"],
    notes: ["Each job is a Chore, one for each row with @Each, ticked with a Mutation.", "A duty shows who does it and who could step in with Cover."],
  },
  events: { about: "events, birthdays and dates", capabilities: ["time", "people", "records"], pieces: ["DateTile"], notes: ["Each day is a DateTile from the row's date, soonest first.", "Dates a request names are saved with the tool that makes events, and the screen loads them with list_events. Give a TextBox for the name, a DatePicker and a Button to add another."] },
  expenses: {
    about: "income, bills, spending, savings and who owes whom",
    capabilities: ["records", "charts"],
    pieces: ["Bill", "Goal"],
    notes: ["Each amount is a Bill with @Money(row.amount). A total is @Sum of the rows, never a number you work out.", "Saving towards something is a Goal."],
  },
  reminders: { about: "being reminded of something at a time, once or repeating", capabilities: ["time", "records"], pieces: ["DateTile"] },
  dreams: { about: "hopes for one person, a couple or the family", capabilities: ["charts", "records", "people"], pieces: ["Goal"], notes: ["How far along a hope is goes in a Goal."] },
  careers: { about: "paths of work or learning, with steps and achievements", capabilities: ["charts", "records"], pieces: ["Goal"] },
  milestones: { about: "firsts, achievements and goals", capabilities: ["charts", "media", "records"], pieces: ["Goal"] },
  projects: { about: "personal or shared work, with steps, notes and costs", capabilities: ["records", "charts"], pieces: ["Goal", "Chore"] },
  dependents: {
    about: "who relies on whom, for what, and who can step in",
    capabilities: ["people", "time", "records"],
    pieces: ["Chore"],
    notes: ["Always say who can step in, with Cover. An empty place says Nobody."],
  },
  documents: {
    about: "where important papers are and who knows",
    capabilities: ["records", "people"],
    pieces: ["Paper"],
    notes: ["Each paper is a Paper: where it is kept and who knows, never what it says."],
    safety: [SECRET],
  },
  information: {
    about: "contacts, household facts, cards about people, who is responsible for what and who can step in, how things at home are done, and what was decided and why",
    capabilities: ["people", "records"],
    pieces: ["Contact", "Paper"],
    notes: ["Someone to call is a Contact.", "A person with their facts or tags is a PersonCard; give their role in words and keep it one card.", "A how-to's steps go in Lines with numbered true."],
    safety: [SECRET],
  },

  family: {
    about: "private chats, groups, votes, the family feed, what two people share, and the family storybook",
    capabilities: ["people", "deciding", "sharing", "media", "history", "starting", "simple"],
    notes: ["Someone in the family is a PersonCard, never a Card built from a Heading and Facts.", "Several photos at once are a Gallery; one photo is a Photo."],
  },

  medicines: {
    about: "what to take and when, as it was recorded",
    capabilities: ["simple", "records", "time"],
    pieces: ["Dose"],
    notes: ["Each dose today is a Dose from doses_today. Show a dose only as it was recorded, from the row."],
    safety: ["Never suggest a dose. A medicine shows only what was recorded."],
  },
  appointments: { about: "what to bring and ask before a visit, and what was said after", capabilities: ["simple", "records", "time", "people"], pieces: ["DateTile", "Contact"], notes: ["What to bring and what to ask go in Lines."] },
  routines: { about: "a gentle shape for the day", capabilities: ["simple", "records"] },
  checkins: { about: "a simple how are you today", capabilities: ["checkins", "simple", "people"] },

  weather: {
    about: "the weather where the family lives",
    capabilities: ["time"],
    pieces: ["WeatherCard"],
    notes: [
      "The weather is for a place the request names, never where the device is. Never guess a temperature or a forecast.",
      'Load it once with Query("weather", {place: "Pune"}, {place: "", now: null, rows: []}), then show WeatherCard(data.place, data.now, data.rows).',
      "A weather screen also needs one thing to press, such as a Button that asks for another place. WeatherCard itself is not an action.",
      "Without a place in the request, show one TextBox for the place and a Button that asks, rather than guessing.",
    ],
  },

  planning: { about: "what the family would need if one of the couple couldn't be there" },
  web: { about: "finding facts and pictures on the web", capabilities: ["records", "media"] },
};

const of = (ids: Iterable<string>) => [...ids].flatMap((id) => (domains[id] ? [domains[id]] : []));
/** The general behaviours some subjects need together. */
export const capabilitiesOf = (ids: Iterable<string>) => new Set(of(ids).flatMap((each) => each.capabilities ?? []));
/** The pieces made for some subjects. */
export const piecesOf = (ids: Iterable<string>) => new Set(of(ids).flatMap((each) => each.pieces ?? []));
/** What the AI must know and keep to when it writes about these subjects, one line each. */
export const rulesOf = (ids: Iterable<string>) => [...new Set(of(ids).flatMap((each) => [...(each.notes ?? []), ...(each.safety ?? [])]))];
