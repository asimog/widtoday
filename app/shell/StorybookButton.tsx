"use client";

import { useEffect, useState } from "react";
import { appAction } from "./app-action";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

type Stands = { state: "free" | "waiting" | "there" | "kept_off"; mayTakeOff: boolean };

/** Puts something on the shelf everyone shares, or asks the person who made it. */
export function StorybookButton({ id }: { id: string }) {
  const { say } = useAsk();
  const [now, setNow] = useState<Stands | null>(null);
  const [count, again] = useState(0);
  useEffect(() => {
    let gone = false;
    void appAction<Stands>("on_storybook", { id }).then((done) => !gone && done.ok && setNow(done.result));
    return () => void (gone = true);
  }, [count, id]);
  const act = (name: string, words: (result: { waiting?: boolean }) => string) =>
    void appAction<{ waiting?: boolean }>(name, { id }).then((done) => {
      say(done.ok ? words(done.result) : done.message);
      again((times) => times + 1);
    });
  if (!now || now.state === "kept_off") return null;
  if (now.state === "waiting") return <p className={styles.quiet}>Offered to the Family Storybook. The person who made it decides.</p>;
  if (now.state === "there") {
    if (!now.mayTakeOff) return <p className={styles.quiet}>It stands in the Family Storybook.</p>;
    return (
      <button type="button" className="wt-button" data-style="quiet" onClick={() => act("leave_storybook", () => "It's off the shelf. It's still shared with everyone until that is changed.")}>
        Take it off the Family Storybook
      </button>
    );
  }
  return (
    <button type="button" className="wt-button" data-style="quiet" onClick={() => act("offer_to_storybook", ({ waiting }) => (waiting ? "We've asked the person who made it." : "It's in the Family Storybook now. Everyone at home can open it."))}>
      Put it in the Family Storybook
    </button>
  );
}
