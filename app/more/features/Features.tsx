"use client";

import { chooseFeature } from "@/app/actions";
import styles from "../more.module.css";
import { Screen, useDo } from "../parts";

type Answer = "on" | "ask" | "off";
type Feature = {
  id: string;
  name: string;
  everyone: Answer;
  people: { id: string; name: string; answer: Answer | null; startsOff: boolean }[];
};

export function Features({ features }: { features: Feature[] }) {
  const { run, busy, problem } = useDo();
  const choose = (feature: Feature, person: string | null) => (event: React.ChangeEvent<HTMLSelectElement>) => {
    const answer = event.target.value || null;
    run(() => chooseFeature(feature.id, person, answer));
  };
  return (
    <Screen title="What everyone can use" back={{ href: "/more", name: "More" }}>
      <p className={styles.quiet}>
        Turning something off keeps what was already made. It can still be opened, but not changed. “Ask first” means someone
        needs a yes from you before starting something new.
      </p>
      {problem}
      <ul className={styles.list}>
        {features.map((feature) => (
          <li key={feature.id} className={`${styles.card} ${styles.choice}`}>
            <h2>{feature.name}</h2>
            <label>
              Everyone
              <select aria-label={`${feature.name} for everyone`} value={feature.everyone} disabled={busy} onChange={choose(feature, null)}>
                <option value="on">On</option>
                <option value="ask">Ask first</option>
                <option value="off">Off</option>
              </select>
            </label>
            {feature.everyone !== "off" && (
              <details>
                <summary>Choose for one person</summary>
                <div className={styles.choice}>
                  {feature.people.map((person) => (
                    <label key={person.id}>
                      {person.name}
                      <select aria-label={`${feature.name} for ${person.name}`} value={person.answer ?? ""} disabled={busy} onChange={choose(feature, person.id)}>
                        <option value="">{person.startsOff ? "Off, as children start" : "Same as everyone"}</option>
                        <option value="on">On</option>
                        <option value="ask">Ask first</option>
                        <option value="off">Off</option>
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>
    </Screen>
  );
}
