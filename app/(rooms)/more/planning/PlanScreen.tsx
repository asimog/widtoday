"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Renderer } from "@openuidev/react-lang";
import { ArrowUp, ChevronLeft, Square } from "lucide-react";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { PlanContext, VIEWS, type Heard, type Looking, type PlanValue, type ViewName } from "@/components/plan/context";
import { library } from "@/components/plan/library";
import { PLAN_LABEL, PLAN_MENDED, type Decision, type PlanLook, type PlanView, type Situation, type Stage } from "@/shared/planning";
import "./plan.css";

const showing = (name: ViewName) => `root = PlanHome([${name}()])`;
type Settled = { id: string; was?: Decision; said?: string };
/** The program as far as it has been written. A mended one replaces everything before the marker. */
const planProgram = (text: string) => {
  // A mended program replaces everything before it. A marker that has only half arrived is not
  // part of the program either.
  const marker = text.lastIndexOf(PLAN_MENDED);
  const starting = text.lastIndexOf("<!--widtoday-m");
  const start = marker >= 0 ? marker + PLAN_MENDED.length : starting;
  const part = start >= 0 ? text.slice(start) : text;
  return part.slice(Math.max(0, part.search(/^root\s*=/m))).replace(/```[\s\S]*$/, "");
};

/**
 * The private planner: one living picture and one box. Nothing has to be finished, and everything is
 * kept the moment it is pressed, so it can be closed at any time. What is said in the box is sent to
 * be understood and is never kept, here or on the server.
 */
export function PlanScreen({ first }: { first: PlanView }) {
  const { say } = useAsk();
  const [view, setView] = useState(first);
  const [program, setProgram] = useState(showing("CareMap"));
  const [writing, setWriting] = useState(false);
  const [middle, setMiddle] = useState("home");
  const [picked, setPicked] = useState<string | null>(null);
  const [heard, setHeardNow] = useState<Heard[]>([]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [look, setLook] = useState<Looking | null>(null);
  const [stage, setStageNow] = useState<Stage>("tomorrow");
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const asking = useRef<AbortController | null>(null);
  const latest = useRef(look);
  useEffect(() => void (latest.current = look), [look]);
  useEffect(() => () => asking.current?.abort(), []);

  const show = useCallback((name: ViewName) => {
    asking.current?.abort();
    setProgram(showing(name));
    setWriting(false);
    setGone(new Set());
  }, []);
  const goTo = useCallback((id: string) => {
    if (id.startsWith("item:") || id === "covered") return setPicked(id);
    setPicked(null);
    setMiddle(id);
  }, []);

  /** Reads everything again after a change. While looking ahead, the same look is worked out again, so a solved line is seen at once. */
  const readAgain = useCallback(async () => {
    const now = await appAction<PlanView>("plan", {});
    if (now.ok) setView(now.result);
    else say(now.message);
    const before = latest.current;
    if (!before) return;
    const { since, keptOn, ...plain } = before;
    void [since, keptOn];
    const again = await appAction<Looking>("look_in_plan", { person: before.person, situation: before.situation, before: plain satisfies PlanLook });
    if (again.ok) setLook(again.result);
  }, [say]);
  const act = useCallback(async <T,>(name: string, input: object, then?: (result: T) => void) => {
    setBusy(true);
    const done = await appAction<T>(name, input);
    if (done.ok) {
      await readAgain();
      then?.(done.result);
    } else say(done.message);
    setBusy(false);
    return done.ok;
  }, [readAgain, say]);
  /** Says what was kept, with a way back. */
  const settled = useCallback(({ id, was, said }: Settled) => say(said ?? "Kept.", { label: "Undo", do: () => void act(was ? "change_decision" : "remove_decision", was ? { id, decision: was } : { id }) }, true), [act, say]);

  const ask = useCallback(async (said: string) => {
    const request = said.trim();
    if (!request) return;
    asking.current?.abort();
    const stop = new AbortController();
    asking.current = stop;
    setWords("");
    setGone(new Set());
    setWriting(true);
    const here = view.nodes.find((each) => each.id === middle)?.name;
    let whole = "";
    try {
      const response = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ words: request, ...(here ? { about: here } : {}) }), signal: stop.signal });
      if (!response.ok || !response.body) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        whole += part.value;
        // Whatever is shown stays until there is a whole line to show instead. A mended program has
        // a marker before it, so it replaces the broken one instead of being joined to it.
        const source = planProgram(whole);
        if (/^root\s*=.*\n/.test(source)) setProgram(source);
      }
      const source = planProgram(whole);
      if (!/^root\s*=/.test(source)) throw new Error();
      setProgram(source);
    } catch (error) {
      if (stop.signal.aborted) return;
      setWords(request);
      say((error as Error).message || "We couldn't understand that just now. Your words are still in the box.");
    } finally {
      if (asking.current === stop) setWriting(false);
    }
  }, [middle, say, view.nodes]);

  const setHeard = useCallback((next: Heard[]) => setHeardNow(next), []);
  const left = useMemo(() => heard.filter((each) => !gone.has(each.key)), [gone, heard]);
  const pushAway = useCallback((key: string) => setGone((now) => new Set(now).add(key)), []);
  const start = useCallback(async (person: string, situation: Situation) => {
    setBusy(true);
    const done = await appAction<Looking>("look_in_plan", { person, situation });
    setBusy(false);
    if (!done.ok) return say(done.message);
    if (latest.current?.person !== person) setStageNow("tomorrow");
    setPicked(null);
    setMiddle(person);
    setLook(done.result);
    setProgram(showing("PersonPicker"));
  }, [say]);

  const value = useMemo<PlanValue>(() => ({
    view, middle, goTo, show, heard: left, setHeard, pushAway, skipped, look, stage, busy, picked, start,
    ask: (said) => void ask(said),
    setStage: (next) => (setStageNow(next), setPicked(null)),
    keep: (one) => void (one.decision && act<{ id: string }>("add_decision", { decision: one.decision }, ({ id }) => (pushAway(one.key), settled({ id, said: "Kept." })))),
    join: (one, other) => void act<Settled>("join_in_plan", { one, other }, settled),
    answer: (key, answer) => void act<Settled>("answer_plan", { key, answer }, settled),
    skip: (key) => setSkipped((now) => new Set(now).add(key)),
    takeBack: ({ id }) => void act("remove_decision", { id }, () => say("Taken back.", { label: "Undo", do: () => void act("bring_back_decision", { id }) }, true)),
    onlyMe: ({ id }, only) => void act("change_decision", { id, only_me: only }, () => say(only ? "Only you can see this now." : "You can both see this now.", undefined, true)),
    settle: ({ id }, level, how = {}) => void act("plan_level", { id, level, ...how }),
    stop: () => (setLook(null), setPicked(null), setMiddle("home"), setProgram(showing("CareMap"))),
    keepLook: () => void (look && act("keep_look", { person: look.person, situation: look.situation }, () => say("Kept. Next time, you'll see what has changed.", undefined, true))),
  }), [act, ask, busy, goTo, left, look, middle, picked, pushAway, say, setHeard, settled, show, skipped, stage, start, view]);

  // A question that takes words is answered from the box, so there is never a second place to type.
  const here = view.nodes.find((each) => each.id === middle);
  const wanting = view.checks.find((each) => each.ask?.words && !skipped.has(each.key) && (here ? each.node === middle : false));
  const keepWords = () => {
    const said = words.trim();
    if (!said) return;
    const about = here && here.id !== view.me && here.sort !== "outside" ? (here.sort === "person" || here.sort === "child" ? { person: here.id } : here.sort === "duty" || here.sort === "bill" ? { duty: here.id } : { thing: here.id }) : undefined;
    void (wanting && wanting.key !== "wish"
      ? act<Settled>("answer_plan", { key: wanting.key, answer: { words: said } }, settled)
      : act<{ id: string }>("add_decision", { decision: { kind: "wish", words: said, ...(about ? { about } : {}) } }, ({ id }) => settled({ id, said: "Kept in your own words." }))
    ).then((done) => done && setWords(""));
  };
  const shown = /PlanHome\(\[(\w+)/.exec(program)?.[1];

  return (
    <main className="plan" data-busy={busy || undefined}>
      <header className="plan-top">
        <Link href="/more" aria-label="Back to More"><ChevronLeft aria-hidden /></Link>
        <nav aria-label="Ways to look">{VIEWS.map(([id, label]) => <button key={id} type="button" aria-current={(look ? id === "PersonPicker" : shown === id) || undefined} onClick={() => (id !== "PersonPicker" && setLook(null), id === "CareMap" && setMiddle("home"), show(id))}>{label}</button>)}</nav>
      </header>
      <PlanContext value={value}>
        <Renderer library={library} response={program} isStreaming={writing} />
      </PlanContext>
      <p className="plan-label">{PLAN_LABEL}</p>
      <div className="plan-box">
        {writing && <p role="status">Working out what you said…</p>}
        {words.trim() && <button type="button" className="plan-words" disabled={busy} onClick={keepWords}>{wanting && wanting.key !== "wish" ? "That's the answer" : `Keep as my own words${here && here.id !== view.me ? `, about ${here.name}` : ""}`}</button>}
        <form onSubmit={(event) => (event.preventDefault(), void ask(words))}>
          <textarea
            ref={box} rows={1} maxLength={2000} value={words} aria-label="Say it in your own words" placeholder={here && shown === "CareMap" ? `Say something about ${here.name}` : "Say what you'd like to happen"}
            onChange={(event) => setWords(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
              event.preventDefault();
              void ask(words);
            }}
          />
          {writing ? <button type="button" aria-label="Stop" onClick={() => (asking.current?.abort(), setWriting(false))}><Square aria-hidden /></button> : <button type="submit" aria-label="Send" disabled={!words.trim()}><ArrowUp aria-hidden /></button>}
        </form>
      </div>
    </main>
  );
}
