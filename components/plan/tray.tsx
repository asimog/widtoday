"use client";

import { useState, type ReactNode } from "react";
import { Check, CircleAlert, Eye, EyeOff, Info, X } from "lucide-react";
import { Face } from "@/components/basic/face";
import { SITUATION_WORDS, SITUATIONS, STAGE_WORDS, STAGES, type Kept, type LookItem, type PlanAsk, type PlanLevel, type Source } from "@/shared/planning";
import { usePlan, type Heard } from "./context";
import { comeUp, sortName } from "./scene";

/* ---------- small signs ---------- */
export const SourceBadge = ({ source }: { source: Source }) =>
  source === "recorded" ? null : <span className="plan-badge" data-source={source}>{source === "inferred" ? "We worked this out" : "Decided here"}</span>;
export const LevelBadge = ({ decision }: { decision: Kept }) => <span className="plan-badge" data-level={decision.level}>{decision.settled}</span>;
export const DisputedBadge = ({ why }: { why: string | null }) => (why ? <p className="plan-disputed"><CircleAlert aria-hidden /><span><b>These don&apos;t agree.</b> {why}</span></p> : null);

const Press = ({ children, on, main, pressed, label }: { children: ReactNode; on: () => void; main?: boolean; pressed?: boolean; label?: string }) => {
  const plan = usePlan();
  return <button type="button" className="wt-button" data-style={main ? "main" : "quiet"} aria-pressed={pressed} aria-label={label} disabled={plan?.busy} onClick={on}>{children}</button>;
};

/** One question. Answered with a face or a press, or left for another day. */
export function Question({ id, ask, why, skip = true }: { id: string; ask: PlanAsk; why?: string; skip?: boolean }) {
  const plan = usePlan();
  if (!plan) return null;
  const person = (one: string) => plan.view.nodes.find((each) => each.id === one);
  return (
    <section className="plan-question" aria-label={ask.question}>
      <h3>{ask.question}</h3>
      {why && <p>{why}</p>}
      {ask.people.length > 0 && (
        <div className="plan-faces">
          {ask.people.flatMap((each) => person(each) ?? []).map((each) => (
            <button key={each.id} type="button" disabled={plan.busy} onClick={() => plan.answer(id, { person: each.id })}><Face name={each.name} age={each.sort === "child" ? "child" : "adult"} />{each.id === plan.view.me ? "Me" : each.name}</button>
          ))}
        </div>
      )}
      <div className="plan-presses">
        {ask.say.map((each) => <Press key={each.value} on={() => plan.answer(id, { say: each.value })}>{each.label}</Press>)}
        {skip && <button type="button" className="plan-later" onClick={() => plan.skip(id)}>Not now</button>}
      </div>
    </section>
  );
}

/** Whether somebody who was named has agreed. The app never asks them; a person writes down what they said. */
export function ConsentCard({ decision }: { decision: Kept }) {
  const plan = usePlan();
  if (decision.kind !== "acting" || decision.role === "stand_in" || decision.role === "told") return null;
  const check = plan?.view.checks.find((each) => each.key === `agreed:${decision.id}`);
  if (check?.ask) return <Question id={check.key} ask={check.ask} skip={false} />;
  return decision.agreed === "yes" ? <p className="plan-quiet"><Check aria-hidden /> They have said yes.</p> : null;
}

/** One decision, in plain words, with what can be done about it. */
export function DecisionCard({ decision }: { decision: Kept }) {
  const plan = usePlan();
  const [open, setOpen] = useState(false);
  if (!plan) return null;
  const { level } = decision;
  const papers = plan.view.nodes.filter((each) => each.sort === "document_record");
  const next = (level + 1) as PlanLevel;
  return (
    <article className="plan-decision" data-kind={decision.kind} data-disputed={decision.disputed !== null || undefined}>
      <p className="plan-said">{decision.said}</p>
      <p className="plan-signs"><LevelBadge decision={decision} />{decision.onlyMe && <span className="plan-badge"><EyeOff aria-hidden />Only me</span>}{!decision.mine && <span className="plan-badge">From {decision.by}</span>}</p>
      {"note" in decision && decision.note && <p className="plan-quiet">{decision.note}</p>}
      <DisputedBadge why={decision.disputed} />
      <ConsentCard decision={decision} />
      {open && (
        <div className="plan-settled">
          {level < 3 && <Press on={() => plan.settle(decision, next)}>{next === 2 ? "It's more than a wish. I mean to do this" : "It's clear enough to plan with"}</Press>}
          {level === 3 && (papers.length ? <><h4>Is it in a signed paper? Press which</h4>{papers.map((each) => <Press key={each.id} on={() => plan.settle(decision, 4, { paper: each.id })}>{each.name}</Press>)}</> : <p className="plan-quiet">Once a signed paper is written down among your papers, you can press it here.</p>)}
          {level >= 3 && level < 5 && plan.view.reviewers.length > 0 && level === 4 && <><h4>Has someone looked at it? Press who</h4>{plan.view.reviewers.map((each) => <Press key={each.id} on={() => plan.settle(decision, 5, { reviewer: each.id })}>{each.name}{each.what && `, ${each.what}`}</Press>)}</>}
          {level === 4 && !plan.view.reviewers.length && <p className="plan-quiet">When a professional is among your contacts, you can say here that they looked at it.</p>}
          {level > 1 && <Press on={() => plan.settle(decision, (level - 1) as PlanLevel)}>It&apos;s less settled than that</Press>}
        </div>
      )}
      <div className="plan-presses">
        <button type="button" className="plan-later" aria-expanded={open} onClick={() => setOpen(!open)}>How settled?</button>
        {decision.mine && <button type="button" className="plan-later" aria-pressed={decision.onlyMe} disabled={plan.busy} onClick={() => plan.onlyMe(decision, !decision.onlyMe)}>{decision.onlyMe ? <EyeOff aria-hidden /> : <Eye aria-hidden />}Only me</button>}
        <button type="button" className="plan-later" onClick={() => plan.takeBack(decision)}>Take it back</button>
      </div>
    </article>
  );
}

