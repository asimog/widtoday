import { after } from "next/server";
import { z } from "zod/v4";
import { failureFrom } from "@/agent/failures";
import { ask } from "@/agent/run";
import { answer, jsonBody } from "@/app/session";
import { answerIn, moveToOwnChat, saidBefore, sayIn, showThing } from "@/server/family";
import { keepRun } from "@/server/jobs/runs";
import { openApp } from "@/server/programs";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { CALLS, REPLY_TOOLS, withoutCall, type Reply, type Shown } from "@/shared/chat";
import { CARDS } from "@/shared/experiences";
import type { AskEvent } from "@/shared/programs";

export const maxDuration = 300;

const body = z.object({
  thread: z.uuid(),
  text: z.string(),
  things: z.array(z.uuid()).max(10).default([]),
  /** Ask WidToday, even where it only answers when asked. */
  call: z.boolean().optional(),
  /** Already written in the chat, such as trying again or choosing one of two. */
  again: z.boolean().optional(),
  how: z
    .object({
      moduleId: z.uuid().optional(), makeNew: z.boolean().optional(), card: z.enum(CARDS).optional(), style: z.string().max(40).nullish(),
      newApp: z.boolean().optional(), alone: z.boolean().optional(), story: z.object({ id: z.uuid(), does: z.enum(["change", "choices", "tell"]) }).optional(),
    })
    .default({}),
});

const STATES = { working: "Thinking about it", checking: "Checking it works", repairing: "Putting something right", retrying: "Trying once more" } as const;

