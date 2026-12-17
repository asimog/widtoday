import type { Message } from "@openuidev/react-ui";
import { REPLY_TOOLS, type Reply, type Shown, type ThreadMessage } from "@/shared/chat";

/** What an answer holds, both as it arrives and when a chat is opened again. */
export type Answer = { id: string; line: string | null; shown: Shown | null; reply: Reply | null };

/*
 * A message in Agent Interface is only words, so what is attached travels as marks at the end of
 * them. The person never sees a mark: the bubble shows the photo, the voice note or the link.
 */
const MARK = /\s*⟦(photo|voice|screen|story|app|other) ([0-9a-f-]*) ([^⟧]*)⟧/g;
export type Attached = { kind: string; id: string; title: string };
export const mark = ({ kind, id, title }: Attached) => ` ⟦${kind} ${id} ${title.replace(/[⟦⟧]/g, "")}⟧`;
export const attachedIn = (text: string): Attached[] => [...text.matchAll(MARK)].map(([, kind, id, title]) => ({ kind: kind!, id: id!, title: title! }));
export const wordsOf = (content: unknown) => (typeof content === "string" ? content.replace(MARK, "").trim() : "");

const attachedFrom = (shown: Shown): Attached | null =>
  shown.kind === "screen" ? { kind: "screen", id: shown.module.id, title: shown.module.title } : shown.kind === "gone" ? { kind: "other", id: "", title: "Something you can't see any more" } : shown.kind === "other" ? { kind: "other", id: "", title: shown.title } : { kind: shown.kind, id: shown.id, title: shown.title };

const toolFor = (answer: Answer) =>
  answer.shown?.kind === "screen" ? REPLY_TOOLS.screen : answer.shown?.kind === "story" ? REPLY_TOOLS.story : answer.shown?.kind === "app" ? REPLY_TOOLS.app : REPLY_TOOLS.card;

/** Answers that were read from the server. Any other arrived just now, and nobody has been anywhere in it yet. */
const loaded = new Set<string>();
export const isFresh = (answer: Answer) => !loaded.has(answer.id);

/** A chat from our server, as Agent Interface keeps one. An answer is a finished tool call, the way it first arrived. */
export function toMessages(said: ThreadMessage[]): Message[] {
  return said.flatMap((each): Message[] => {
    if (!each.fromWidToday) {
      const attached = each.shown && attachedFrom(each.shown);
      return [{ id: each.id, role: "user", name: each.mine ? undefined : each.by, content: each.text + (attached ? mark(attached) : "") } as Message];
    }
    loaded.add(each.id);
    const answer: Answer = { id: each.id, line: each.text || null, shown: each.shown, reply: each.reply };
    const call = `call ${each.id}`;
    return [
      { id: `answer ${each.id}`, role: "assistant", content: "", toolCalls: [{ id: call, type: "function", function: { name: toolFor(answer), arguments: "" } }] } as Message,
      { id: each.id, role: "tool", toolCallId: call, content: JSON.stringify(answer) } as Message,
    ];
  });
}

const read = new Map<string, Answer | null>();
/** The answer in a tool's result, or null while there is none. Read once for each. */
export function answerIn(content: unknown): Answer | null {
  if (typeof content !== "string" || !content.startsWith("{")) return null;
  if (!read.has(content)) {
    if (read.size > 300) read.clear();
    try {
      const found = JSON.parse(content) as Answer;
      read.set(content, "shown" in found ? found : null);
    } catch {
      read.set(content, null);
    }
  }
  return read.get(content)!;
}

export const idOf = (shown: Shown | null) => (shown?.kind === "screen" ? shown.module.id : shown && "id" in shown ? shown.id : null);

/** The last answer in a chat that shows each thing. Only that one is live; the ones before it are a line. */
export function lastShowing(messages: readonly Message[], id: string): string | null {
  for (let at = messages.length - 1; at >= 0; at--) {
    const message = messages[at]!;
    if (message.role !== "tool") continue;
    const answer = answerIn(message.content);
    if (answer && idOf(answer.shown) === id) return answer.id;
  }
  return null;
}
