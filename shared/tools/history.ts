import { z } from "zod/v4";
import { defineTool, saved } from "./define";

/* The family's history, what two people share, and the shelf everyone shares. */

const who = z
  .union([z.uuid(), z.literal("")])
  .nullish()
  .transform((value) => value || null);
const relation = z.enum(["parent", "child", "partner"]);

export const familyTreeTool = defineTool({
  name: "family_tree",
  description:
    "Everyone in the family and how they are related: people at home, and relatives who live elsewhere or have died. " +
    "`parents` and `partners` hold ids of other rows. Give the rows' lists straight to FamilyTree.",
  feature: "memories",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(), name: z.string(), dates: z.string().describe("such as 1938 to 2016"), note: z.string(),
        at_home: z.boolean(), parents: z.array(z.string()), partners: z.array(z.string()),
      }),
    ),
  }),
});

export const familyTimelineTool = defineTool({
  name: "family_timeline",
  description:
    "The family's history this person may see, oldest first: memories, milestones, dates and treasured things. " +
    "`when` is in words and `year` is 0 when nobody knows. `photo` and `recording` are file ids, or blank. " +
    "Pass person to see one person's life.",
  feature: "memories",
  kind: "read",
  usedBy: "screen",
  input: z.object({ person: who.describe("a person's or a relative's id; blank for everyone") }),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(), kind: z.enum(["memory", "milestone", "date", "treasure", "birth"]), title: z.string(), text: z.string(),
        when: z.string(), year: z.number(), who: z.string(), photo: z.string(), recording: z.string(),
      }),
    ),
  }),
});

export const addRelativeTool = defineTool({
  name: "add_relative",
  description:
    "Add someone to the family tree who isn't part of this home. `relation` is what they are to the person in `of`, " +
    "such as the parent of Grandad.",
  feature: "memories",
  kind: "save",
  usedBy: "screen",
  input: z.object({
    name: z.string().max(120), born: z.string().max(40).nullish(), died: z.string().max(40).nullish(), note: z.string().max(1500).nullish(),
    relation, of: z.uuid().describe("a row's id from family_tree"),
  }),
  output: saved,
});

export const relatePeopleTool = defineTool({
  name: "relate_people",
  description: "Say how two people already in the family tree are related. `person` is the parent, child or partner of `of`.",
  feature: "memories",
  kind: "save",
  usedBy: "screen",
  input: z.object({ person: z.uuid(), relation, of: z.uuid() }),
  output: z.object({ id: z.uuid() }),
});

export const recordFamilyTool = defineTool({
  name: "record_family",
  description:
    "Keep how the family is related, and any relatives who aren't part of this home, only from what the request says. " +
    "Use names exactly as the family uses them. A relative is made the first time a name is used that isn't someone at home.",
  feature: "memories",
  kind: "save",
  usedBy: "agent",
  input: z.object({
    relatives: z
      .array(z.object({ name: z.string().min(1).max(120), born: z.string().max(40).optional(), died: z.string().max(40).optional(), note: z.string().max(1500).optional() }))
      .max(30)
      .optional(),
    relations: z.array(z.object({ name: z.string().max(120), is: relation, of: z.string().max(120).describe("a name") })).max(60),
  }),
  output: z.object({ people: z.array(z.object({ id: z.uuid(), name: z.string() })) }),
});

export const sharedWithPersonTool = defineTool({
  name: "shared_with_person",
  description:
    "Everything the person looking and one other person share with each other, newest first. `kind` is photo, voice, memory, " +
    "visit, story, module, app, list, event or similar. Filter by kind to lay them out, such as photos in a PhotoAlbum. " +
    "Nothing is here that only one of them may see.",
  feature: "family",
  kind: "read",
  usedBy: "screen",
  input: z.object({ person: z.uuid() }),
  output: z.object({
    rows: z.array(z.object({ id: z.uuid(), kind: z.string(), title: z.string(), by: z.string(), day: z.string(), opens: z.boolean().describe("true if it can go on a Shelf") })),
  }),
});

export const messagesWithTool = defineTool({
  name: "messages_with",
  description: "The last few messages between the person looking and one other person, oldest first. Only the two of them can ever load this.",
  feature: "family",
  kind: "read",
  usedBy: "screen",
  input: z.object({ person: z.uuid() }),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), by: z.string(), mine: z.boolean(), text: z.string() })) }),
});

export const familyStorybookTool = defineTool({
  name: "family_storybook",
  description: "The Family Storybook: the stories and creations the family put on its shared shelf. Show it with Shelf.",
  feature: "family",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), kind: z.string(), title: z.string(), by: z.string() })) }),
});

export const myThingsTool = defineTool({
  name: "my_things",
  description: "Apps, discoveries, lessons, creations and treasured memories this person made or was given, newest first. Show them with Shelf.",
  feature: "household",
  kind: "read",
  usedBy: "screen",
  input: z.object({ kind: z.enum(["app", "discover", "learn", "make", "memory"]).optional() }),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), kind: z.string(), title: z.string() })) }),
});

export const householdKnowsTool = defineTool({
  name: "household_knows",
  description:
    "What keeps the home running, gathered from everywhere it is kept: who does what and who can step in, how things are done, what was decided, good things to know, where papers are, who to call and what is planned. " +
    "`section` is responsibility, how_to, decision, fact, paper, contact or plan. `gap` says what only one person knows or can do, and is empty otherwise. `person` is who does it, by name.",
  feature: "information",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({ rows: z.array(z.object({ section: z.string(), id: z.string(), name: z.string(), detail: z.string(), person: z.string(), gap: z.string() })) }),
});

export const listDutiesTool = defineTool({
  name: "list_duties",
  description: "Everything someone does for the home: care, pets, chores, jobs and bills, with who does it and who could step in, all by name. `next` is when it is next due, in words. `stand_in` is empty when nobody could.",
  feature: "information",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({ rows: z.array(z.object({ id: z.string(), kind: z.string(), what: z.string(), for_whom: z.string(), done_by: z.string(), stand_in: z.string(), how_often: z.string(), next: z.string() })) }),
});
