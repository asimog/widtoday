import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { lockHousehold } from "@/server/people";
import { database, type Database } from "@/server/platform/database";
import { files as store } from "@/server/platform/files";
import { canEncrypt, decrypt, encrypt } from "@/server/platform/secrets";
import { logFailure } from "@/server/log";
import { createThing, EVERYONE, guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { things } from "@/server/permissions/things";
import { index } from "@/server/search/entries";
import { isAllowed, looksRight, plainType, tooBig, type FileKind } from "./kinds";
import { files } from "./tables";

const feature = "modules";
const keyOf = (file: { householdId: string; id: string }, part: "file" | "preview" = "file") => `${file.householdId}/${file.id}/${part}`;

export type NewFile = {
  kind: FileKind;
  type: string;
  bytes: number;
  previewType?: string;
  previewBytes?: number;
  width?: number;
  height?: number;
  seconds?: number;
  caption?: string | null;
  takenAt?: string | null;
  place?: string | null;
  share_with?: Share[];
};

/** How much the household and one person have stored, and how much they may. */
async function stored(db: Database, householdId: string, personId: string) {
  const size = sql<number>`coalesce(sum(${files.bytes} + ${files.previewBytes}), 0)::float8`;
  const [all] = await db
    .select({ household: size, person: sql<number>`coalesce(sum(${files.bytes} + ${files.previewBytes}) filter (where ${files.ownerId} = ${personId}), 0)::float8` })
    .from(files)
    .where(eq(files.householdId, householdId));
  return all!;
}

export const storageUsed = guarded({ name: "see_storage", feature, kind: "read" }, async ({ db, person }) => {
  const { household, person: mine } = await stored(db, person.household.id, person.id);
  const { householdStorageBytes, personStorageBytes, storageWarningShare } = limits();
  return {
    household: { used: household, most: householdStorageBytes, nearlyFull: household >= householdStorageBytes * storageWarningShare },
    mine: { used: mine, most: personStorageBytes, nearlyFull: mine >= personStorageBytes * storageWarningShare },
  };
});

/**
 * The first of three steps: says what is coming and gets somewhere to send it. The file can't be
 * opened by anyone until `finishUpload` has looked at what really arrived.
 */
export const startUpload = guarded(
  { name: "add_file", feature, kind: "save" },
  async (context, input: NewFile) => {
    const { db, person } = context;
    const type = plainType(input.type);
    if (!isAllowed(input.kind, type)) throw new NotValid("That kind of file can't be added here.");
    const problem = tooBig(input.kind, input.bytes, input.seconds);
    if (problem) throw new NotValid(problem);
    if (input.kind === "document" && !canEncrypt()) throw new NotValid("Documents can't be kept safely here yet. The person who runs this home needs to set that up.");
    const previewBytes = input.previewBytes ?? 0;
    const previewType = previewBytes ? plainType(input.previewType ?? "") : null;
    if (previewType && (input.kind === "document" || !isAllowed("photo", previewType))) throw new NotValid("The small preview can't be used.");
    if (previewBytes > limits().photoPreviewBytes * 4) throw new NotValid("The small preview is too big.");

    // One at a time for each household, so two uploads can't both fit in the last bit of space.
    await lockHousehold(db, person.household.id);
    const now = await stored(db, person.household.id, person.id);
    const more = input.bytes + previewBytes;
    if (now.household + more > limits().householdStorageBytes) throw new NotValid("Your home's storage is full. Put some things away first.");
    if (now.person + more > limits().personStorageBytes) throw new NotValid("Your storage is full. Put some things away first.");

    // Every photo is shared with everyone at home. Other files stay as the person chose.
    const shareWith = input.kind === "photo" && !input.share_with?.some((share) => share.person === EVERYONE)
      ? [...(input.share_with ?? []), { person: EVERYONE, can: "see" as const }]
      : input.share_with;
    const id = await createThing(context, input.kind, shareWith);
    const file = {
      id,
      householdId: person.household.id,
      ownerId: person.id,
      kind: input.kind,
      type,
      bytes: input.bytes,
      previewType,
      previewBytes,
      width: input.width,
      height: input.height,
      seconds: input.seconds && Math.round(input.seconds),
      caption: input.caption?.trim() || null,
      takenAt: input.takenAt ? new Date(input.takenAt) : null,
      place: input.place?.trim() || null,
    };
    await db.insert(files).values(file);
    const seconds = limits().uploadMinutes * 60;
    return {
      id,
      // A document comes through us, so it is encrypted before it is stored.
      file: input.kind === "document" ? null : await store().uploadTo(keyOf(file), type, input.bytes, seconds),
      preview: previewType ? await store().uploadTo(keyOf(file, "preview"), previewType, previewBytes, seconds) : null,
    };
  },
);

async function waiting({ db, person }: Context, id: string) {
  const tooOld = sql`now() - make_interval(mins => ${limits().uploadMinutes})`;
  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.ownerId, person.id), eq(files.state, "waiting"), sql`${files.createdAt} > ${tooOld}`));
  if (!file) throw new NotFound();
  return file;
}

