import { page, signedInPerson } from "@/app/session";
import { seeActivity } from "@/server/permissions/settings";
import styles from "../more.module.css";
import { Screen } from "../parts";

type Entry = Awaited<ReturnType<typeof seeActivity>>[number];

function sentence({ action, by, person, kind }: Entry) {
  const other = person ?? "someone";
  switch (action) {
    case "joined":
      return `${by} signed in on a new device`;
    case "invited":
      return `${by} made a link for ${other}`;
    case "paused":
      return `${by} paused ${other}`;
    case "welcomed_back":
      return `${by} let ${other} back in`;
    case "removed":
      return `${by} removed ${other}`;
    case "signed_out_device":
      return `${by} signed out of a device`;
    case "shared":
      return `${by} shared a ${kind ?? "thing"} with ${other}`;
    case "added_to_home":
      return `${by} put a ${kind ?? "thing"} on ${other}'s home`;
    case "changed_feature":
      return `${by} changed what ${person ?? "everyone"} can use`;
    case "changed_role":
      return `${by} changed what ${other} is in the home`;
    case "agreed":
      return `${by} said yes to ${other}`;
    case "refused":
      return `${by} said no to ${other}`;
    default:
      return `${by} changed something`;
  }
}

export default async function ActivityPage() {
  const { person } = await signedInPerson();
  const entries = await page((session) => seeActivity(session, {}));
  const when = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: person.household.timeZone,
  });
  return (
    <Screen title="What has happened" back={{ href: "/more", name: "More" }}>
      <p className={styles.quiet}>Who did what. It never shows what was inside anything.</p>
      {entries.length === 0 && <p>Nothing yet.</p>}
      <ul className={styles.list}>
        {entries.map((entry) => (
          <li key={entry.id} className={styles.card}>
            <p>{sentence(entry)}</p>
            <p className={styles.quiet}>{when.format(entry.at)}</p>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
