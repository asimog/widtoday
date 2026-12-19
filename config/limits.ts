import { z } from "zod/v4";
import { readSetting } from "./env";

/**
 * Every size, count and spending limit. Each has a starting value and one setting that
 * overrides it. Amounts of money are in US dollars; `null` means nobody has set one yet.
 */

const KB = 1024;
const MB = 1024 * KB;

const whole = z.coerce.number().int().positive();
const amount = z.coerce.number().nonnegative();
const share = z.coerce.number().gt(0).lte(1);
const yesNo = z.enum(["true", "false"]).transform((value) => value === "true");

const siteList = z.string().transform((text) => text.split(",").map((site) => site.trim().toLowerCase()).filter(Boolean));

function limit<T>(setting: string, start: T, schema: z.ZodType<T>) {
  return { setting, start, schema };
}

const definitions = {
  photoUploadBytes: limit("PHOTO_UPLOAD_BYTES", 10 * MB, whole),
  photoLongSidePixels: limit("PHOTO_LONG_SIDE_PIXELS", 1600, whole),
  photoSavedBytes: limit("PHOTO_SAVED_BYTES", 400 * KB, whole),
  photoPreviewPixels: limit("PHOTO_PREVIEW_PIXELS", 400, whole),
  photoPreviewBytes: limit("PHOTO_PREVIEW_BYTES", 30 * KB, whole),
  photoKeepOriginals: limit("PHOTO_KEEP_ORIGINALS", false, yesNo),
  voiceSeconds: limit("VOICE_SECONDS", 5 * 60, whole),
  voiceBytes: limit("VOICE_BYTES", 8 * MB, whole),
  documentBytes: limit("DOCUMENT_BYTES", 4 * MB, whole),
  videoSeconds: limit("VIDEO_SECONDS", 20, whole),
  videoBytes: limit("VIDEO_BYTES", 10 * MB, whole),
  householdStorageBytes: limit("HOUSEHOLD_STORAGE_BYTES", 900 * MB, whole),
  personStorageBytes: limit("PERSON_STORAGE_BYTES", 300 * MB, whole),
  storageWarningShare: limit("STORAGE_WARNING_SHARE", 0.8, share),
  uploadMinutes: limit("UPLOAD_MINUTES", 15, whole),

  signInDays: limit("SIGN_IN_DAYS", 90, whole),
  linkHours: limit("LINK_HOURS", 72, whole),
  approvalHours: limit("APPROVAL_HOURS", 24, whole),
  itemsPerPage: limit("ITEMS_PER_PAGE", 30, whole),
  /** How many kinds of renderer problem one report may count. */
  screenProblemCodes: limit("SCREEN_PROBLEM_CODES", 8, whole),
  // A screen counts and adds up the rows it loads, so it needs them all, within reason.
  rowsPerQuery: limit("ROWS_PER_QUERY", 500, whole),
  daysToKeepDeleted: limit("DAYS_TO_KEEP_DELETED", 30, whole),
  versionsToKeep: limit("VERSIONS_TO_KEEP", 20, whole),
  /** A module on someone's home that they haven't used for this long is offered to be tidied away. */
  tidyAfterDays: limit("TIDY_AFTER_DAYS", 45, whole),
  /** The family's week becomes a story at most this often, and only when there is this much to tell. */
  recapDays: limit("RECAP_DAYS", 7, whole),
  recapLeast: limit("RECAP_LEAST", 3, whole),
  /** Private planning: until when something left to a child is kept for them, when a paper is worth checking again, and how many answers are offered at once. */
  planGrownAge: limit("PLAN_GROWN_AGE", 18, whole),
  planCheckPapersDays: limit("PLAN_CHECK_PAPERS_DAYS", 730, whole),
  planChoices: limit("PLAN_CHOICES", 8, whole),
  planLooksToKeep: limit("PLAN_LOOKS_TO_KEEP", 12, whole),
  storySavedPoints: limit("STORY_SAVED_POINTS", 3, whole),
  partCharacters: limit("STORY_PART_CHARACTERS", 40000, whole),
  placeCharacters: limit("PLACE_CHARACTERS", 50_000, whole),
  /** How far back the catch-up list goes. */
  catchUpDays: limit("CATCH_UP_DAYS", 14, whole),
  /** A dose confirmed later than this is kept as late. */
  doseLateMinutes: limit("DOSE_LATE_MINUTES", 60, whole),
  memoriesKept: limit("MEMORIES_KEPT", 50, whole),

  /** How long one live connection stays open before the browser opens it again. */
  liveSeconds: limit("LIVE_SECONDS", 240, whole),
  messageCharacters: limit("MESSAGE_CHARACTERS", 4000, whole),
  threadsShown: limit("THREADS_SHOWN", 60, whole),
  threadMessages: limit("THREAD_MESSAGES", 120, whole),
  /** How much of a person's own chat WidToday reads before it answers. */
  messagesRemembered: limit("MESSAGES_REMEMBERED", 8, whole),
  /** How many 1:1 messages and characters per message the AI's read_ tool may inspect in a personal chat. */
  aiReadMessages: limit("AI_READ_MESSAGES", 4, whole),
  aiReadMessageCharacters: limit("AI_READ_MESSAGE_CHARACTERS", 300, whole),
  /** How often an open chat with others looks for news, when live updates are off. */
  chatSeconds: limit("CHAT_SECONDS", 6, whole),

  /** How long stories are. The prompt and the checks both read these. */
  /** A told story is written this many pages at a time, the next ones while the reader is near the end. */
  storyBatch: limit("STORY_BATCH", 5, whole),
  /** Pages a told story has when no number is asked for, and the fewest it may have. */
  storyLength: limit("STORY_LENGTH", 10, whole),
  /** The most pages a told story may have, or steps an adventure may go. */
  storyMostLength: limit("STORY_MOST_LENGTH", 60, whole),
  bookPageWords: limit("BOOK_PAGE_WORDS", 45, whole),
  slideWords: limit("SLIDE_WORDS", 28, whole),
  momentWords: limit("MOMENT_WORDS", 24, whole),
  storyPartWords: limit("STORY_PART_WORDS", 60, whole),

  webSearchesPerMonth: limit("WEB_SEARCHES_PER_MONTH", 200, whole),
  pictureSearchesPerMonth: limit("PICTURE_SEARCHES_PER_MONTH", 200, whole),
  webPageCharacters: limit("WEB_PAGE_CHARACTERS", 1500, whole),
  /** The only websites a child's search may reach. Empty until the family has chosen some. */
  childSites: limit<string[]>("CHILD_SITES", [], siteList),

  /** Pictures and readings from a service are kept this long, then made again if they are needed. */
  madeFileDays: limit("MADE_FILE_DAYS", 60, whole),

  aiToolSteps: limit("AI_TOOL_STEPS", 8, whole),
  aiRequestSeconds: limit("AI_REQUEST_SECONDS", 240, whole),
  /** How long the AI may send nothing before it is asked once more. */
  aiSilenceSeconds: limit("AI_SILENCE_SECONDS", 25, whole),
  /** Long enough for a whole screen with many parts; short enough to stay within a model's answer. */
  aiAnswerTokens: limit("AI_ANSWER_TOKENS", 12000, whole),
  aiRequestCharacters: limit("AI_REQUEST_CHARACTERS", 1000, whole),
  aiMonthlySpend: limit<number | null>("AI_MONTHLY_SPEND_LIMIT", null, amount),
  aiTestSpend: limit<number | null>("AI_TEST_SPEND_LIMIT", null, amount),
  pictureMonthlySpend: limit<number | null>("PICTURE_MONTHLY_SPEND_LIMIT", null, amount),
  narrationMonthlySpend: limit<number | null>("NARRATION_MONTHLY_SPEND_LIMIT", null, amount),
};

export type LimitName = keyof typeof definitions;
export type Limits = { [Name in LimitName]: (typeof definitions)[Name]["start"] };

export function readLimits(read: (setting: string) => string | undefined = readSetting): Limits {
  const wrong: string[] = [];
  const entries = Object.entries(definitions).map(([name, { setting, start, schema }]) => {
    const given = read(setting);
    if (given === undefined) return [name, start];
    const result = schema.safeParse(given);
    if (!result.success) wrong.push(setting);
    return [name, result.data];
  });
  if (wrong.length) throw new Error(`These limits are not valid: ${wrong.join(", ")}.`);
  return Object.fromEntries(entries) as Limits;
}

let cached: Limits | undefined;

export function limits(): Limits {
  return (cached ??= readLimits());
}