/** Takes the file itself, when the store has nowhere for the browser to send it. */
export const receiveUpload = guarded(
  { name: "send_file", feature, kind: "save" },
  async (context, input: { id: string; part: "file" | "preview"; body: Uint8Array }) => {
    const file = await waiting(context, input.id);
    const expected = input.part === "file" ? file.bytes : file.previewBytes;
    if (input.body.byteLength !== expected) throw new NotValid("The file didn't arrive whole. Try again.");
    const secret = file.kind === "document";
    await store().put(keyOf(file, input.part), secret ? encrypt(input.body) : input.body, secret ? "application/octet-stream" : input.part === "file" ? file.type : file.previewType!);
    return {};
  },
);

async function wholeDocument(key: string) {
  const found = await store().read(key);
  if (!found) return null;
  return decrypt(new Uint8Array(await new Response(found.body).arrayBuffer()));
}

async function firstBytes(key: string, secret = false) {
  if (secret) {
    const plain = await wholeDocument(key);
    return plain && { head: plain.subarray(0, 16), bytes: plain.byteLength };
  }
  const found = await store().read(key, { start: 0, end: 15 });
  if (!found) return null;
  const chunks: number[] = [];
  for (const reader = found.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (value) chunks.push(...value.subarray(0, 16 - chunks.length));
    if (done || chunks.length >= 16) {
      await reader.cancel();
      break;
    }
  }
  return { head: new Uint8Array(chunks), bytes: found.bytes };
}

/** Looks at what really arrived, and only then lets it be opened. */
export const finishUpload = guarded(
  { name: "finish_file", feature, kind: "save" },
  async (context, { id }: { id: string }) => {
    const file = await waiting(context, id);
    const arrived = await firstBytes(keyOf(file), file.kind === "document");
    if (!arrived) throw new NotValid("The file didn't arrive. Try again.");
    const preview = file.previewBytes ? await firstBytes(keyOf(file, "preview")) : null;
    const right =
      arrived.bytes === file.bytes &&
      looksRight(file.kind, file.type, arrived.head) &&
      (!file.previewBytes || (preview?.bytes === file.previewBytes && looksRight("photo", file.previewType!, preview.head)));
    // It stays waiting, so nobody can open it, and the daily tidy takes it away.
    if (!right) throw new NotValid("That file isn't what it says it is, so it wasn't added.");
    await context.db.update(files).set({ state: "ready" }).where(eq(files.id, id));
    await index(context, { id, kind: file.kind, title: file.caption ?? "", words: [file.place] });
    return { id };
  },
);

const ready = (id: string) => and(eq(files.id, id), eq(files.state, "ready"));

/** A ready photo this person uploaded, for their own picture. */
export async function isOwnPhoto(db: Database, ownerId: string, id: string) {
  const [found] = await db.select({ id: files.id }).from(files).where(and(ready(id), eq(files.ownerId, ownerId), eq(files.kind, "photo")));
  return Boolean(found);
}

