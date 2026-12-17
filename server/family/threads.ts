import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { featuresFor, guarded, hasAccess, letSee, whoMaySee, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { reachOf, type Share } from "@/server/permissions/sharing";
import { householdPeople, namesOf } from "@/server/people";
import { announce } from "@/server/platform/live";
import { openApp, shareThing, viewsOf } from "@/server/programs";
import { creationActions } from "@/server/records/creations";
import { myStories } from "@/server/records/stories";
import { titlesOf } from "@/server/search/entries";
import { withoutCall, type KeepAs, type Reply, type Shown, type Thread, type ThreadMessage } from "@/shared/chat";
import { chatFor, handOn, inChat } from "./chats";
import { conversations, members, messages } from "./tables";

/** The assistant is always there, so its chats don't depend on messages between people being on. */
const feature = "household";
type Conversation = typeof conversations.$inferSelect;

async function only({ db, person }: Context, pair: string, made: Pick<Conversation, "kind"> & Partial<Conversation>, who: string[]) {
  const [found] = await db.select().from(conversations).where(eq(conversations.pair, pair));
  const chat = found ?? (await db
    .insert(conversations)
    .values({ householdId: person.household.id, pair, madeBy: person.id, ...made })
    // Two windows may begin it at once. The second finds the first one's.
    .onConflictDoUpdate({ target: conversations.pair, set: { pair } })
    .returning())[0]!;
  await db.insert(members).values(who.map((personId) => ({ conversationId: chat.id, personId }))).onConflictDoNothing();
  return chat;
}

/** The two chats that are always there: the household's, and this person's own with WidToday. */
async function alwaysThere(context: Context) {
  const { db, person } = context;
  await only(context, `mine ${person.id}`, { kind: "mine" }, [person.id]);
  const together = (await featuresFor(db, person)).find((each) => each.id === "family");
  if (together && together.answer !== "off") {
    await only(context, `home ${person.household.id}`, { kind: "home" }, (await householdPeople(db, person.household.id)).map((each) => each.id));
  }
  return Boolean(together && together.answer !== "off");
}

const ORDER: Record<string, number> = { home: 0, mine: 1 };

async function threadOf(context: Context, chat: Conversation, isNew: boolean): Promise<Thread | null> {
  const { db, person } = context;
  const ids = await inChat(context, chat.id);
  const names = await namesOf(db, ids);
  const people = ids.map((id) => ({ id, name: names.get(id) ?? "" }));
  const others = people.filter((each) => each.id !== person.id);
  const about = chat.aboutId ? (await titlesOf(context, [chat.aboutId])).get(chat.aboutId) : null;
  if (chat.aboutId && !about) return null;
  const own = chat.madeBy === person.id;
  return {
    id: chat.id,
    kind: chat.kind,
    title: chat.kind === "home" ? "Our household" : chat.kind === "mine" ? "You and WidToday" : about ? about.title : chat.kind === "two" ? (others[0]?.name ?? "") : (chat.name ?? "New chat"),
    people,
    isNew,
    about: about ? { id: about.id, kind: about.kind } : null,
    always: chat.kind === "mine" || chat.kind === "thing" || (chat.kind === "chat" && !others.length),
    mayAdd: person.role !== "child" && own && (chat.kind === "chat" || chat.kind === "group"),
    mayRename: own && (chat.kind === "chat" || chat.kind === "group"),
    mayClose: chat.kind !== "home" && chat.kind !== "mine" && chat.kind !== "two",
  };
}

/** Every chat this person is in: the two that are always there, then the newest. */
export const myThreads = guarded({ name: "see_threads", feature, kind: "save" }, async (context): Promise<Thread[]> => {
  const { db, person } = context;
  const together = await alwaysThere(context);
  const last = db
    .select({
      id: messages.conversationId,
      at: sql<Date>`max(${messages.at})`.mapWith(messages.at).as("last_at"),
      others: sql<Date | null>`max(${messages.at}) filter (where ${messages.by} <> ${person.id})`.mapWith(messages.at).as("others_at"),
    })
    .from(messages)
    .where(isNull(messages.removedAt))
    .groupBy(messages.conversationId)
    .as("last");
  const mine = await db
    .select({ chat: conversations, member: members, at: last.at, others: last.others })
    .from(members)
    .innerJoin(conversations, eq(conversations.id, members.conversationId))
    .leftJoin(last, eq(last.id, conversations.id))
    .where(and(eq(members.personId, person.id), isNull(members.leftAt), eq(conversations.householdId, person.household.id), together ? undefined : inArray(conversations.kind, ["mine", "chat", "thing"])))
    .orderBy(desc(sql`coalesce(${last.at}, ${conversations.createdAt})`))
    .limit(limits().threadsShown);
  const found = await Promise.all(mine.map(({ chat, member, others }) => threadOf(context, chat, Boolean(others && others > (member.readAt ?? member.joinedAt)))));
  return found.filter((each) => each !== null).sort((a, b) => (ORDER[a.kind] ?? 2) - (ORDER[b.kind] ?? 2));
});

/** Starts another chat of their own. Its name is what they first said. */
export const startThread = guarded({ name: "start_thread", feature, kind: "save" }, async (context, { title }: { title: string }) => {
  const { db, person } = context;
  const name = withoutCall(title).slice(0, 80) || "New chat";
  const [chat] = await db.insert(conversations).values({ householdId: person.household.id, kind: "chat", name, madeBy: person.id }).returning();
  await db.insert(members).values({ conversationId: chat!.id, personId: person.id });
  return (await threadOf(context, chat!, false))!;
});

/** The chat of a screen, an app or a story. Opening it is what puts someone in it. */
export const threadAbout = guarded(
  { name: "open_thing_thread", feature, kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async (context, { id }) => {
    const about = (await titlesOf(context, [id])).get(id);
    if (!about || !["module", "app", "story"].includes(about.kind)) throw new NotFound();
    const chat = await only(context, `thing ${id}`, { kind: "thing", aboutId: id }, [context.person.id]);
    await context.db.update(members).set({ leftAt: null }).where(and(eq(members.conversationId, chat.id), eq(members.personId, context.person.id)));
    return { id: chat.id };
  },
);

/** The chat with one other person, made if they haven't written yet. */
export const threadWith = guarded({ name: "open_person_thread", feature: "family", kind: "save" }, async (context, { person: other }: { person: string }) => {
  const { db, person } = context;
  if (other === person.id || !(await householdPeople(db, person.household.id)).some((each) => each.id === other)) throw new NotFound();
  return { id: (await only(context, [person.id, other].sort().join(" "), { kind: "two" }, [person.id, other])).id };
});

async function open(context: Context, id: string) {
  const found = await chatFor(context, { thread: id });
  if (!found) throw new NotFound();
  return found;
}

/** What each thing in a chat looks like now. It is always the thing itself, never a copy. */
async function shownIn(context: Context, ids: string[]): Promise<Map<string, Shown>> {
  const { db, person } = context;
  const titles = await titlesOf(context, ids);
  const of = (kind: string) => [...titles.values()].filter((each) => each.kind === kind).map((each) => each.id);
  const modules = new Map((await viewsOf(context, of("module"))).map((each) => [each.id, each]));
  const wanted = of("story");
  const stories = new Map(wanted.length ? (await myStories.inside(context, { ids: wanted })).map((each) => [each.id, each]) : []);
  const shown = new Map<string, Shown>();
  for (const id of new Set(ids)) {
    const each = titles.get(id);
    const screen = modules.get(id);
    const story = stories.get(id);
    if (screen) shown.set(id, { kind: "screen", module: screen });
    else if (story) shown.set(id, { kind: "story", id, title: story.title, theme: story.theme, playable: story.kind === "playable", cover: story.cover });
    else if (each?.kind === "app") {
      const app = await openApp.inside(context, { id });
      shown.set(id, { kind: "app", id, title: app.title, icon: app.icon, version: app.version });
    } else if (each && ["photo", "drawing"].includes(each.kind)) shown.set(id, { kind: "photo", id, title: each.title });
    else if (each?.kind === "voice") shown.set(id, { kind: "voice", id, title: each.title });
    // A screen or a story kept from a child is the same as one that isn't there.
    else if (each && !["module", "story"].includes(each.kind) && (await hasAccess(db, person, id, "see"))) shown.set(id, { kind: "other", title: each.title || each.kind });
    else shown.set(id, { kind: "gone" });
  }
  return shown;
}

/** A chat's messages, oldest first, with what is in them as it is now. */
export const openThread = guarded({ name: "open_thread", feature, kind: "read" }, async (context, { id }: { id: string }) => {
  const { db, person } = context;
  const { chat, member } = await open(context, id);
  const rows = (
    await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, id), isNull(messages.removedAt), sql`${messages.at} >= ${member.joinedAt.toISOString()}::timestamptz`))
      .orderBy(desc(messages.at))
      .limit(limits().threadMessages)
  ).reverse();
  const names = await namesOf(db, [...new Set(rows.map((each) => each.by))]);
  const shown = await shownIn(context, [...rows.flatMap((each) => each.thingId ?? []), ...(chat.aboutId ? [chat.aboutId] : [])]);
  const said: ThreadMessage[] = rows.map((each) => ({
    id: each.id, by: names.get(each.by) ?? "", byId: each.by, mine: each.by === person.id, fromWidToday: each.fromWidToday, text: each.text ?? "",
    shown: each.thingId ? (shown.get(each.thingId) ?? { kind: "gone" }) : null, reply: each.reply, at: each.at.toISOString(),
  }));
  // The thing itself is always in its own chat.
  if (chat.aboutId && !said.some((each) => each.fromWidToday && rows.find((row) => row.id === each.id)?.thingId === chat.aboutId)) {
    said.unshift({ id: chat.aboutId, by: "", byId: "", mine: false, fromWidToday: true, text: "", shown: shown.get(chat.aboutId)!, reply: null, at: chat.createdAt.toISOString() });
  }
  return { thread: (await threadOf(context, chat, false))!, messages: said };
});

