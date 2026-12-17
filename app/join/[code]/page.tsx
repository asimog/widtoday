import type { Metadata } from "next";
import { database } from "@/server/platform/database";
import { whoseLink } from "@/server/people/join";
import styles from "@/app/(rooms)/front-door.module.css";
import { JoinButton } from "./JoinButton";

// The address holds the code, so it is never passed on to another site.
export const metadata: Metadata = { referrer: "no-referrer" };

/** Looking at a link doesn't use it up, so a message app that previews links can't spoil it. */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const person = await whoseLink(await database(), code);
  return (
    <main className={styles.page}>
      {person ? (
        <>
          <h1>Hello, {person.name}</h1>
          <p>This opens your own home on this device.</p>
          <JoinButton code={code} />
        </>
      ) : (
        <>
          <h1>This link doesn&apos;t work any more</h1>
          <p>It has already been used, or it has run out. Ask for a new one.</p>
        </>
      )}
    </main>
  );
}
