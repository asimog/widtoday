import { agUIAdapter, type ArtifactStorage, type ChatLLM, type ChatStorage, type Thread as ListedThread } from "@openuidev/react-ui";
import type { Shown, Thread, ThreadMessage } from "@/shared/chat";
import { isScreen, type CardId } from "@/shared/experiences";
import { appAction, type Done } from "../app-action";
import { lostTouch } from "../keep";
import { toMessages, wordsOf } from "./messages";

/** How a message should be answered, beyond its words: which card it began from, which of two was meant. */
export type How = { moduleId?: string; makeNew?: boolean; card?: CardId; style?: string | null; newApp?: boolean; alone?: boolean; story?: { id: string; does: "change" | "choices" | "tell" } };
export type Sending = { text?: string; things?: string[]; call?: boolean; again?: boolean; how?: How };

const must = <T>(done: Done<T>): T => {
  if (!done.ok) throw new Error(done.message);
  return done.result;
};

/** The chats as our server knows them, beside the plain list Agent Interface keeps. */
export type Chats = { threads: Map<string, Thread>; heard: () => void };

const listed = (thread: Thread): ListedThread => ({ id: thread.id, title: thread.title, createdAt: 0 });

export function chatStorage(chats: Chats): ChatStorage {
  const keep = (threads: Thread[]) => {
    chats.threads.clear();
    for (const each of threads) chats.threads.set(each.id, each);
    chats.heard();
  };
  const artifact: ArtifactStorage = {
    async list({ name, type, order, cursor, isOwner } = {}) {
      // What was shared is listed apart from what they made, so neither is mistaken for the other.
      const shared = type?.includes(SHARED);
      const found = must(await appAction<{ artifacts: { id: string; title: string; type: string; updatedAt: string; isOwner: boolean; isEditable: boolean; version: string }[]; nextCursor?: string }>("artifacts", {
        name, cursor, oldest: order === "asc", mine: shared ? false : (isOwner ?? true), type: shared ? undefined : type,
      }));
      return { artifacts: found.artifacts.map((each) => ({ ...each, threadId: each.id })), nextCursor: found.nextCursor };
    },
    async get(id) {
      const [shown, thread] = await Promise.all([appAction<Shown>("show_thing", { id }), appAction<{ id: string }>("thread_about", { id })]);
      const found = must(shown);
      return { id, title: found.kind === "screen" ? found.module.title : "title" in found ? found.title : "", type: found.kind === "screen" ? typeOf(found.module.library) : found.kind, threadId: must(thread).id, content: JSON.stringify({ id: `full ${id}`, line: null, shown: found, reply: null }) };
    },
    async update({ id }) {
      // A screen is changed by asking in its chat, so every change is checked and can be undone.
      throw new Error(`Ask in its chat to change this. (${id})`);
    },
  };
  return {
    artifact,
    thread: {
      async listThreads() {
        const threads = must(await appAction<Thread[]>("threads", {}));
        keep(threads);
        return { threads: threads.map(listed) };
      },
      async createThread(first) {
        const made = must(await appAction<Thread>("start_thread", { title: wordsOf(first.content) || "New chat" }));
        chats.threads.set(made.id, made);
        chats.heard();
        return listed(made);
      },
      async getMessages(id) {
        const { thread, messages } = must(await appAction<{ thread: Thread; messages: ThreadMessage[] }>("thread", { id }));
        chats.threads.set(id, { ...thread, isNew: false });
        chats.heard();
        void appAction("read_thread", { id });
        return toMessages(messages);
      },
      async updateThread(thread) {
        must(await appAction("rename_thread", { id: thread.id, title: thread.title }));
        return thread;
      },
      async deleteThread(id) {
        must(await appAction("close_thread", { id }));
      },
    },
  };
}

/** The kind of artifact a component library makes. Plain screens are one kind; each experience is its own. */
export const typeOf = (library: string) => (isScreen(library) ? "screen" : library);
export const SHARED = "shared";

/** What someone made, by kind. What others shared with them is a list of its own. */
export const CATEGORIES: { name: string; types: string[] }[] = [
  { name: "Screens", types: ["screen"] },
  { name: "Stories", types: ["story"] },
  { name: "Apps", types: ["app"] },
  { name: "Discoveries", types: ["discover"] },
  { name: "Creations", types: ["make", "memory"] },
  { name: "Lessons", types: ["learn"] },
  { name: "Shared with me", types: [SHARED] },
];
/** Where a thing has the whole page to itself. */
export const fullPage = (type: string, id: string) => `/made/${encodeURIComponent(CATEGORIES.find((each) => each.types.includes(type))?.name ?? "Screens")}/${id}`;

/** Sends one message to our own route. What goes with it is set just before, and used once. */
export function householdAgent(): ChatLLM & { next: Sending } {
  const agent = {
    next: {} as Sending,
    streamProtocol: agUIAdapter(),
    async send({ threadId, messages, signal }: Parameters<ChatLLM["send"]>[0]) {
      const given = agent.next;
      agent.next = {};
      const last = messages.findLast((each) => each.role === "user");
      let response: Response;
      try {
        response = await fetch("/api/chat", {
          method: "POST", headers: { "content-type": "application/json" }, signal,
          body: JSON.stringify({ thread: threadId, text: given.text ?? wordsOf(last?.content), things: given.things ?? [], call: given.call, again: given.again, how: given.how ?? {} }),
        });
      } catch (error) {
        if (signal.aborted) throw error;
        lostTouch();
        throw new Error("We can't reach your home right now. Try again soon.");
      }
      if (!response.ok) {
        const { message, error } = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(message ?? (error === "signed_out" ? "You're signed out on this device. Open your link again." : error === "not_found" ? "This chat isn't there any more." : "That didn't work. Try again?"));
      }
      return response;
    },
  };
  return agent;
}