/** What one thing looks like in a chat, for an answer that has just been made. */
export const showThing = guarded({ name: "show_thing", feature, kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) }, async (context, { id }) => (await shownIn(context, [id])).get(id)!);

type Saying = { thread: string; text?: string | null; thing?: string | null };

/** Something a person says in a chat. A photo or a screen they send can then be seen by those in it. */
export const sayIn = guarded({ name: "say_in_thread", feature, kind: "save" }, async (context, { thread, text, thing }: Saying) => {
  const { db, person } = context;
  const { chat } = await open(context, thread);
  const words = text?.trim() || null;
  if (!words && !thing) throw new NotValid("Write something first.");
  if (words && words.length > limits().messageCharacters) throw new NotValid("That's too long for one message. Send it in parts.");
  if (thing) {
    if (!(await hasAccess(db, person, thing, "see"))) throw new NotFound();
    if (chat.kind === "home") await letSee(context, thing, "everyone");
    else await letSee(context, thing, await inChat(context, thread));
  }
  const [sent] = await db.insert(messages).values({ conversationId: thread, by: person.id, text: words, thingId: thing }).returning({ id: messages.id });
  if (chat.kind === "chat" && words && (!chat.name || chat.name === "New chat")) await db.update(conversations).set({ name: withoutCall(words).slice(0, 80) }).where(eq(conversations.id, thread));
  await db.update(members).set({ readAt: new Date() }).where(and(eq(members.conversationId, thread), eq(members.personId, person.id)));
  announce(person.household.id, "chats");
  return sent!;
});

