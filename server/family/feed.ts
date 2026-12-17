import { and, asc, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { announce } from "@/server/platform/live";
import { createThing, EVERYONE, guarded, hasAccess, letSee, sharedWith, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { things } from "@/server/permissions/things";
import { titlesOf } from "@/server/search/entries";
import type { FeedPost } from "@/shared/family";
import { dayInWords, todayIn } from "@/shared/days";
import { openChat } from "./chats";
import { ballots, comments, posts, reactions, votes } from "./tables";

const feature = "family";
const seen = async (input: { post: string }) => ({ id: input.post, access: "see" as const });

/** Shares something with everyone, or with the people chosen. Nothing is ever posted by itself. */
export const makePost = guarded(
  {
    name: "make_post",
    feature,
    kind: "save",
    begins: { what: () => "share something on the family page", affects: (input: { text?: string | null; about?: string | null; people?: string[] }) => input.people ?? [EVERYONE] },
  },
  async (context, input) => {
    const { db, person } = context;
    const text = input.text?.trim() || null;
    if (!text && !input.about) throw new NotValid("Write something, or choose something to share.");
    if (text && text.length > limits().messageCharacters) throw new NotValid("That's too long for one post.");
    if (input.about && !(await hasAccess(db, person, input.about, "see"))) throw new NotFound();
    const shareWith: Share[] = (input.people ?? [EVERYONE]).map((each) => ({ person: each, can: "see" }));
    const id = await createThing(context, "post", shareWith);
    if (input.about) await letSee(context, input.about, input.people ?? EVERYONE);
    await db.insert(posts).values({ id, text, aboutId: input.about });
    announce(person.household.id, "shared");
    return { id };
  },
);

/** What the family chose to share, newest first. If someone may no longer see the thing, the post doesn't show it. */
export const feed = guarded({ name: "see_feed", feature, kind: "read" }, async (context, { before }: { before?: string }) => {
  const { db, person, mayUse } = context;
  const found = await db
    .select({ post: posts, owner: things.ownerId })
    .from(posts)
    .innerJoin(things, eq(things.id, posts.id))
    .where(and(mayUse(posts.id, "see"), before ? lt(posts.at, new Date(before)) : undefined))
    .orderBy(desc(posts.at))
    .limit(limits().itemsPerPage + 1);
  const shown = found.slice(0, limits().itemsPerPage);
  if (!shown.length) return { posts: [] as FeedPost[], more: false };
  const ids = shown.map((each) => each.post.id);
  const [liked, said] = await Promise.all([
    db.select().from(reactions).where(inArray(reactions.postId, ids)),
    db.select().from(comments).where(and(inArray(comments.postId, ids), isNull(comments.removedAt))).orderBy(asc(comments.at)),
  ]);
  const names = await namesOf(db, [...shown.map((each) => each.owner), ...liked.map((each) => each.personId), ...said.map((each) => each.by)]);
  const about = await titlesOf(context, shown.flatMap((each) => each.post.aboutId ?? []));
  return {
    more: found.length > limits().itemsPerPage,
    posts: shown.map(({ post, owner }): FeedPost => ({
      id: post.id,
      by: names.get(owner) ?? "",
      mine: owner === person.id,
      text: post.text ?? "",
      about: post.aboutId ? (about.get(post.aboutId) ?? { id: null, kind: "gone", title: "" }) : null,
      at: post.at.toISOString(),
      reactions: liked.filter((each) => each.postId === post.id).map((each) => ({ emoji: each.emoji, by: names.get(each.personId) ?? "", mine: each.personId === person.id })),
      comments: said
        .filter((each) => each.postId === post.id)
        .map((each) => ({ id: each.id, by: names.get(each.by) ?? "", mine: each.by === person.id, text: each.text ?? "", recording: each.recording, at: each.at.toISOString() })),
    })),
  };
});

/** One reaction for each person. The same one again takes it away. */
export const react = guarded(
  { name: "react", feature, kind: "save", touches: (input: { post: string; emoji: string }) => seen(input) },
  async ({ db, person }, { post, emoji }) => {
    const mine = and(eq(reactions.postId, post), eq(reactions.personId, person.id));
    const [before] = await db.select().from(reactions).where(mine);
    if (before?.emoji === emoji) await db.delete(reactions).where(mine);
    else await db.insert(reactions).values({ postId: post, personId: person.id, emoji }).onConflictDoUpdate({ target: [reactions.postId, reactions.personId], set: { emoji } });
    announce(person.household.id, "shared");
    return { id: post };
  },
);

/** Everyone a post reaches, with whoever wrote it. */
async function audience({ db, person }: Context, post: string) {
  const [thing] = await db.select().from(things).where(eq(things.id, post));
  return [thing!.ownerId, ...(await sharedWith({ db, person: { ...person, id: thing!.ownerId } }, post))];
}

export const addComment = guarded(
  { name: "add_comment", feature, kind: "save", touches: (input: { post: string; text?: string | null; recording?: string | null }) => seen(input) },
  async (context, { post, text, recording }) => {
    const words = text?.trim() || null;
    if (!words && !recording) throw new NotValid("Write something first.");
    if (recording) {
      if (!(await hasAccess(context.db, context.person, recording, "own"))) throw new NotFound();
      await letSee(context, recording, await audience(context, post));
    }
    const [added] = await context.db.insert(comments).values({ postId: post, by: context.person.id, text: words, recording }).returning({ id: comments.id });
    announce(context.person.household.id, "shared");
    return added!;
  },
);

export const removeComment = guarded({ name: "remove_comment", feature, kind: "save" }, async ({ db, person }, { id }: { id: string }) => {
  const [gone] = await db
    .update(comments)
    .set({ removedAt: new Date() })
    .where(and(eq(comments.id, id), eq(comments.by, person.id)))
    .returning({ id: comments.id });
  if (!gone) throw new NotFound();
  return gone;
});

/* Votes */

export const makeVote = guarded(
  { name: "create_vote", feature, kind: "save", begins: { what: (input: { question: string; options: string[]; share_with?: Share[] }) => `ask everyone "${input.question}"` } },
  async (context, input) => {
    const question = input.question.trim();
    const options = [...new Set(input.options.map((each) => each.trim()).filter(Boolean))];
    if (!question || options.length < 2) throw new NotValid("A vote needs a question and at least two choices.");
    const id = await createThing(context, "vote", input.share_with);
    await context.db.insert(votes).values({ id, question, options });
    return { id };
  },
);

/** Each choice with how many chose it and who. Nobody's choice is hidden from the others. */
export const seeVote = guarded(
  { name: "see_vote", feature, kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async ({ db, person }, { id }) => {
    const [vote] = await db.select().from(votes).where(eq(votes.id, id));
    if (!vote) throw new NotFound();
    const cast = await db.select().from(ballots).where(eq(ballots.voteId, id));
    const names = await namesOf(db, cast.map((each) => each.personId));
    return {
      question: vote.question,
      closed: vote.closedAt !== null,
      rows: vote.options.map((name) => {
        const chose = cast.filter((each) => each.option === name);
        return { name, count: chose.length, who: chose.map((each) => names.get(each.personId) ?? "").join(", "), mine: chose.some((each) => each.personId === person.id) };
      }),
    };
  },
);

export const castVote = guarded(
  { name: "cast_vote", feature, kind: "save", touches: async (input: { id: string; option: string }) => ({ id: input.id, access: "see" }) },
  async ({ db, person }, { id, option }) => {
    const [vote] = await db.select().from(votes).where(eq(votes.id, id));
    if (!vote?.options.includes(option)) throw new NotFound();
    if (vote.closedAt) throw new NotValid("This vote has finished.");
    await db.insert(ballots).values({ voteId: id, personId: person.id, option }).onConflictDoUpdate({ target: [ballots.voteId, ballots.personId], set: { option } });
    announce(person.household.id, "shared");
    return { id };
  },
);

export const closeVote = guarded(
  { name: "close_vote", feature, kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "own" }) },
  async ({ db }, { id }) => {
    await db.update(votes).set({ closedAt: new Date() }).where(eq(votes.id, id));
    return { id };
  },
);

/** Everything two people share with each other by name, newest first: the page for one person. */
export const sharedBetween = guarded({ name: "see_shared_between", feature, kind: "read" }, async (context, { person: other }: { person: string }) => {
  const { db, person } = context;
  if (!(await householdPeople(db, person.household.id)).some((each) => each.id === other)) throw new NotFound();
  const mine = await db
    .select({ id: things.id, kind: things.kind, owner: things.ownerId, at: things.createdAt })
    .from(things)
    .where(and(eq(things.householdId, person.household.id), inArray(things.ownerId, [person.id, other]), isNull(things.deletedAt)))
    .orderBy(desc(things.createdAt))
    .limit(limits().rowsPerQuery);
  const both = [];
  for (const each of mine) {
    // Who is in the family, and how each person is drawn, belong to everyone and say nothing about these two.
    if (["post", "reminder", "page", "character", "relative"].includes(each.kind)) continue;
    const theirs = { ...person, id: each.owner === person.id ? other : person.id };
    if (await hasAccess(db, theirs, each.id, "see")) both.push(each);
    if (both.length >= limits().itemsPerPage) break;
  }
  const titles = await titlesOf(context, both.map((each) => each.id));
  const names = await namesOf(db, [person.id, other]);
  const today = todayIn(person.household.timeZone);
  const on = new Intl.DateTimeFormat("en-CA", { timeZone: person.household.timeZone });
  return both.flatMap((each) => {
    const found = titles.get(each.id);
    return found ? [{ ...found, by: names.get(each.owner) ?? "", day: dayInWords(on.format(each.at), today), opens: OPENS.includes(found.kind) }] : [];
  });
});

/** What has a page of its own to open. */
export const OPENS = ["story", "module", "app"];

/** The last few messages between two people, for the page they share. */
export const messagesWith = guarded({ name: "see_messages_with", feature, kind: "read" }, async (context, { person }: { person: string }) => {
  const { messages } = await openChat.inside(context, { chat: { person } });
  return messages.slice(-4).map((each) => ({ id: each.id, by: each.fromWidToday ? "WidToday" : each.by, mine: each.mine, text: each.text || (each.about ? `${each.about.kind === "voice" ? "A voice note" : each.about.title || `A ${each.about.kind}`}` : "") }));
});
