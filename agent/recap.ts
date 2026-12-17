import { randomUUID } from "node:crypto";
import { failureFrom } from "@/agent/failures";
import { makeToldStory } from "@/agent/stories";
import { limits } from "@/config/limits";
import { keepRecap, weekNews } from "@/server/family";
import { finishStoryJob, startJob } from "@/server/jobs";
import { personOf, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { SignedOut } from "@/server/permissions/refusals";
import { chooseModel } from "@/server/platform/models";
import { householdPeople } from "@/server/people";

/** Turns the family's week into a short slideshow for everyone, from what everyone may already see. */
export async function makeRecap(session: Session): Promise<{ id: string; title: string }> {
  const { lines } = await weekNews(session, {});
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const jobId = randomUUID();
  await startJob(session, { id: jobId, request: "Our week" });
  const notes: string[] = [];
  try {
    const people = (await householdPeople(db, person.household.id)).map(({ name, role }) => ({ name, role }));
    const story = await makeToldStory(
      {
        session, person, jobId, family: { people }, safety: null, hiddenWords: [], model: chooseModel("strong"), signal: AbortSignal.timeout(limits().aiRequestSeconds * 1000), note: (words) => void notes.push(words),
        request: `The family's week as a warm, short slideshow of 5 to 7 slides, called something like “Our week”. It is true, so use only what is here, and never add an event, a feeling or a fact of your own. Speak about everyone by name, not as “you”.\n\nTHIS WEEK:\n${lines.map((line) => `- ${line}`).join("\n")}`,
        shareWith: [{ person: "everyone", can: "see" }],
      },
      "cinematic",
    );
    await keepRecap(session, { story: story.id });
    await finishStoryJob(session, { id: jobId, state: "saved", details: notes });
    return story;
  } catch (error) {
    const failure = failureFrom(error);
    await finishStoryJob(session, { id: jobId, state: "failed", message: failure.message, details: [...notes, ...failure.details] }).catch(() => {});
    throw error;
  }
}