/** WidToday's answer, kept in the chat it was asked in. Everyone there may use what it made. */
export const answerIn = guarded(
  { name: "answer_in_thread", feature, kind: "save" },
  async (context, { thread, text, thing, reply }: Saying & { reply?: Reply | null }) => {
    const { db, person } = context;
    const { chat } = await open(context, thread);
    if (thing && (await hasAccess(db, person, thing, "own"))) {
      const now = await reachOf(context, thing);
      const others = (await inChat(context, thread)).filter((each) => each !== person.id);
      const missing: Share[] = now.everyone ? [] : others.filter((each) => !now.people.some((one) => one.person === each)).map((each) => ({ person: each, can: "add" }));
      const everyone = chat.kind === "home" ? (now.everyone ?? "add") : now.everyone;
      // It only ever lets people in, so what its maker chose before stays.
      if (missing.length || everyone !== now.everyone) await shareThing.inside(context, { id: thing, people: [...now.people, ...(everyone ? [] : missing)], everyone });
    }
    const [sent] = await db.insert(messages).values({ conversationId: thread, by: person.id, fromWidToday: true, text, thingId: thing, reply }).returning({ id: messages.id });
    // Their own answer isn't news to them.
    await db.update(members).set({ readAt: new Date() }).where(and(eq(members.conversationId, thread), eq(members.personId, person.id)));
    announce(person.household.id, "chats");
    return sent!;
  },
);

