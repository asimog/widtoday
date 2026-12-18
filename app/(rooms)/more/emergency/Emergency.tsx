"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Phone } from "lucide-react";
import { appAction, type Done } from "@/app/shell/app-action";
import { AppSheet } from "@/app/shell/AppSheet";
import { useAsk } from "@/app/shell/AskProvider";
import { ShareSheet } from "@/app/shell/ShareSheet";
import { Screen } from "../parts";
import styles from "../more.module.css";
import type { Card, Contact } from "./important";

type Person = { id: string; name: string; me: boolean };
type Props = { contacts: Contact[]; cards: Card[]; medicines: { id: string; name: string; dose: string; who: string }[]; people: Person[]; mayAdd: boolean };

const FACTS = [["blood_group", "Blood group"], ["allergies", "Allergies"], ["conditions", "Conditions"], ["doctor", "Doctor"], ["hospital", "Hospital"]] as const;

/** Who to call, in order, and one clear page about each person. Each card is seen only by who its owner chose. */
export function Emergency({ contacts, cards, medicines, people, mayAdd }: Props) {
  const router = useRouter();
  const { say } = useAsk();
  const [contact, setContact] = useState<Contact | "new" | null>(null);
  const [card, setCard] = useState<Card | "new" | null>(null);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);
  const nameOf = (id: string) => people.find((each) => each.id === id)?.name ?? "";
  const others = people.filter((each) => !each.me);
  const urgent = contacts.filter((each) => each.emergency);
  const rest = contacts.filter((each) => !each.emergency);
  const then = (done: Done<unknown>) => (done.ok ? (setContact(null), setCard(null), router.refresh()) : say(done.message));
  const putAway = (id: string) => void appAction("put_away", { id }).then(then);

  const entry = (each: Contact) => (
    <li key={each.id} className={styles.card}>
      <a className={styles.call} href={`tel:${each.phone.replace(/[^\d+*#]/g, "")}`}>
        <Phone aria-hidden />
        <span>
          <strong>{each.name}</strong>
          {each.what_for && <small>{each.what_for}</small>}
          <small>{each.phone}</small>
        </span>
      </a>
      {each.mayChange && (
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setContact(each)}>Change <span className={styles.hidden}>{each.name}</span></button>
          {each.mine && <button type="button" className="wt-button" data-style="quiet" onClick={() => setSharing(each)}>Who can see it</button>}
        </div>
      )}
    </li>
  );

  return (
    <Screen title="Who to call, and what to know" back={{ href: "/more", name: "More" }}>
      <h2>In an emergency</h2>
      {urgent.length ? <ol className={styles.list}>{urgent.map(entry)}</ol> : <p className={styles.quiet}>Nobody is listed yet.</p>}
      {rest.length > 0 && (
        <>
          <h2>Other people to call</h2>
          <ul className={styles.list}>{rest.map(entry)}</ul>
        </>
      )}
      {mayAdd && <button type="button" className="wt-button" onClick={() => setContact("new")}>Add someone to call</button>}

      <h2>What to know</h2>
      {!cards.length && <p className={styles.quiet}>No cards yet. A card holds someone&apos;s blood group, allergies, conditions and doctor.</p>}
      <ul className={styles.list}>
        {cards.map((each) => {
          const taking = medicines.filter((one) => one.who === nameOf(each.person));
          return (
            <li key={each.id} className={styles.card}>
              <h3>{nameOf(each.person) || each.name}</h3>
              <dl className={styles.facts}>
                {FACTS.filter(([key]) => each[key]).map(([key, label]) => (
                  <div key={key}><dt>{label}</dt><dd>{each[key]}</dd></div>
                ))}
                {taking.length > 0 && <div><dt>Medicines</dt><dd>{taking.map((one) => `${one.name} (${one.dose})`).join(", ")}</dd></div>}
              </dl>
              {each.mayChange && (
                <div className={styles.buttons}>
                  <button type="button" className="wt-button" data-style="quiet" onClick={() => setCard(each)}>Change</button>
                  {each.mine && <button type="button" className="wt-button" data-style="quiet" onClick={() => setSharing({ id: each.id, name: `${nameOf(each.person) || each.name}'s card` })}>Who can see it</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {mayAdd && <button type="button" className="wt-button" data-style="quiet" onClick={() => setCard("new")}>Add a card</button>}

      {contact && (
        <ContactForm
          key={contact === "new" ? "new" : contact.id} contact={contact === "new" ? null : contact} next={Math.min(20, Math.max(0, ...urgent.map((each) => each.emergency!)) + 1)}
          onClose={() => setContact(null)} onDone={then} onAway={putAway}
        />
      )}
      {card && <CardForm key={card === "new" ? "new" : card.id} card={card === "new" ? null : card} people={people} onClose={() => setCard(null)} onDone={then} onAway={putAway} />}
      {sharing && <ShareSheet id={sharing.id} title={sharing.name} people={others} opened onClose={() => setSharing(null)} />}
    </Screen>
  );
}

type Form = { onClose: () => void; onDone: (done: Done<unknown>) => void; onAway: (id: string) => void };

/** Only what was filled in. */
const written = (details: Record<string, unknown>) => Object.fromEntries(Object.entries(details).filter(([, value]) => value !== null));

function ContactForm({ contact, next, onClose, onDone, onAway }: { contact: Contact | null; next: number } & Form) {
  const [name, setName] = useState(contact?.name ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [what, setWhat] = useState(contact?.what_for ?? "");
  const [urgent, setUrgent] = useState(contact ? Boolean(contact.emergency) : true);
  const [order, setOrder] = useState(contact?.emergency ?? next);
  const save = async () => {
    const details = { phone: phone.trim(), what_for: what.trim() || null, emergency: urgent ? order : null };
    onDone(
      contact
        ? await appAction("change_creation", { kind: "contact", id: contact.id, name, details }, { [contact.id]: contact.version })
        : await appAction("make_creation", { kind: "contact", name, details: written(details), share_with: [{ person: "everyone", can: "see" }] }),
    );
  };
  return (
    <AppSheet opened onClose={onClose} label="Someone to call">
      <form className={styles.sheet_form} onSubmit={(event) => (event.preventDefault(), void save())}>
        <h2>{contact ? contact.name : "Add someone to call"}</h2>
        <label>Name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Phone number<input required type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label>What for, if you like<input maxLength={120} placeholder="Such as: Grandad's doctor" value={what} onChange={(event) => setWhat(event.target.value)} /></label>
        <label className={styles.tick}><input type="checkbox" checked={urgent} onChange={(event) => setUrgent(event.target.checked)} /> Call in an emergency</label>
        {urgent && <label>Their place in the order<input required type="number" min={1} max={20} value={order} onChange={(event) => setOrder(Number(event.target.value))} /></label>}
        {!contact && <p className={styles.quiet}>Everyone at home will see this.</p>}
        <div className={styles.buttons}>
          <button type="submit" className="wt-button">Keep it</button>
          <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Not now</button>
          {contact?.mine && <button type="button" className="wt-button" data-style="quiet" onClick={() => onAway(contact.id)}>Put it away</button>}
        </div>
      </form>
    </AppSheet>
  );
}

function CardForm({ card, people, onClose, onDone, onAway }: { card: Card | null; people: Person[] } & Form) {
  const [person, setPerson] = useState(card?.person ?? people.find((each) => each.me)!.id);
  const [facts, setFacts] = useState<Record<string, string>>(() => Object.fromEntries(FACTS.map(([key]) => [key, card?.[key] ?? ""])));
  const [share, setShare] = useState(false);
  const save = async () => {
    const details = { person, ...Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, value.trim() || null])) };
    // Nothing is kept about someone without them seeing it.
    const them = people.find((each) => each.id === person)?.me ? [] : [{ person, can: "change" }];
    const name = `About ${people.find((each) => each.id === person)?.name ?? "someone"}`;
    onDone(
      card
        ? await appAction("change_creation", { kind: "about_person", id: card.id, details }, { [card.id]: card.version })
        : await appAction("make_creation", { kind: "about_person", name, details: written(details), share_with: [...them, ...(share ? [{ person: "everyone", can: "see" }] : [])] }),
    );
  };
  return (
    <AppSheet opened onClose={onClose} label="What to know about someone">
      <form className={styles.sheet_form} onSubmit={(event) => (event.preventDefault(), void save())}>
        <h2>What to know about {people.find((each) => each.id === person)?.name ?? "someone"}</h2>
        {!card && (
          <label>
            Who it is about
            <select value={person} onChange={(event) => setPerson(event.target.value)}>
              {people.map((each) => <option key={each.id} value={each.id}>{each.me ? `${each.name} (you)` : each.name}</option>)}
            </select>
          </label>
        )}
        {FACTS.map(([key, label]) => (
          <label key={key}>{label}<input maxLength={key === "blood_group" ? 10 : 200} value={facts[key]} onChange={(event) => setFacts({ ...facts, [key]: event.target.value })} /></label>
        ))}
        <p className={styles.quiet}>It is shown exactly as you write it. Nothing here is medical advice.</p>
        {!card && <label className={styles.tick}><input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} /> Let everyone at home see it</label>}
        {!card && !people.find((each) => each.id === person)?.me && <p className={styles.quiet}>{people.find((each) => each.id === person)?.name} will see it too, and can change it.</p>}
        <div className={styles.buttons}>
          <button type="submit" className="wt-button">Keep it</button>
          <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Not now</button>
          {card?.mine && <button type="button" className="wt-button" data-style="quiet" onClick={() => onAway(card.id)}>Put it away</button>}
        </div>
      </form>
    </AppSheet>
  );
}
