import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ART } from "@/components/art/surfaces";
import { MORE_SIGNS, type MoreSignName } from "@/components/icons/home-signs";
import { signedInPerson } from "@/app/session";
import { database } from "@/server/platform/database";
import { featuresFor } from "@/server/permissions/guard";
import { anythingToKnow } from "./emergency/important";
import { ThemeToggle } from "@/app/shell/ThemeMode";
import styles from "./more.module.css";

export default async function MorePage() {
  const { session, person } = await signedInPerson();
  const has = new Set((await featuresFor(await database(), person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  const groups: { name: string; places: { href: string; name: string; sign: MoreSignName; colour: string }[] }[] = [
    {
      name: "For you",
      places: [
        { href: "/more/profile", name: "Profile", sign: "profile", colour: "blue" },
        { href: "/find", name: "Find something", sign: "find", colour: "blue" },
        ...(has.has("information") || (await anythingToKnow(session)) ? [{ href: "/more/emergency", name: "Who to call, and what to know", sign: "call" as const, colour: "red" }] : []),
        ...(has.has("medicines") || has.has("checkins") ? [{ href: "/more/care", name: "Medicines and check-ins", sign: "medicines" as const, colour: "green" }] : []),
        ...(has.has("information") ? [{ href: "/family/knows", name: "What our home knows", sign: "knows" as const, colour: "blue" }] : []),
        // Absent, not marked as refused, for everyone who can't have it.
        ...(has.has("planning") ? [{ href: "/more/planning", name: "What if I died today?", sign: "planning" as const, colour: "purple" }] : []),
        { href: "/more/you", name: "Made for you", sign: "made", colour: "purple" },
        { href: "/more/away", name: "Put away", sign: "away", colour: "grey" },
        { href: "/more/devices", name: "Where you're signed in", sign: "devices", colour: "grey" },
      ],
    },
    ...(runsHousehold
      ? [{
          name: "Running the home",
          places: [
            { href: "/more/people", name: "People", sign: "people" as const, colour: "blue" },
            { href: "/more/features", name: "What everyone can use", sign: "features" as const, colour: "blue" },
            { href: "/more/children", name: "Children", sign: "children" as const, colour: "orange" },
            { href: "/more/activity", name: "What has happened", sign: "activity" as const, colour: "green" },
            { href: "/more/house", name: "Spending and backup", sign: "money" as const, colour: "grey" },
          ],
        }]
      : []),
  ];
  return (
    <main className={styles.screen}>
      <h1>More</h1>
      <ThemeToggle className={styles.look} />
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name} className={styles.group}>
          <h2>{group.name}</h2>
          <ul className={styles.rows} data-art={ART.rows}>
            {group.places.map(({ href, name, sign, colour }) => {
              const Sign = MORE_SIGNS[sign];
              return <li key={href}><Link href={href}><i aria-hidden data-colour={colour}><Sign /></i>{name}<ChevronRight aria-hidden /></Link></li>;
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
