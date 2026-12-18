import Link from "next/link";
import { Activity, Archive, Baby, BookOpenCheck, ChevronRight, CircleUserRound, HeartHandshake, MonitorSmartphone, PhoneCall, Pill, Search, SlidersHorizontal, Sparkles, Users, Wallet } from "lucide-react";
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
  const groups = [
    {
      name: "For you",
      places: [
        { href: "/more/profile", name: "Profile", Icon: CircleUserRound, colour: "blue" },
        { href: "/find", name: "Find something", Icon: Search, colour: "blue" },
        ...(has.has("information") || (await anythingToKnow(session)) ? [{ href: "/more/emergency", name: "Who to call, and what to know", Icon: PhoneCall, colour: "red" }] : []),
        ...(has.has("medicines") || has.has("checkins") ? [{ href: "/more/care", name: "Medicines and check-ins", Icon: Pill, colour: "green" }] : []),
        ...(has.has("information") ? [{ href: "/family/knows", name: "What our home knows", Icon: BookOpenCheck, colour: "blue" }] : []),
        // Absent, not marked as refused, for everyone who can't have it.
        ...(has.has("planning") ? [{ href: "/more/planning", name: "What if I died today?", Icon: HeartHandshake, colour: "purple" }] : []),
        { href: "/more/you", name: "Made for you", Icon: Sparkles, colour: "purple" },
        { href: "/more/away", name: "Put away", Icon: Archive, colour: "grey" },
        { href: "/more/devices", name: "Where you're signed in", Icon: MonitorSmartphone, colour: "grey" },
      ],
    },
    ...(runsHousehold
      ? [{
          name: "Running the home",
          places: [
            { href: "/more/people", name: "People", Icon: Users, colour: "blue" },
            { href: "/more/features", name: "What everyone can use", Icon: SlidersHorizontal, colour: "blue" },
            { href: "/more/children", name: "Children", Icon: Baby, colour: "orange" },
            { href: "/more/activity", name: "What has happened", Icon: Activity, colour: "green" },
            { href: "/more/house", name: "Spending and backup", Icon: Wallet, colour: "grey" },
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
          <ul className={styles.rows}>
            {group.places.map(({ href, name, Icon, colour }) => (
              <li key={href}><Link href={href}><i aria-hidden data-colour={colour}><Icon /></i>{name}<ChevronRight aria-hidden /></Link></li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