/** What was said just before, so "make it bigger" means the thing above. Only for chats where WidToday answers everything. */
export const saidBefore = guarded({ name: "see_said_before", feature, kind: "read" }, async (context, { thread }: { thread: string }) => {
  const { db } = context;
  const { chat, member } = await open(context, thread);
  const about = await threadOf(context, chat, false);
  if (!about?.always) return { about, said: [], stage: null };
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, thread), isNull(messages.removedAt), isNull(messages.reply), sql`${messages.at} >= ${member.joinedAt.toISOString()}::timestamptz`))
    .orderBy(desc(messages.at))
    .limit(limits().messagesRemembered);
  const titles = await titlesOf(context, rows.flatMap((each) => each.thingId ?? []));
  const names = await namesOf(db, [...new Set(rows.map((each) => each.by))]);
  // A chat with WidToday shows one thing. What someone writes is about that, until it clearly isn't.
  const [last] = chat.aboutId ? [] : await db
    .select({ thing: messages.thingId })
    .from(messages)
    .where(and(eq(messages.conversationId, thread), eq(messages.fromWidToday, true), isNull(messages.removedAt), isNotNull(messages.thingId), sql`${messages.at} >= ${member.joinedAt.toISOString()}::timestamptz`))
    .orderBy(desc(messages.at))
    .limit(1);
  const showing = about.about ?? (last?.thing ? (await titlesOf(context, [last.thing])).get(last.thing) : null);
  const stage = showing && ["module", "app", "story"].includes(showing.kind) ? { id: showing.id, kind: showing.kind, title: "title" in showing ? String(showing.title) : about.title } : null;
  return {
    about,
    stage,
    said: rows.reverse().map((each) => ({
      by: each.fromWidToday ? "WidToday" : (names.get(each.by) ?? ""),
      ...(each.text ? { text: each.text.slice(0, 300) } : {}),
      ...(each.thingId && titles.has(each.thingId) ? { showed: titles.get(each.thingId)! } : {}),
    })),
  };
});

/** Puts something this chat showed before back in front. What replaced it is kept the same way. */
export const showAgain = guarded({ name: "show_again", feature, kind: "save", touches: async (input: { id: string; thing: string }) => ({ id: input.thing, access: "see" }) }, async (context, { id, thing }) => {
  const { db, person } = context;
  const { chat } = await open(context, id);
  const [was] = await db.select({ id: messages.id }).from(messages).where(and(eq(messages.conversationId, id), eq(messages.thingId, thing), eq(messages.fromWidToday, true), isNull(messages.removedAt))).limit(1);
  if (!was || chat.aboutId) throw new NotFound();
  await db.insert(messages).values({ conversationId: id, by: person.id, fromWidToday: true, thingId: thing });
  return { id };
});

/**
 * Something asked in a thing's chat that wasn't about that thing. It gets a chat of its own, and the
 * words leave the first one, because everyone who may use the thing can open that chat.
 */
export const moveToOwnChat = guarded({ name: "move_to_own_chat", feature, kind: "save" }, async (context, { said, text, thing, line, reply }: { said: string | null; text: string; thing: string | null; line: string | null; reply: Reply | null }) => {
  const { db, person } = context;
  if (thing && !(await hasAccess(db, person, thing, "see"))) throw new NotFound();
  const [chat] = await db.insert(conversations).values({ householdId: person.household.id, kind: "chat", name: withoutCall(text).slice(0, 80) || "New chat", madeBy: person.id }).returning();
  await db.insert(members).values({ conversationId: chat!.id, personId: person.id });
  const at = new Date();
  await db.insert(messages).values([
    { conversationId: chat!.id, by: person.id, text, at },
    { conversationId: chat!.id, by: person.id, fromWidToday: true, text: line, thingId: thing, reply, at: new Date(at.getTime() + 1) },
  ]);
  if (said) await db.update(messages).set({ removedAt: at }).where(and(eq(messages.id, said), eq(messages.by, person.id)));
  return { id: chat!.id };
});