/**
 * One message in a chat, and WidToday's answer if it is for WidToday. It answers in AG-UI events: a
 * screen arrives as a tool call whose arguments are the program as it is written, and whose result is
 * the saved thing. Everything is kept in the chat, so leaving the page loses nothing.
 */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("Write something first.");
    const { thread, text, things, call, again, how } = given.data;

    const { about, said, stage } = await saidBefore(session, { thread });
    let written: string | null = null;
    if (!again) {
      const [first = null, ...rest] = things;
      if (text.trim() || first) written = (await sayIn(session, { thread, text, thing: first })).id;
      for (const thing of rest) await sayIn(session, { thread, thing });
    }
    const wanted = withoutCall(text);
    const answers = (wanted || how.story || (things.length > 0 && about!.always)) && (about!.always || call || CALLS.test(text));

    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({ start: (it) => void (controller = it), cancel: () => void (controller = null) });
    const emit = (event: object) => controller?.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
    const runId = crypto.randomUUID();
    emit({ type: "RUN_STARTED", threadId: thread, runId });
    const finish = () => {
      emit({ type: "RUN_FINISHED", threadId: thread, runId });
      controller?.close();
    };
    if (!answers) {
      queueMicrotask(finish);
      return reply(stream);
    }

    // One line while it works. Its result says how it ended, so it is empty in a chat opened again.
    const working = crypto.randomUUID();
    emit({ type: "TOOL_CALL_START", toolCallId: working, toolCallName: REPLY_TOOLS.working });
    const state = (line: object) => emit({ type: "TOOL_CALL_ARGS", toolCallId: working, delta: `${JSON.stringify(line)}\n` });
    let drawing: { id: string; sent: string } | null = null;
    let last: AskEvent | null = null;

    const send = (event: AskEvent) => {
      if (event.type === "job") return state({ job: event.id });
      if (event.type === "state") return state({ says: STATES[event.state] });
      if (event.type === "note") return state({ note: event.message });
      if (event.type === "preview") {
        // Its first line says which library it is for. The rest is the program.
        if (!drawing) {
          drawing = { id: crypto.randomUUID(), sent: "" };
          emit({ type: "TOOL_CALL_START", toolCallId: drawing.id, toolCallName: REPLY_TOOLS.screen });
          emit({ type: "TOOL_CALL_ARGS", toolCallId: drawing.id, delta: `${event.library}\n` });
        }
        if (event.source.startsWith(drawing.sent)) {
          emit({ type: "TOOL_CALL_ARGS", toolCallId: drawing.id, delta: event.source.slice(drawing.sent.length) });
          drawing.sent = event.source;
        }
        return;
      }
      last = event;
    };

    /** What an app holds is the app's own, so changing a part of it still shows the app. */
    const ownerOf = async (thing: string) => {
      const here = about!.about;
      if (here?.kind !== "app" || thing === here.id) return thing;
      const { modules, stories } = await openApp(session, { id: here.id });
      return [...modules, ...stories].some((each) => each.id === thing) ? here.id : thing;
    };
    const show = async (given: string | null, line: string | null, card: Reply | null) => {
      const thing = given && (await ownerOf(given));
      // A thing's chat always shows that thing. Anything else that was asked for there goes to a chat of its own.
      if (thing && about!.about && thing !== about!.about.id) {
        const own = await moveToOwnChat(session, { said: written, text: wanted, thing, line, reply: null });
        const id = crypto.randomUUID();
        emit({ type: "TOOL_CALL_START", toolCallId: id, toolCallName: REPLY_TOOLS.card });
        emit({ type: "TOOL_CALL_END", toolCallId: id });
        emit({ type: "TOOL_CALL_RESULT", messageId: crypto.randomUUID(), toolCallId: id, role: "tool", content: JSON.stringify({ id, line: null, shown: null, reply: { type: "moved", thread: own.id } satisfies Reply }) });
        return;
      }
      const kept = await answerIn(session, { thread, text: line, thing, reply: card });
      const shown: Shown | null = thing ? await showThing(session, { id: thing }) : null;
      const tool = shown?.kind === "screen" ? REPLY_TOOLS.screen : shown?.kind === "story" ? REPLY_TOOLS.story : shown?.kind === "app" ? REPLY_TOOLS.app : REPLY_TOOLS.card;
      const id = drawing && tool === REPLY_TOOLS.screen ? drawing.id : crypto.randomUUID();
      if (drawing && id !== drawing.id) emit({ type: "TOOL_CALL_RESULT", messageId: crypto.randomUUID(), toolCallId: drawing.id, role: "tool", content: "null" });
      if (!drawing || id !== drawing.id) emit({ type: "TOOL_CALL_START", toolCallId: id, toolCallName: tool });
      emit({ type: "TOOL_CALL_END", toolCallId: id });
      emit({ type: "TOOL_CALL_RESULT", messageId: kept.id, toolCallId: id, role: "tool", content: JSON.stringify({ id: kept.id, line, shown, reply: card }) });
    };

    // What is on the screen now. A message is about that, until it clearly isn't.
    const focus = stage;
    const together = about!.people.length > 1;
    const work = ask(
      session,
      {
        // A photo sent with the words is named beside them, so it is the one that is used.
        request: things.length ? `${wanted}\n\nUse the photos sent with this, whose ids are: ${things.join(", ")}` : wanted, makeNew: how.makeNew, card: how.card, style: how.style, newApp: how.newApp, story: how.story, moduleId: how.moduleId,
        chat: together ? { thread } : undefined,
        appId: focus?.kind === "app" && !how.alone && !how.makeNew ? focus.id : undefined,
        focus: how.makeNew ? null : focus, said, forEveryone: about!.kind === "home",
      },
      { send, onTrace: keepRun },
    )
      .then(async () => {
        const event = last as AskEvent | null;
        if (!event) return;
        if (event.type === "saved") await show(event.module.id, null, null);
        else if (event.type === "story" || event.type === "app") await show(event.id, null, null);
        else if (event.type === "open") await show(event.moduleId, null, null);
        // Something done in the records leaves a thing's own chat where it is.
        // Something done in the records is answered with the app's own card: what each tool did, with Open and Undo.
        // The screen that shows it is refreshed where it is; the AI's own words are never the answer.
        // A thing's own chat shows that thing again, with the card above it.
        else if (event.type === "did") await show(about!.about?.id ?? event.moduleId, null, event);
        else if (["choose", "worried", "asked", "shared", "failed"].includes(event.type)) await show(null, null, event as Reply);
      })
      .catch(async (error) => {
        const card: Reply = { type: "failed", ...failureFrom(error) };
        // A chat they have just lost can't keep the answer, but whoever asked is still told.
        await show(null, null, card).catch(() => {
          const id = crypto.randomUUID();
          emit({ type: "TOOL_CALL_START", toolCallId: id, toolCallName: REPLY_TOOLS.card });
          emit({ type: "TOOL_CALL_RESULT", messageId: crypto.randomUUID(), toolCallId: id, role: "tool", content: JSON.stringify({ id, line: null, shown: null, reply: error instanceof NotFound ? { type: "failed", message: "This chat isn't there any more.", details: [] } : card }) });
        });
      })
      .finally(() => {
        emit({ type: "TOOL_CALL_RESULT", messageId: crypto.randomUUID(), toolCallId: working, role: "tool", content: "done" });
        finish();
      });
    // Looking at another page doesn't stop the work, for as long as the host allows.
    after(() => work);
    return reply(stream);
  });
}

const reply = (stream: ReadableStream) => new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" } });
