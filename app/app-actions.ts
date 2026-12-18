import { z } from "zod/v4";
import { describeFamily } from "@/agent/describe-family";
import { cancelJob, readJob, unfinishedJob } from "@/server/jobs";
import { describeFile, finishUpload, myFiles, startUpload, storageUsed } from "@/server/files";
import type { Session } from "@/server/people";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { awayThings, bringBack, putAway, sharingOf } from "@/server/permissions/sharing";
import type { Call } from "@/server/permissions/guard";
import { answerOffer, offerForPage, pagesToOffer, seenOffer } from "@/server/programs/offers";
import { addToApp, arrange, looseModules, madeHere, makeApp, myApps, myThings, noteScreenProblems, openApp, openModule, problemsOf, restoreVersion, screensShowing, shareThing, versionsOf } from "@/server/programs";
import { homeVersion, resetHome, tidyAway } from "@/server/programs/starts";
import { recordFamily } from "@/server/records/history";
import { dropReady, keepReady } from "@/app/ready-view";
import { goToPoint, keepPoint, myPlace, myPoints, savePlace } from "@/server/programs/progress";
import { creationActions } from "@/server/records/creations";
import { link, linksOf, unlink } from "@/server/records/links";
import { forget, remember, remembered } from "@/server/records/memory";
import * as family from "@/server/family";
import { seeSpending } from "@/server/jobs";
import { childDevices, setChildMode } from "@/server/people/manage";
import { tickStep } from "@/server/records/creations";
import { checkIn, planCheckin, seeCheckins } from "@/server/records/checkins";
import { addMedicine, changeMedicine, checkMedicine, listMedicines, markDose } from "@/server/records/medicines";
import { addDecision, answerPlan, bringBackDecision, changeDecision, joinInPlan, keepLook, lookInPlan, removeDecision, seePlan, setPlanLevel } from "@/server/records/planning";
import { tickTask } from "@/server/records/tasks";
import { addReminder, dealWith, listReminders, whatIsDue } from "@/server/reminders";
import { closeReport, myChoices, openReports, reportWrong, seeSafety, setChoice } from "@/server/safety";
import { decisionShape, SITUATIONS, type PlanLevel, type PlanLook } from "@/shared/planning";
import { repeatRule } from "@/shared/repeat";
import { choose, openStory, storySoFar, turnTo } from "@/server/records/stories";
import { find, noteUse, recent } from "@/server/search";
import { KINDS, type CreationKind } from "@/shared/creations";
import { LINK_KINDS } from "@/shared/links";
import { KEEP_AS } from "@/shared/chat";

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
const none = z.object({});
const inThread = id;
const chat = z.union([z.strictObject({ person: z.uuid() }), z.strictObject({ group: z.uuid() })]);
const before = z.object({ before: z.iso.datetime({ offset: true }).optional() });
const clock = z.string().max(5);
const medicine = {
  name: z.string().max(120), dose: z.string().max(120), times: z.array(clock).max(12), how: z.string().max(400).nullish(),
  with_food: z.enum(["with", "without", "either"]).nullish(), prescribed_by: z.string().max(120).nullish(), prescribed_on: z.iso.date().nullish(),
  repeats: repeatRule.nullish(), left: z.number().int().min(0).nullish(), refill_at: z.number().int().min(0).nullish(),
};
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
  screen_problems: on(id.extend({ version: z.number().int().positive(), codes: z.array(z.string().max(60)).min(1).max(20) }), noteScreenProblems),
  see_screen_problems: on(id, problemsOf),
  app: on(id, openApp),
  apps: on(z.object({}), myApps),
  add_to_app: on(z.object({ app: z.uuid(), thing: z.uuid() }), addToApp),
  make_app: on(
    z.object({ title: z.string().max(80), subject: z.string().max(200), icon: z.string().max(40).optional(), modules: z.array(z.uuid()).max(30).optional() }),
    makeApp,
  ),
  things_made: on(none, myThings),
  reset_home: on(none, resetHome),
  home_version: on(none, homeVersion),
  tidy_away: on(id, tidyAway),
  change_ready: on(z.object({ page: z.string().max(60) }), keepReady),
  drop_ready: on(z.object({ page: z.string().max(60) }), dropReady),

  record_family: on(z.object({ relations: z.array(z.object({ name: z.string().max(120), is: z.enum(["parent", "child", "partner"]), of: z.string().max(120) })).max(60) }), recordFamily),

  // Chats
  threads: on(none, family.myThreads),
  thread: on(id, family.openThread),
  start_thread: on(z.object({ title: z.string().max(4000) }), family.startThread),
  thread_about: on(id, family.threadAbout),
  thread_with: on(z.object({ person: z.uuid() }), family.threadWith),
  show_thing: on(id, family.showThing),
  read_thread: on(inThread, family.readThread),
  show_again: on(inThread.extend({ thing: z.uuid() }), family.showAgain),
  rename_thread: on(inThread.extend({ title: z.string().min(1).max(80) }), family.renameThread),
  close_thread: on(inThread, family.closeThread),
  add_to_thread: on(inThread.extend({ people: z.array(z.uuid()).min(1).max(50) }), family.addToThread),
  keep_message: on(id.extend({ as: z.enum(KEEP_AS), name: z.string().max(120).optional() }), family.keepMessage),
  artifacts: on(z.object({ name: z.string().max(200).optional(), type: z.array(z.string().max(40)).max(20).optional(), mine: z.boolean().optional(), oldest: z.boolean().optional(), cursor: z.string().max(60).optional() }), madeHere),

  // The Family Storybook
  on_storybook: on(id, family.onStorybook),
  offer_to_storybook: on(id, family.offerToStorybook),
  answer_storybook: on(id.extend({ yes: z.boolean() }), family.answerStorybook),
  leave_storybook: on(id, family.leaveStorybook),

  arrange: on(id.extend({ modules: z.array(z.object({ module: z.uuid(), size: z.enum(["small", "wide"]) })).max(60) }), arrange),

  // Putting something on someone else's page
  pages_to_offer: on(id, pagesToOffer),
  offer_for_page: on(id.extend({ person: z.uuid(), can }), offerForPage),
  answer_offer: on(id.extend({ yes: z.boolean(), note: z.string().max(300).nullish() }), answerOffer),
  seen_offer: on(id, seenOffer),

  // Where someone is
  place: on(place, myPlace),
  save_place: on(place.extend({ state: z.record(z.string(), z.unknown()), version: z.number().int().min(0) }), savePlace),
  points: on(place, myPoints),
  keep_point: on(place.extend({ name: z.string().max(80) }), keepPoint),
  go_to_point: on(place.extend({ point: z.uuid() }), goToPoint),

  // Sharing, putting away and finding
  sharing: on(id, sharingOf),
  set_sharing: on(id.extend({ people: z.array(share).max(50), everyone: can.nullable() }), shareThing),
  put_away: on(id, putAway),
  bring_back: on(id, bringBack),
  away: on(z.object({}), awayThings),
  find: on(z.object({ words: z.string().min(1).max(200), kinds: z.array(z.string().max(40)).max(20).optional() }), find),
  recent: on(z.object({ kinds: z.array(z.string().max(40)).max(20).optional() }), recent),
  note_use: on(id, noteUse),
  screens_showing: on(id, screensShowing),

  // Stories
  story: on(place, openStory),
  take_choice: on(place.extend({ choice: z.string().max(40), placeVersion: z.number().int().min(0) }), choose),
  turn_page: on(place.extend({ page: z.number().int().min(1), placeVersion: z.number().int().min(0) }), turnTo),
  story_so_far: on(place, storySoFar),

  // Setting up
  describe_family: on(z.object({ text: z.string().max(4000) }), (session, input) => describeFamily(session, input)),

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
  tick_step: on(id.extend({ step: z.number().int().min(0) }), tickStep),

  // What has come due
  due: on(none, whatIsDue),
  deal_with: on(z.object({ key: z.string().max(200) }), dealWith),
  tick_task: on(id.extend({ date: z.iso.date().nullish() }), tickTask),
  reminders: on(none, listReminders),
  add_reminder: on(
    z.object({ text: z.string().max(200), person: z.uuid().nullish(), date: z.iso.date().nullish(), time: clock.nullish(), repeats: repeatRule.nullish() }),
    addReminder,
  ),

  // Care
  medicines: on(none, listMedicines),
  add_medicine: on(z.object({ ...medicine, person: z.uuid().nullish(), share_with: z.array(share).max(50).optional() }), addMedicine),
  change_medicine: on(z.object(medicine).partial().extend({ id: z.uuid(), stopped: z.boolean().optional() }), changeMedicine),
  check_medicine: on(id, checkMedicine),
  mark_dose: on(id.extend({ date: z.iso.date(), time: clock, answer: z.enum(["taken", "skipped"]) }), markDose),
  checkins: on(none, seeCheckins),
  plan_checkin: on(z.object({ time: clock, seen_by: z.array(z.uuid()).max(20), tell_if_missed: z.boolean().optional() }), planCheckin),
  check_in: on(z.object({ feeling: z.enum(["great", "good", "okay", "not_good"]), note: z.string().max(400).nullish(), recording: z.uuid().nullish() }), checkIn),

  // The family page
  chats: on(none, family.chatFaces),
  chat: on(before.extend({ chat }), family.openChat),
  send: on(z.object({ chat, text: z.string().max(20_000).nullish(), thing: z.uuid().nullish() }), family.sendMessage),
  read_chat: on(z.object({ chat }), family.readChat),
  remove_message: on(id, family.removeMessage),
  start_group: on(z.object({ name: z.string().max(80), people: z.array(z.uuid()).max(50) }), family.startGroup),
  change_group: on(z.object({ group: z.uuid(), name: z.string().max(80).optional(), people: z.array(z.uuid()).max(50).optional() }), family.changeGroup),
  leave_group: on(z.object({ group: z.uuid() }), family.leaveGroup),
  between: on(z.object({ person: z.uuid() }), family.sharedBetween),
  feed: on(before, family.feed),
  post: on(z.object({ text: z.string().max(20_000).nullish(), about: z.uuid().nullish(), people: z.array(z.uuid()).max(50).optional() }), family.makePost),
  react: on(z.object({ post: z.uuid(), emoji: z.string().min(1).max(16) }), family.react),
  comment: on(z.object({ post: z.uuid(), text: z.string().max(4000).nullish(), recording: z.uuid().nullish() }), family.addComment),
  remove_comment: on(id, family.removeComment),
  vote: on(id, family.seeVote),
  cast_vote: on(id.extend({ option: z.string().max(120) }), family.castVote),
  close_vote: on(id, family.closeVote),

  // Safety and choices
  my_choices: on(none, myChoices),
  set_choice: on(z.object({ name: z.string().max(40), person: z.uuid().nullable(), value: z.unknown() }), (session, input, call) =>
    setChoice(session, { ...input, value: input.value ?? null }, call)),
  safety: on(none, seeSafety),
  report: on(z.object({ about: z.uuid().nullish(), words: z.string().max(1000).nullish() }), reportWrong),
  reports: on(none, openReports),
  close_report: on(id, closeReport),
  child_devices: on(none, childDevices),
  child_mode: on(z.object({ device: z.uuid(), child: z.uuid().nullable() }), setChildMode),
  spending: on(none, seeSpending),

  // Private planning. Anyone else gets the same answer as for a name that isn't here.
  plan: on(none, seePlan),
  add_decision: on(z.object({ decision: decisionShape, only_me: z.boolean().optional() }), addDecision),
  change_decision: on(id.extend({ decision: decisionShape.optional(), only_me: z.boolean().optional() }), changeDecision),
  remove_decision: on(id, removeDecision),
  bring_back_decision: on(id, bringBackDecision),
  join_in_plan: on(z.object({ one: z.string().max(260), other: z.string().max(260) }), joinInPlan),
  answer_plan: on(z.object({ key: z.string().max(300), answer: z.strictObject({ person: z.uuid().optional(), outside: z.string().max(120).optional(), say: z.string().max(60).optional(), words: z.string().max(8000).optional() }) }), answerPlan),
  plan_level: on(id.extend({ level: z.number().int().min(1).max(5).transform((level) => level as PlanLevel), paper: z.uuid().optional(), reviewer: z.uuid().optional() }), setPlanLevel),
  look_in_plan: on(z.object({ person: z.uuid(), situation: z.enum(SITUATIONS), before: z.custom<PlanLook>((value) => Array.isArray((value as PlanLook | null)?.items)).optional() }), lookInPlan),
  keep_look: on(z.object({ person: z.uuid(), situation: z.enum(SITUATIONS) }), keepLook),
};

export async function runAppAction(session: Session, name: string, input: unknown, call: Call): Promise<unknown> {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
  if (!action) throw new NotFound();
  const given = action.input.safeParse(input);
  if (!given.success) throw new NotValid("That couldn't be used. Check it and try again.");
  return action.run(session, given.data as never, call);
}
