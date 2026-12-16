import { z } from "zod/v4";
import { cancelJob, readJob, unfinishedJob } from "@/server/jobs";
import { describeFile, finishUpload, myFiles, startUpload, storageUsed } from "@/server/files";
import type { Session } from "@/server/people";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { awayThings, bringBack, putAway, setSharing, sharingOf } from "@/server/permissions/sharing";
import type { Call } from "@/server/permissions/guard";
import { arrange, looseModules, makeApp, openApp, openModule, restoreVersion, versionsOf } from "@/server/programs";
import { goToPoint, keepPoint, myPlace, myPoints, savePlace } from "@/server/programs/progress";
import { creationActions } from "@/server/records/creations";
import { link, linksOf, unlink } from "@/server/records/links";
import { forget, remember, remembered } from "@/server/records/memory";
import { choose, openStory, storySoFar, turnTo } from "@/server/records/stories";
import { find, noteUse, recent } from "@/server/search";
import { KINDS, type CreationKind } from "@/shared/creations";
import { LINK_KINDS } from "@/shared/links";

/**
 * What the app's own screens can do, beside the tools generated screens use. Each one checks its
 * input here and who is asking inside its guarded function. The AI is never offered any of these.
 */
type AppAction = { input: z.ZodType; run: (session: Session, input: never, call: Call) => Promise<unknown> };

const on = <Input>(input: z.ZodType<Input>, run: (session: Session, input: Input, call: Call) => Promise<unknown>): AppAction => ({
  input,
  run: run as AppAction["run"],
});

const id = z.object({ id: z.uuid() });
const place = id.extend({ together: z.boolean().optional() });
const can = z.enum(["see", "add", "change"]);
const share = z.object({ person: z.union([z.uuid(), z.literal("everyone")]), can });
const fileKind = z.enum(["photo", "voice", "video", "drawing", "document"]);
const end = z.union([z.strictObject({ person: z.uuid() }), z.strictObject({ thing: z.uuid() })]);
const creationKind = z.enum(KINDS as [CreationKind, ...CreationKind[]]);

const actions: Record<string, AppAction> = {
  // Requests to the AI
  job: on(id, readJob),
  unfinished_job: on(z.object({}), unfinishedJob),
  stop_job: on(id, cancelJob),

  // Modules and apps
  module: on(id, openModule),
  loose_modules: on(z.object({}), looseModules),
  versions: on(id, versionsOf),
  restore_version: on(id.extend({ version: z.number().int() }), restoreVersion),
  app: on(id, openApp),
  make_app: on(
    z.object({ title: z.string().max(80), subject: z.string().max(200), icon: z.string().max(40).optional(), modules: z.array(z.uuid()).max(30).optional() }),
    makeApp,
  ),
  arrange: on(id.extend({ modules: z.array(z.object({ module: z.uuid(), size: z.enum(["small", "wide"]) })).max(60) }), arrange),

  // Where someone is
  place: on(place, myPlace),
  save_place: on(place.extend({ state: z.record(z.string(), z.unknown()), version: z.number().int().min(0) }), savePlace),
  points: on(place, myPoints),
  keep_point: on(place.extend({ name: z.string().max(80) }), keepPoint),
  go_to_point: on(place.extend({ point: z.uuid() }), goToPoint),

  // Sharing, putting away and finding
  sharing: on(id, sharingOf),
  set_sharing: on(id.extend({ people: z.array(share).max(50), everyone: can.nullable() }), setSharing),
  put_away: on(id, putAway),
  bring_back: on(id, bringBack),
  away: on(z.object({}), awayThings),
  find: on(z.object({ words: z.string().min(1).max(200), kinds: z.array(z.string().max(40)).max(20).optional() }), find),
  recent: on(z.object({ kinds: z.array(z.string().max(40)).max(20).optional() }), recent),
  note_use: on(id, noteUse),

  // Stories
  story: on(place, openStory),
  take_choice: on(place.extend({ choice: z.string().max(40), placeVersion: z.number().int().min(0) }), choose),
  turn_page: on(place.extend({ page: z.number().int().min(1), placeVersion: z.number().int().min(0) }), turnTo),
  story_so_far: on(place, storySoFar),

  // Photos, recordings and documents
  start_upload: on(
    z.object({
      kind: fileKind,
      type: z.string().max(100),
      bytes: z.number().int().positive(),
      previewType: z.string().max(100).optional(),
      previewBytes: z.number().int().positive().optional(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      seconds: z.number().positive().optional(),
      caption: z.string().max(300).nullish(),
      takenAt: z.iso.datetime({ offset: true }).nullish(),
      place: z.string().max(160).nullish(),
      share_with: z.array(share).max(50).optional(),
    }),
    startUpload,
  ),
  finish_upload: on(id, finishUpload),
  files: on(
    z.object({ kinds: z.array(fileKind).optional(), ids: z.array(z.uuid()).max(300).optional(), before: z.iso.datetime({ offset: true }).optional() }),
    myFiles,
  ),
  describe_file: on(
    id.extend({ caption: z.string().max(300).nullish(), place: z.string().max(160).nullish(), takenAt: z.iso.datetime({ offset: true }).nullish() }),
    describeFile,
  ),
  storage: on(z.object({}), storageUsed),

  // Characters, worlds, memories, albums and the rest
  make_creation: on(
    z.object({ kind: creationKind, name: z.string().max(120), details: z.record(z.string(), z.unknown()), share_with: z.array(share).max(50).optional() }),
    (session, { kind, ...input }, call) => creationActions[kind].make(session, input, call),
  ),
  creation: on(id.extend({ kind: creationKind }), (session, { kind, id }, call) => creationActions[kind].open(session, { id }, call)),
  change_creation: on(
    id.extend({ kind: creationKind, name: z.string().max(120).optional(), details: z.record(z.string(), z.unknown()).optional() }),
    (session, { kind, ...input }, call) => creationActions[kind].change(session, input, call),
  ),

  // How records are connected, and what WidToday remembers
  links: on(z.object({ of: end, kind: z.enum(LINK_KINDS).optional() }), linksOf),
  link: on(z.object({ from: end, kind: z.enum(LINK_KINDS), to: end }), link),
  unlink: on(id, unlink),
  remembered: on(z.object({}), remembered),
  remember: on(z.object({ text: z.string().max(300), for_everyone: z.boolean().optional() }), remember),
  forget: on(id, forget),
};

export async function runAppAction(session: Session, name: string, input: unknown, call: Call): Promise<unknown> {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
  if (!action) throw new NotFound();
  const given = action.input.safeParse(input);
  if (!given.success) throw new NotValid("That couldn't be used. Check it and try again.");
  return action.run(session, given.data as never, call);
}
