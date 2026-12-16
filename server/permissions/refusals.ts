/** Hidden, missing and not allowed all look the same to the person asking. */
export class NotFound extends Error {
  constructor() {
    super("not_found");
  }
}

/** The person must sign in again. */
export class SignedOut extends Error {
  constructor() {
    super("signed_out");
  }
}

/** Allowed once an adult agrees. */
export class AskFirst extends Error {
  constructor() {
    super("ask_first");
  }
}

/** Someone changed it first. Carries the version that is there now. */
export class OutOfDate extends Error {
  constructor(readonly current: Record<string, number>) {
    super("out_of_date");
  }
}

/** What was sent can't be used. The message is written for the person. */
export class NotValid extends Error {}
