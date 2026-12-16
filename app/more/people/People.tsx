"use client";

import { useState } from "react";
import { addSomeone, changeStanding, linkFor } from "@/app/actions";
import styles from "../more.module.css";
import { JoinLink, Screen, useDo } from "../parts";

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

export function People({ people }: { people: Person[] }) {
  const { run, busy, problem } = useDo();
  const [link, setLink] = useState<{ path: string; name: string } | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("adult");
  const [sure, setSure] = useState<{ person: Person; standing: "paused" | "removed" } | null>(null);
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
