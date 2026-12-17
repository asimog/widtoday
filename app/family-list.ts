import { listHousehold } from "@/server/people/manage";
import type { Session } from "@/server/people";

/** Everyone else at home, for choosing who to share something with. */
export const familyToShareWith = async (session: Session) => (await listHousehold(session, {})).filter((each) => !each.me).map(({ id, name }) => ({ id, name }));