/** Opens a file. Every view comes through here, so its address alone never opens it. */
export const openFile = guarded(
  {
    name: "open_file",
    feature,
    kind: "read",
    touches: async (input: { id: string; preview?: boolean; range?: { start: number; end?: number } }) => ({ id: input.id, access: "see" }),
  },
  async ({ db }, { id, preview, range }) => {
    const [file] = await db.select().from(files).where(ready(id));
    if (!file) throw new NotFound();
    if (file.kind === "document") {
      const plain = await wholeDocument(keyOf(file));
      if (!plain) throw new NotFound();
      return { body: new Response(plain as BodyInit).body!, bytes: plain.byteLength, type: file.type, partial: false };
    }
    const small = preview && file.previewBytes > 0;
    const found = await store().read(keyOf(file, small ? "preview" : "file"), small ? undefined : range);
    if (!found) throw new NotFound();
    return { ...found, type: small ? file.previewType! : file.type, partial: !small && range !== undefined };
  },
);

/** Files this person may see, newest first: for albums, slideshows and choosing a picture. */
export const myFiles = guarded(
  { name: "see_files", feature, kind: "read" },
  async ({ db, mayUse }, input: { kinds?: FileKind[]; ids?: string[]; before?: string }) => {
    const found = await db
      .select()
      .from(files)
      .where(
        and(
          mayUse(files.id, "see"),
          eq(files.state, "ready"),
          input.kinds?.length ? inArray(files.kind, input.kinds) : undefined,
          input.ids ? (input.ids.length ? inArray(files.id, input.ids) : sql`false`) : undefined,
          input.before ? lt(files.createdAt, new Date(input.before)) : undefined,
        ),
      )
      .orderBy(desc(sql`coalesce(${files.takenAt}, ${files.createdAt})`))
      .limit(limits().itemsPerPage);
    return found.map(({ id, kind, caption, place, width, height, seconds, takenAt, createdAt, version }) => ({
      id, kind, caption, place, width, height, seconds, version, at: takenAt ?? createdAt,
    }));
  },
);

export const describeFile = guarded(
  {
    name: "describe_file",
    feature,
    kind: "save",
    touches: async (input: { id: string; caption?: string | null; place?: string | null; takenAt?: string | null }) => ({ id: input.id, access: "change" }),
  },
  async (context, { id, caption, place, takenAt }) => {
    const { db, expectVersion } = context;
    const [file] = await db.select().from(files).where(ready(id)).for("update");
    if (!file) throw new NotFound();
    expectVersion(id, file.version);
    const next = {
      caption: caption === undefined ? file.caption : caption?.trim() || null,
      place: place === undefined ? file.place : place?.trim() || null,
      takenAt: takenAt === undefined ? file.takenAt : takenAt ? new Date(takenAt) : null,
      version: file.version + 1,
    };
    await db.update(files).set(next).where(eq(files.id, id));
    await index(context, { id, kind: file.kind, title: next.caption ?? "", words: [next.place] });
    return { id, version: next.version };
  },
);

/**
 * Part of the daily tidy: takes away files that never finished arriving, and those whose time for
 * being brought back has passed. Says how many, and how many it couldn't remove.
 */
export async function tidyFiles(): Promise<{ removed: number; failed: number }> {
  const db = await database();
  const { uploadMinutes, daysToKeepDeleted } = limits();
  const old = await db
    .select({ id: files.id, householdId: files.householdId, previewBytes: files.previewBytes })
    .from(files)
    .innerJoin(things, eq(things.id, files.id))
    .where(
      or(
        and(eq(files.state, "waiting"), sql`${files.createdAt} < now() - make_interval(mins => ${uploadMinutes})`),
        sql`${things.deletedAt} < now() - make_interval(days => ${daysToKeepDeleted})`,
      ),
    )
    .limit(limits().rowsPerQuery);
  let removed = 0;
  let failed = 0;
  for (const file of old) {
    try {
      await store().remove(keyOf(file));
      if (file.previewBytes) await store().remove(keyOf(file, "preview"));
      await db.delete(files).where(eq(files.id, file.id));
      await db.update(things).set({ deletedAt: new Date(0) }).where(and(eq(things.id, file.id), isNull(things.deletedAt)));
      removed++;
    } catch (error) {
      failed++;
      logFailure(`Removing the file ${file.id}`, error);
    }
  }
  return { removed, failed };
}
