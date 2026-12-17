"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addSomeone } from "@/app/actions";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import styles from "../more.module.css";

type Role = "owner_delegate" | "adult" | "child" | "grandparent";
type Relation = "partner" | "my_child" | "our_child" | "my_parent" | "partners_parent" | "other";
type Card = { name: string; role: Role; relation: Relation; add: boolean };
const ROLES: [Role, string][] = [["owner_delegate", "My partner"], ["adult", "Another adult"], ["child", "A child"], ["grandparent", "A grandparent"]];

/** One sentence becomes cards to look over. Nobody is added until the button is pressed. */
export function Describe({ hasPartner, known, onAdded }: { hasPartner: boolean; known: string[]; onAdded?: () => void }) {
  const router = useRouter();
  const { say, home } = useAsk();
  const [text, setText] = useState("");
  const [cards, setCards] = useState<Card[] | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async () => {
    setBusy(true);
    const done = await appAction<{ people: { name: string; role: Role; relation: Relation }[] }>("describe_family", { text });
    setBusy(false);
    if (!done.ok) return say(done.message);
    const already = new Set(known.map((name) => name.toLowerCase()));
    const found = done.result.people.filter((each) => !already.has(each.name.toLowerCase()));
    if (!found.length) return say("Everyone you wrote about is already here.");
    setCards(found.map(({ name, role, relation }) => ({ name, relation, role: role === "owner_delegate" && hasPartner ? "adult" : role, add: true })));
  };
  const add = async () => {
    setBusy(true);
    const left: Card[] = [];
    for (const card of cards!.filter((each) => each.add && each.name.trim())) {
      const done = await addSomeone({ name: card.name.trim(), role: card.role }).catch(() => null);
      if (!done?.ok) {
        left.push(card);
        say(done ? done.message : "We can't reach your home right now. Try again soon.");
      }
    }
    // What the sentence said about who is whose parent starts the family tree. It can be changed there.
    const here = cards!.filter((each) => each.add && each.name.trim() && !left.includes(each));
    const partner = here.find((each) => each.relation === "partner")?.name.trim();
    const relations = here.flatMap(({ name: given, relation }) => {
      const [name, me] = [given.trim(), home.person.name];
      if (relation === "partner") return [{ name, is: "partner", of: me }];
      if (relation === "my_child") return [{ name, is: "child", of: me }];
      if (relation === "our_child") return [{ name, is: "child", of: me }, ...(partner ? [{ name, is: "child", of: partner }] : [])];
      if (relation === "my_parent") return [{ name, is: "parent", of: me }];
      return relation === "partners_parent" && partner ? [{ name, is: "parent", of: partner }] : [];
    });
    if (relations.length) await appAction("record_family", { relations });
    setBusy(false);
    // Anyone who couldn't be added stays on the page, with the reason shown.
    setCards(left.length ? left : null);
    if (!left.length) {
      setText("");
      onAdded?.();
    }
    router.refresh();
  };
  const change = (index: number, to: Partial<Card>) => setCards(cards!.map((card, at) => (at === index ? { ...card, ...to } : card)));

  if (cards) {
    return (
      <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void add())}>
        <h2>Is this right?</h2>
        {cards.map((card, index) => (
          <fieldset key={index} className={styles.choice}>
            <legend className={styles.tick}>
              <label className={styles.tick}><input type="checkbox" checked={card.add} onChange={(event) => change(index, { add: event.target.checked })} /> {card.name || "Someone"}</label>
            </legend>
            <label>Name<input value={card.name} maxLength={60} onChange={(event) => change(index, { name: event.target.value })} /></label>
            <label>They are
              <select value={card.role} onChange={(event) => change(index, { role: event.target.value as Role })}>
                {ROLES.filter(([role]) => role !== "owner_delegate" || !hasPartner).map(([role, name]) => <option key={role} value={role}>{name}</option>)}
              </select>
            </label>
          </fieldset>
        ))}
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setCards(null)}>Start over</button>
          <button type="submit" className="wt-button" disabled={busy || !cards.some((card) => card.add)}>{busy ? "Adding…" : "Add my family"}</button>
        </div>
      </form>
    );
  }
  return (
    <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void read())}>
      <label>Describe your family
        <textarea rows={3} required value={text} placeholder="Such as: my husband Raj, our son Aarav who is 8, and my dad" onChange={(event) => setText(event.target.value)} />
      </label>
      <button type="submit" className="wt-button" disabled={busy || !text.trim()}>{busy ? "Reading…" : "Show me"}</button>
    </form>
  );
}
