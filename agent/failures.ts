import { APICallError, RetryError } from "ai";
import { SpendingLimit } from "@/server/jobs";
import { kindOf } from "@/server/log";
import { NotFound, NotValid, OutOfDate, SignedOut } from "@/server/permissions/refusals";
import { ModelsOff } from "@/server/platform/models";
import { LookupFailed, LookupsOff } from "@/server/platform/search";

/** A failure with words for the person. `details` says exactly what went wrong. */
export class Stopped extends Error {
  constructor(
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
  }
}

export type Failure = { message: string; details: string[] };

export const SAFE = "Nothing you already had has changed.";
export const COULD_NOT = `We couldn't make that. ${SAFE} Try again?`;

/** How long the service asked us to wait, in seconds. */
function waitFrom(headers: Record<string, string> | undefined): number | null {
  const given = headers?.["retry-after"];
  if (!given) return null;
  const seconds = Number(given);
  if (Number.isFinite(seconds)) return Math.max(1, Math.ceil(seconds));
  const until = Date.parse(given);
  return Number.isNaN(until) ? null : Math.max(1, Math.ceil((until - Date.now()) / 1000));
}

const inWords = (seconds: number) =>
  seconds < 90 ? `${seconds} seconds` : seconds < 5400 ? `${Math.round(seconds / 60)} minutes` : `${Math.round(seconds / 3600)} hours`;

/** A service that answered with an error, such as a rate limit or a refused key. */
export function serviceFailure(service: string, status: number | undefined, headers?: Record<string, string>): Failure {
  const details = [status ? `${service} answered with error ${status}.` : `${service} couldn't be reached.`];
  if (status === 429) {
    const wait = waitFrom(headers);
    details[0] = `${service} answered with error 429: too many requests, or its limit is used up.`;
    return {
      message: `${service} is limiting how much we can ask right now. ${SAFE} Try again ${wait ? `in ${inWords(wait)}` : "in a minute"}.`,
      details,
    };
  }
  if (status === 401 || status === 403) {
    return { message: `${service} didn't accept WidToday's key. ${SAFE} The person who runs this home needs to check the settings.`, details };
  }
  if (status === 402) {
    return { message: `${service} says the account has run out of credit. ${SAFE} The person who runs this home needs to add some.`, details };
  }
  if (status === 404) {
    return { message: `${service} doesn't have the model WidToday is set to use. ${SAFE} The person who runs this home needs to check the settings.`, details };
  }
  if (status && status < 500) return { message: `${service} couldn't accept that request. ${SAFE} Try saying it differently.`, details };
  return { message: `${service} isn't working right now. ${SAFE} Try again soon.`, details };
}

/** Turns anything that went wrong into words for the person, and the exact reason. Nothing fails silently. */
export function failureFrom(error: unknown): Failure {
  if (RetryError.isInstance(error)) {
    const failure = failureFrom(error.lastError);
    return { ...failure, details: [...failure.details, `Tried ${error.errors.length} times.`] };
  }
  if (error instanceof Stopped) return { message: error.message, details: error.details };
  if (error instanceof NotValid) return { message: error.message, details: [] };
  if (error instanceof SpendingLimit) {
    return { message: "The spending limit has been reached, so nothing new can be made right now. Everything already made still works.", details: [error.message] };
  }
  if (error instanceof ModelsOff) {
    return { message: "Making new things isn't set up yet. Everything already made still works.", details: [error.message] };
  }
  if (error instanceof OutOfDate) return { message: "Someone else changed this first. Here is the latest. Ask again to change it.", details: [] };
  if (error instanceof NotFound) return { message: "That couldn't be found.", details: [] };
  if (error instanceof SignedOut) return { message: "You're signed out on this device. Open your link again.", details: [] };
  if (error instanceof LookupsOff) return { message: error.message, details: [] };
  if (error instanceof LookupFailed) return serviceFailure(error.service, error.status, error.headers);
  if (APICallError.isInstance(error)) return serviceFailure("The AI service", error.statusCode, error.responseHeaders);
  if (error instanceof Error && /timeout|timed out/i.test(`${error.name} ${error.message}`)) {
    return { message: `That took too long. ${SAFE} Try again?`, details: ["It passed the time limit for one request."] };
  }
  // The kind of error only. Its own text could hold what the family wrote.
  return { message: COULD_NOT, details: [`Something unexpected went wrong (${kindOf(error)}).`] };
}
