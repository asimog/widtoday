import { page, signedInPerson } from "@/app/session";
import { myDevices } from "@/server/people/manage";
import { Devices } from "./Devices";

export default async function DevicesPage() {
  const { person } = await signedInPerson();
  const devices = await page((session) => myDevices(session, {}));
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: person.household.timeZone });
  return (
    <Devices
      me={{ id: person.id, name: person.name }}
      devices={devices.map(({ since, lastUsed, ...each }) => ({ ...each, since: day.format(since), lastUsed: day.format(lastUsed) }))}
    />
  );
}
