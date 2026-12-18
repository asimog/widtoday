import { eq } from "drizzle-orm";
import { isOwnPhoto } from "@/server/files";
import { guarded } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import { people } from "./tables";

const feature = "household";

/** What someone shows of themselves: their name, their picture and the username they sign in with. */
export const myProfile = guarded({ name: "see_my_profile", feature, kind: "read" }, async ({ db, person }) => {
  const [found] = await db.select({ name: people.name, photo: people.photo, username: people.username }).from(people).where(eq(people.id, person.id));
  return { name: found!.name, photo: found!.photo, username: found!.username, role: person.role };
});

/** Someone changes the name everyone at home sees. */
export const setMyName = guarded({ name: "set_my_name", feature, kind: "save" }, async ({ db, person }, input: { name: string }) => {
  const name = input.name.trim();
  if (!name || name.length > 60) throw new NotValid("Write a name, in up to 60 letters.");
  await db.update(people).set({ name }).where(eq(people.id, person.id));
  return { name };
});

/** Someone chooses a photo they uploaded as their picture, or goes back to their drawn face. */
export const setMyPhoto = guarded({ name: "set_my_photo", feature, kind: "save" }, async ({ db, person }, input: { photo: string | null }) => {
  if (input.photo && !(await isOwnPhoto(db, person.id, input.photo))) throw new NotValid("That photo can't be used.");
  await db.update(people).set({ photo: input.photo }).where(eq(people.id, person.id));
  return { photo: input.photo };
});
