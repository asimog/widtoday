import Link from "next/link";
import { signedInPerson } from "@/app/session";
import styles from "./more.module.css";
import { Screen } from "./parts";

export default async function MorePage() {
  const { person } = await signedInPerson();
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  const places = [
    ...(runsHousehold
      ? [
          { href: "/more/people", name: "People" },
          { href: "/more/features", name: "What everyone can use" },
          { href: "/more/activity", name: "What has happened" },
        ]
      : []),
    { href: "/more/devices", name: "Where you're signed in" },
  ];
  return (
    <Screen title="More" back={{ href: "/", name: "Home" }}>
      <ul className={styles.list}>
        {places.map(({ href, name }) => (
          <li key={href} className={styles.card}>
            <Link href={href}>{name}</Link>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
