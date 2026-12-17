import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { announce } from "@/server/platform/live";
import { guarded, hasAccess, letSee, whoMaySee, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { titlesOf } from "@/server/search/entries";
import type { ChatFace, ChatMessage } from "@/shared/family";
import { conversations, members, messages } from "./tables";

const feature = "family";
export type ChatWith = { person: string } | { group: string } | { thread: string };
const pairOf = (one: string, two: string) => [one, two].sort().join(" ");

/** The chat this person is in now, or nothing. Being the Owner opens nobody's chat. */
export async function chatFor({ db, person }: Context, chat: ChatWith) {
  const [found] = await db
    .select({ chat: conversations, member: members })
    .from(conversations)
    .innerJoin(members, and(eq(members.conversationId, conversations.id), eq(members.personId, person.id), isNull(members.leftAt)))
    .where(
      and(
        eq(conversations.householdId, person.household.id),
        "person" in chat ? eq(conversations.pair, pairOf(person.id, chat.person)) : "thread" in chat ? eq(conversations.id, chat.thread) : and(eq(conversations.id, chat.group), eq(conversations.kind, "group")),
      ),
    );
  // Being in a thing's chat lasts only as long as they may see the thing.
  if (found?.chat.aboutId && !(await hasAccess(db, person, found.chat.aboutId, "see"))) return null;
  return found ?? null;
}

/** Who can read a chat now. A thing's chat is open to everyone who may see the thing, whether or not they have looked. */
export async function inChat({ db }: Pick<Context, "db">, id: string) {
  const [chat] = await db.select({ kind: conversations.kind, about: conversations.aboutId, household: conversations.householdId }).from(conversations).where(eq(conversations.id, id));
  if (chat?.kind === "home") return (await householdPeople(db, chat.household)).map((each) => each.id);
  if (chat?.about) return whoMaySee(db, chat.about, chat.household);
  return (await db.select({ id: members.personId }).from(members).where(and(eq(members.conversationId, id), isNull(members.leftAt)))).map((each) => each.id);
}

async function known({ db, person }: Context, ids: string[]) {
  const people = await householdPeople(db, person.household.id);
  if (ids.some((id) => !people.some((each) => each.id === id))) throw new NotFound();
  return people;
}

/** Everyone to talk to: each person at home, then the groups. A dot says something is new, never what. */
export const chatFaces = guarded({ name: "see_chats", feature, kind: "read" }, async ({ db, person }): Promise<ChatFace[]> => {
  const mine = await db
    .select({ chat: conversations, member: members })
    .from(members)
    .innerJoin(conversations, eq(conversations.id, members.conversationId))
    .where(and(eq(members.personId, person.id), isNull(members.leftAt)));
  const last = mine.length
    ? await db
        .select({ id: messages.conversationId, at: sql<string>`max(${messages.at})`, fromOthers: sql<string | null>`max(${messages.at}) filter (where ${messages.by} <> ${person.id} or ${messages.fromWidToday})` })
        .from(messages)
        .where(inArray(messages.conversationId, mine.map((each) => each.chat.id)))
        .groupBy(messages.conversationId)
    : [];
  const news = (entry: (typeof mine)[number] | undefined) => {
    const at = entry && last.find((each) => each.id === entry.chat.id)?.fromOthers;
    return Boolean(at && new Date(at) > (entry.member.readAt ?? entry.member.joinedAt));
  };
  const others = (await householdPeople(db, person.household.id)).filter((each) => each.id !== person.id);
  return [
    ...others.map((each) => ({
      person: each.id, group: null, name: each.name, role: each.role,
      isNew: news(mine.find((one) => one.chat.pair === pairOf(person.id, each.id))),
    })),
    ...mine
      .filter((each) => each.chat.kind === "group")
      .map((each) => ({ person: null, group: each.chat.id, name: each.chat.name ?? "", role: null, isNew: news(each) })),
  ];
});

/** A chat's messages, newest last. Someone added later sees only what came after they joined. */
export const openChat = guarded(
  { name: "open_chat", feature, kind: "read" },
  async (context, { chat, before }: { chat: ChatWith; before?: string }) => {
    const { db, person } = context;
    const found = await chatFor(context, chat);
    if (!found) {
      // Two people who haven't written yet. A group that isn't theirs looks like no group.
      if (!("person" in chat)) throw new NotFound();
      const [other] = (await known(context, [chat.person])).filter((each) => each.id === chat.person);
      return { id: null, name: other!.name, people: [person.name, other!.name], mayChange: false, members: [] as { id: string; name: string; me: boolean }[], messages: [] as ChatMessage[], more: false };
    }
    const rows = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, found.chat.id),
          isNull(messages.removedAt),
          sql`${messages.at} >= ${found.member.joinedAt.toISOString()}::timestamptz`,
          before ? lt(messages.at, new Date(before)) : undefined,
        ),
      )
      .orderBy(desc(messages.at))
      .limit(limits().itemsPerPage + 1);
    const people = await inChat(context, found.chat.id);
    const names = await namesOf(db, [...people, ...rows.map((each) => each.by)]);
    const shown = rows.slice(0, limits().itemsPerPage).reverse();
    const about = await titlesOf(context, shown.flatMap((each) => each.thingId ?? []));
    return {
      id: found.chat.id,
      name: found.chat.name ?? names.get(people.find((each) => each !== person.id) ?? person.id) ?? "",
      people: people.map((each) => names.get(each) ?? ""),
      mayChange: found.chat.kind === "group" && found.chat.madeBy === person.id,
      members: people.map((each) => ({ id: each, name: names.get(each) ?? "", me: each === person.id })),
      messages: shown.map((each) => ({
        id: each.id,
        by: names.get(each.by) ?? "",
        mine: each.by === person.id,
        fromWidToday: each.fromWidToday,
        text: each.text ?? "",
        about: each.thingId ? (about.get(each.thingId) ?? { id: null, kind: "gone", title: "" }) : null,
        at: each.at.toISOString(),
      })),
      more: rows.length > limits().itemsPerPage,
    };
  },
);

