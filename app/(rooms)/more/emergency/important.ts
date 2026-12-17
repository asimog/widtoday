import type { Session } from "@/server/people";
import { creationActions } from "@/server/records/creations";
import { listMedicines } from "@/server/records/medicines";

type Owned = { id: string; name: string; version: number; mine: boolean; mayChange: boolean };
export type Contact = Owned & { phone: string; what_for?: string; emergency?: number };
export type Card = Owned & { person: string; blood_group?: string; allergies?: string; conditions?: string; doctor?: string; hospital?: string };

/** Who to call and what to know, as far as this person may see it. Someone who was shown a card can open it even if they can't add one. */
export async function importantThings(session: Session) {
  const contacts = (await creationActions.contact.list(session, {})) as unknown as Contact[];
  return {
    contacts: contacts.toSorted((a, b) => (a.emergency ?? 99) - (b.emergency ?? 99) || a.name.localeCompare(b.name)),
    cards: (await creationActions.about_person.list(session, {})) as unknown as Card[],
    medicines: (await listMedicines(session, {})).filter((each) => !each.stopped).map(({ id, name, dose, who }) => ({ id, name, dose, who })),
  };
}

export async function anythingToKnow(session: Session) {
  const { contacts, cards } = await importantThings(session);
  return contacts.length + cards.length > 0;
}