/** What WidToday understood. It is dotted until someone presses it, and gone if they push it away. */
export function HeardCard({ heard }: { heard: Heard }) {
  const plan = usePlan();
  if (!plan) return null;
  return (
    <article className="plan-heard">
      <p className="plan-said">{heard.said}</p>
      {heard.missing.length > 0 && <p className="plan-quiet">“{heard.missing.join("”, “")}” isn&apos;t written down at home yet. Add it to your treasured things or papers first, then say this again.</p>}
      <div className="plan-presses">
        {heard.decision && <Press main on={() => plan.keep(heard)}><Check aria-hidden />Keep it</Press>}
        <Press on={() => plan.pushAway(heard.key)}><X aria-hidden />Not this</Press>
      </div>
    </article>
  );
}

/* ---------- what if ---------- */
/** Nothing happens until one of these is pressed. */
export function SituationPicker({ person }: { person: string }) {
  const plan = usePlan();
  const name = plan?.view.nodes.find((each) => each.id === person)?.name;
  if (!plan || !name) return null;
  const now = plan.look?.person === person ? plan.look.situation : null;
  return (
    <section className="plan-question" data-now={now ?? undefined} aria-label={`What if ${name} couldn't be there?`}>
      <h3>{person === plan.view.me ? "What if you were…" : `What if ${name} were…`}</h3>
      <div className="plan-presses">{SITUATIONS.map((each) => <Press key={each} pressed={now === each} main={now === each} on={() => plan.start(person, each)}>{SITUATION_WORDS[each]}</Press>)}</div>
    </section>
  );
}
/** Slides from tomorrow to later. Each step adds what would have come up by then. */
export function TimeSlider() {
  const plan = usePlan();
  if (!plan?.look) return null;
  const at = STAGES.indexOf(plan.stage);
  return (
    <div className="plan-time wt-field">
      <input type="range" min={0} max={STAGES.length - 1} step={1} value={at} aria-label="How far ahead" aria-valuetext={STAGE_WORDS[plan.stage]} style={{ "--part": `${(at / (STAGES.length - 1)) * 100}%` } as React.CSSProperties} onChange={(event) => plan.setStage(STAGES[Number(event.target.value)]!)} />
      <div aria-hidden>{STAGES.map((each) => <span key={each} data-now={each === plan.stage || undefined}>{STAGE_WORDS[each]}</span>)}</div>
    </div>
  );
}
/** One line that would be left open, or that someone takes over. */
export function GapCard({ item }: { item: LookItem }) {
  return (
    <article className="plan-gap" data-state={item.state}>
      <p><b>{item.what}</b><span className="plan-badge" data-state={item.state}>{item.state === "open" ? "Nobody" : item.to}</span></p>
      <p className="plan-quiet">{STAGE_WORDS[item.stage]}. {item.why}</p>
      {item.source === "inferred" && <SourceBadge source={item.source} />}
      {item.ask && <Question id={item.key} ask={item.ask} skip={false} />}
    </article>
  );
}

/** What can be read and done about whatever stands in the middle of the picture. */
export function Tray() {
  const plan = usePlan();
  if (!plan) return null;
  const { view, middle, skipped, look, picked, stage } = plan;
  if (look) {
    const { shown: first, rest } = comeUp(look, stage);
    const here = [...first, ...rest];
    const chosen = here.find((each) => `item:${each.key}` === picked) ?? (picked === "covered" ? undefined : here.find((each) => each.state === "open"));
    const list = picked === "covered" ? rest : [];
    return <div className="plan-tray">{chosen && <GapCard item={chosen} />}{list.map((each) => <GapCard key={each.key} item={each} />)}{!chosen && !list.length && <p className="plan-quiet">Nothing would be left undone by then, from what is written down.</p>}</div>;
  }
  const node = view.nodes.find((each) => each.id === middle);
  const mine = node ? view.lines.filter((each) => each.from === middle || each.to === middle).map((each) => each.decision) : [];
  const decisions = view.decisions.filter((each) => mine.includes(each.id) || (node && each.kind === "acting" && each.role === "executor" && "person" in each.who && each.who.person === middle) || (each.kind === "wish" && node?.id === (each.about ? ("person" in each.about ? each.about.person : "thing" in each.about ? each.about.thing : "") : each.byId)));
  const checks = view.checks.filter((each) => each.ask && !each.key.startsWith("agreed:") && !skipped.has(each.key));
  const next = node ? checks.find((each) => each.node === middle) : checks[0];
  return (
    <div className="plan-tray">
      {node && (
        <header>
          <div><h2>{node.name}</h2>{sortName(node.sort) && <small>{sortName(node.sort)}</small>}</div>
          {node.lines.length > 0 && <dl>{node.lines.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        </header>
      )}
      {decisions.map((each) => <DecisionCard key={each.id} decision={each} />)}
      {next?.ask && <Question key={next.key} id={next.key} ask={next.ask} why={next.why} />}
      {node?.sort === "person" && <SituationPicker person={node.id} />}
      {!node && !next && <p className="plan-quiet"><Info aria-hidden /> Press anything to see what is joined to it, or drop one thing on another to join them.</p>}
    </div>
  );
}