type Sending = { chat: ChatWith; text?: string | null; thing?: string | null; fromWidToday?: boolean };

/** Sends words, a photo, a voice note or anything made here. Sending something lets those in the chat see it. */
export const sendMessage = guarded({ name: "send_message", feature, kind: "save" }, async (context, input: Sending) => {
  const { db, person } = context;
  const text = input.text?.trim() || null;
  if (!text && !input.thing) throw new NotValid("Write something first.");
  if (text && text.length > limits().messageCharacters) throw new NotValid("That's too long for one message. Send it in parts.");
  let chat = (await chatFor(context, input.chat))?.chat.id;
  if (!chat) {
    if (!("person" in input.chat) || input.chat.person === person.id) throw new NotFound();
    await known(context, [input.chat.person]);
    const pair = pairOf(person.id, input.chat.person);
    const [made] = await db
      .insert(conversations)
      .values({ householdId: person.household.id, kind: "two", pair, madeBy: person.id })
      .onConflictDoUpdate({ target: conversations.pair, set: { pair } })
      .returning({ id: conversations.id });
    chat = made!.id;
    await db.insert(members).values([person.id, input.chat.person].map((id) => ({ conversationId: chat!, personId: id }))).onConflictDoNothing();
  }
  if (input.thing) {
    if (!(await hasAccess(db, person, input.thing, "see"))) throw new NotFound();
    await letSee(context, input.thing, await inChat(context, chat));
  }
  const [sent] = await db
    .insert(messages)
    .values({ conversationId: chat, by: person.id, text, thingId: input.thing, fromWidToday: input.fromWidToday ?? false })
    .returning({ id: messages.id });
  await db.update(members).set({ readAt: new Date() }).where(and(eq(members.conversationId, chat), eq(members.personId, person.id)));
  announce(person.household.id, "chats");
  return sent!;
});

export const readChat = guarded({ name: "read_chat", feature, kind: "save" }, async (context, { chat }: { chat: ChatWith }) => {
  const found = await chatFor(context, chat);
  if (!found) return {};
  await context.db
    .update(members)
    .set({ readAt: new Date() })
    .where(and(eq(members.conversationId, found.chat.id), eq(members.personId, context.person.id)));
  return {};
});

