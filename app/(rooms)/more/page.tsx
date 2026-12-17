import Link from "next/link";
import { signedInPerson } from "@/app/session";
import { database } from "@/server/platform/database";
import { featuresFor } from "@/server/permissions/guard";
import { anythingToKnow } from "./emergency/important";
import styles from "./more.module.css";

export default async function MorePage() {
  const { session, person } = await signedInPerson();
  const has = new Set((await featuresFor(await database(), person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  const groups = [
    {
      name: "For you",
      places: [
        { href: "/find", name: "Find something" },
        ...(has.has("information") || (await anythingToKnow(session)) ? [{ href: "/more/emergency", name: "Who to call, and what to know" }] : []),
        ...(has.has("medicines") || has.has("checkins") ? [{ href: "/more/care", name: "Medicines and check-ins" }] : []),
        ...(has.has("memories") ? [{ href: "/more/photos", name: "Photos" }] : []),
        // Absent, not marked as refused, for everyone who can't have it.
        ...(has.has("planning") ? [{ href: "/more/planning", name: "What if I died today?" }] : []),
        { href: "/more/you", name: "Made for you" },
        { href: "/more/away", name: "Put away" },
        { href: "/more/devices", name: "Where you're signed in" },
      ],
    },
    ...(runsHousehold
      ? [{
          name: "Running the home",
          places: [
            { href: "/more/people", name: "People" },
            { href: "/more/features", name: "What everyone can use" },
            { href: "/more/children", name: "Children" },
            { href: "/more/activity", name: "What has happened" },
            { href: "/more/house", name: "Spending and backup" },
          ],
        }]
      : []),
  ];
  return (
    <main className={styles.screen}>
      <h1>More</h1>
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name} className={styles.group}>
          <h2>{group.name}</h2>
          <ul className={styles.list}>
            {group.places.map(({ href, name }) => (
              <li key={href} className={styles.card}><Link href={href}>{name}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
