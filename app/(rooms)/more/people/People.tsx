"use client";

import { useState } from "react";
import { addSomeone, changeRoleOf, changeStanding, linkFor } from "@/app/actions";
import styles from "../more.module.css";
import { JoinLink, Screen, useDo } from "../parts";
import { Describe } from "./Describe";

type Person = {
  id: string;
  name: string;
  role: "owner" | "owner_delegate" | "adult" | "child" | "grandparent";
  joined: boolean;
  me: boolean;
  standing: "here" | "paused" | "removed";
};

const ROLES: Record<Person["role"], string> = {
  owner: "Runs this home",
  owner_delegate: "Helps run this home",
  adult: "Adult",
  child: "Child",
  grandparent: "Grandparent",
};

/** What changes for them, said before it happens. */
const CHANGES = {
  owner_delegate: (name: string) => `${name} will help run this home: invite people, choose what everyone can use, and see private planning.`,
  adult: (name: string) => `${name} will be an adult here, with no blocked subjects and no part in running the home.`,
  child: (name: string) => `${name} will be a child here. Blocked subjects stay away, and everyday things start off until you turn them on.`,
  grandparent: (name: string) => `${name} will be a grandparent here, with no blocked subjects and no part in running the home.`,
};

export function People({ people }: { people: Person[] }) {
  const { run, busy, problem } = useDo();
  const [link, setLink] = useState<{ path: string; name: string } | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("adult");
  const [sure, setSure] = useState<{ person: Person; standing: "paused" | "removed" } | null>(null);
  const [turning, setTurning] = useState<{ person: Person; role: Person["role"] } | null>(null);
  const here = people.filter((person) => person.standing !== "removed");
  const gone = people.filter((person) => person.standing === "removed");
  const hasDelegate = here.some((person) => person.role === "owner_delegate");

  const makeLink = (person: Person) => run(() => linkFor(person.id), ({ path }) => setLink({ path, name: person.name }));
  const change = (person: Person, standing: Person["standing"]) => {
    setLink(null);
    run(() => changeStanding(person.id, standing), () => setSure(null));
  };

  return (
    <Screen title="People" back={{ href: "/more", name: "More" }}>
      {problem}
      {link && <JoinLink {...link} onDone={() => setLink(null)} />}

      {here.length === 1 && <Describe hasPartner={false} known={here.map((person) => person.name)} />}

      <ul className={styles.list}>
        {here.map((person) => (
          <li key={person.id} className={styles.card}>
            <h2>
              {person.name}
              {person.me && " (you)"}
            </h2>
            <p className={styles.quiet}>
              {ROLES[person.role]}
              {person.standing === "paused" ? " · Paused" : !person.joined ? " · Hasn't joined yet" : ""}
            </p>
            {!person.me && person.role !== "owner" && (
              <div className={styles.buttons}>
                {person.standing === "paused" ? (
                  <button type="button" className="wt-button" disabled={busy} onClick={() => change(person, "here")}>
                    Let {person.name} back in
                  </button>
                ) : (
                  <>
                    <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => makeLink(person)}>
                      Make a link
                    </button>
                    <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => setSure({ person, standing: "paused" })}>
                      Pause
                    </button>
                  </>
                )}
                <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => setSure({ person, standing: "removed" })}>
                  Remove
                </button>
              </div>
            )}
            {!person.me && person.role !== "owner" && person.standing === "here" && (
              <div className={styles.choice}>
                <label>
                  In this home, {person.name} is
                  <select value={turning?.person.id === person.id ? turning.role : person.role} disabled={busy} onChange={(event) => setTurning(event.target.value === person.role ? null : { person, role: event.target.value as Person["role"] })}>
                    {(["adult", "child", "grandparent", "owner_delegate"] as const)
                      .filter((each) => each !== "owner_delegate" || !hasDelegate || person.role === "owner_delegate")
                      .map((each) => <option key={each} value={each}>{ROLES[each]}</option>)}
                  </select>
                </label>
              </div>
            )}
            {turning?.person.id === person.id && (
              <div role="group" aria-label={`Change what ${person.name} is?`}>
                <p>{CHANGES[turning.role as keyof typeof CHANGES](person.name)} Everything they made is kept.</p>
                <div className={styles.buttons}>
                  <button type="button" className="wt-button" disabled={busy} onClick={() => run(() => changeRoleOf(person.id, turning.role), () => setTurning(null))}>
                    Change it
                  </button>
                  <button type="button" className="wt-button" data-style="quiet" onClick={() => setTurning(null)}>
                    Not now
                  </button>
                </div>
              </div>
            )}
            {sure?.person.id === person.id && (
              <div role="group" aria-label={`Are you sure about ${person.name}?`}>
                <p>
                  {sure.standing === "paused"
                    ? `${person.name} will be signed out everywhere and can't come in until you let them back.`
                    : `${person.name} will be signed out everywhere and won't be part of this home.`}{" "}
                  Everything they made is kept.
                </p>
                <div className={styles.buttons}>
                  <button type="button" className="wt-button" disabled={busy} onClick={() => change(person, sure.standing)}>
                    {sure.standing === "paused" ? `Pause ${person.name}` : `Remove ${person.name}`}
                  </button>
                  <button type="button" className="wt-button" data-style="quiet" onClick={() => setSure(null)}>
                    Not now
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const added = name.trim();
          run(() => addSomeone({ name: added, role }), ({ path }) => {
            setName("");
            setRole("adult");
            setLink({ path, name: added });
          });
        }}
      >
        <h2>Add someone</h2>
        <label>
          Name
          <input value={name} required maxLength={60} autoComplete="off" onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          They are
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="adult">An adult</option>
            <option value="child">A child</option>
            <option value="grandparent">A grandparent</option>
            {!hasDelegate && <option value="owner_delegate">My partner, who helps run this home</option>}
          </select>
        </label>
        <button type="submit" className="wt-button" disabled={busy}>
          Add and make a link
        </button>
      </form>

      {gone.length > 0 && (
        <>
          <h2>No longer here</h2>
          <ul className={styles.list}>
            {gone.map((person) => (
              <li key={person.id} className={styles.card}>
                <p>{person.name}</p>
                <div className={styles.buttons}>
                  <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => change(person, "here")}>
                    Bring {person.name} back
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Screen>
  );
}