export const removeMessage = guarded({ name: "remove_message", feature, kind: "save" }, async ({ db, person }, { id }: { id: string }) => {
  const [gone] = await db
    .update(messages)
    .set({ removedAt: new Date() })
    .where(and(eq(messages.id, id), eq(messages.by, person.id)))
    .returning({ id: messages.id });
  if (!gone) throw new NotFound();
  return gone;
});

/** Starts a group with only the people chosen. A child can be in one, but can't start one. */
export const startGroup = guarded(
  { name: "start_group", feature, kind: "save", roles: ["owner", "owner_delegate", "adult", "grandparent"] },
  async (context, input: { name: string; people: string[] }) => {
    const { db, person } = context;
    const name = input.name.trim();
    if (!name) throw new NotValid("Give the group a name first.");
    const people = [...new Set(input.people.filter((id) => id !== person.id))];
    if (!people.length) throw new NotValid("Choose who is in the group.");
    await known(context, people);
    const [group] = await db
      .insert(conversations)
      .values({ householdId: person.household.id, kind: "group", name, madeBy: person.id })
      .returning({ id: conversations.id });
    await db.insert(members).values([person.id, ...people].map((id) => ({ conversationId: group!.id, personId: id })));
    return group!;
  },
);

/** Whoever started a group chooses who is in it. Someone added sees only what comes after. */
export const changeGroup = guarded(
  { name: "change_group", feature, kind: "save" },
  async (context, input: { group: string; name?: string; people?: string[] }) => {
    const { db, person } = context;
    const found = await chatFor(context, { group: input.group });
    if (!found || found.chat.madeBy !== person.id) throw new NotFound();
    if (input.name?.trim()) await db.update(conversations).set({ name: input.name.trim() }).where(eq(conversations.id, input.group));
    if (input.people) {
      const wanted = new Set([person.id, ...input.people]);
      await known(context, [...wanted]);
      const now = new Set(await inChat(context, input.group));
      const at = new Date();
      for (const id of wanted) {
        if (now.has(id)) continue;
        await db
          .insert(members)
          .values({ conversationId: input.group, personId: id, joinedAt: at })
          .onConflictDoUpdate({ target: [members.conversationId, members.personId], set: { joinedAt: at, leftAt: null, readAt: null } });
      }
      const gone = [...now].filter((id) => !wanted.has(id));
      if (gone.length) {
        await db.update(members).set({ leftAt: at }).where(and(eq(members.conversationId, input.group), inArray(members.personId, gone)));
      }
    }
    return { id: input.group };
  },
);

/** When whoever started a group leaves it, the grown-up who has been in it longest looks after it. With no grown-up left, nobody does. */
export async function handOn({ db, person }: Context, chat: { id: string; kind: string; madeBy: string }) {
  if (chat.kind !== "group" || chat.madeBy !== person.id) return;
  const grown = (await householdPeople(db, person.household.id)).filter((each) => each.role !== "child" && each.id !== person.id).map((each) => each.id);
  if (!grown.length) return;
  const [next] = await db
    .select({ id: members.personId })
    .from(members)
    .where(and(eq(members.conversationId, chat.id), isNull(members.leftAt), inArray(members.personId, grown)))
    .orderBy(members.joinedAt, members.personId)
    .limit(1);
  if (next) await db.update(conversations).set({ madeBy: next.id }).where(eq(conversations.id, chat.id));
}

export const leaveGroup = guarded({ name: "leave_group", feature, kind: "save" }, async (context, { group }: { group: string }) => {
  const found = await chatFor(context, { group });
  if (!found) throw new NotFound();
  await context.db
    .update(members)
    .set({ leftAt: new Date() })
    .where(and(eq(members.conversationId, group), eq(members.personId, context.person.id)));
  await handOn(context, found.chat);
  return { id: group };
});

/** Who is in a chat with this person, for WidToday to answer them all. */
export const peopleInChat = guarded({ name: "see_chat_people", feature, kind: "read" }, async (context, { chat }: { chat: ChatWith }) => {
  const found = await chatFor(context, chat);
  if (found) return inChat(context, found.chat.id);
  if (!("person" in chat)) throw new NotFound();
  await known(context, [chat.person]);
  return [context.person.id, chat.person];
});