export const readThread = guarded({ name: "read_thread", feature, kind: "save" }, async (context, { id }: { id: string }) => {
  await open(context, id);
  await context.db.update(members).set({ readAt: new Date() }).where(and(eq(members.conversationId, id), eq(members.personId, context.person.id)));
  return { id };
});

export const renameThread = guarded({ name: "rename_thread", feature, kind: "save" }, async (context, { id, title }: { id: string; title: string }) => {
  const { chat } = await open(context, id);
  if (!(await threadOf(context, chat, false))?.mayRename || !title.trim()) throw new NotFound();
  await context.db.update(conversations).set({ name: title.trim().slice(0, 80) }).where(eq(conversations.id, id));
  return { id };
});

/** Takes a chat off this person's list. What others wrote and what was made in it stay. */
export const closeThread = guarded({ name: "close_thread", feature, kind: "save" }, async (context, { id }: { id: string }) => {
  const { chat } = await open(context, id);
  if (!(await threadOf(context, chat, false))?.mayClose) throw new NotValid("This chat is always here.");
  await context.db.update(members).set({ leftAt: new Date() }).where(and(eq(members.conversationId, id), eq(members.personId, context.person.id)));
  await handOn(context, chat);
  return { id };
});

/** Brings others into a chat of one's own, which makes it a group. They see only what comes after. */
export const addToThread = guarded(
  { name: "add_to_thread", feature: "family", kind: "save", roles: ["owner", "owner_delegate", "adult", "grandparent"] },
  async (context, { id, people }: { id: string; people: string[] }) => {
    const { db, person } = context;
    const { chat } = await open(context, id);
    if (!(await threadOf(context, chat, false))?.mayAdd) throw new NotFound();
    const here = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
    if (!people.length || people.some((each) => !here.has(each))) throw new NotFound();
    const at = new Date();
    const already = new Set(await inChat(context, id));
    for (const personId of people.filter((each) => !already.has(each))) {
      await db.insert(members).values({ conversationId: id, personId, joinedAt: at })
        .onConflictDoUpdate({ target: [members.conversationId, members.personId], set: { joinedAt: at, leftAt: null, readAt: null } });
    }
    await db.update(conversations).set({ kind: "group" }).where(eq(conversations.id, id));
    announce(person.household.id, "chats");
    return { id };
  },
);

/**
 * Keeps what someone wrote as a decision, a thing to know or a memory, so the household can find it
 * again. It reaches the people in that chat and nobody else.
 */
export const keepMessage = guarded({ name: "keep_message", feature: "information", kind: "save" }, async (context, { id, as, name }: { id: string; as: KeepAs; name?: string }) => {
  const { db, person } = context;
  const [said] = await db.select().from(messages).where(and(eq(messages.id, id), isNull(messages.removedAt), eq(messages.fromWidToday, false)));
  if (!said?.text) throw new NotFound();
  const { chat, member } = await open(context, said.conversationId);
  if (said.at < member.joinedAt) throw new NotFound();
  if (as === "memory" && !(await featuresFor(db, person)).some((each) => each.id === "memories" && each.answer !== "off")) throw new NotFound();
  const words = withoutCall(said.text);
  const who = chat.aboutId ? await whoMaySee(db, chat.aboutId, person.household.id) : await inChat(context, chat.id);
  const share_with: Share[] = chat.kind === "home" ? [{ person: "everyone", can: "see" }] : who.filter((each) => each !== person.id).map((each) => ({ person: each, can: "see" }));
  return creationActions[as].make.inside(context, { name: (name?.trim() || words).slice(0, 120), details: { text: words.slice(0, 600) }, share_with });
});
