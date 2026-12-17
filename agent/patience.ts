import { APICallError, RetryError } from "ai";
import { Stopped, SAFE } from "@/agent/failures";
import { limits } from "@/config/limits";

/** A service that takes a request, says it is fine, and then breaks off has gone quiet too. */
const brokeOff = (error: unknown) => {
  const last = RetryError.isInstance(error) ? error.lastError : error;
  return APICallError.isInstance(last) && last.statusCode === 200;
};

/**
 * Asks the AI, and asks once more if it goes quiet, instead of leaving someone waiting. `heard` is
 * called whenever something arrives, which starts the wait again. A second silence is told as it is.
 */
export async function patiently<T>(signal: AbortSignal, work: (signal: AbortSignal, heard: () => void) => Promise<T>, seconds = limits().aiSilenceSeconds): Promise<T> {
  for (const attempt of [1, 2]) {
    const quiet = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const heard = () => {
      clearTimeout(timer);
      timer = setTimeout(() => quiet.abort(), seconds * 1000);
    };
    heard();
    try {
      return await work(AbortSignal.any([signal, quiet.signal]), heard);
    } catch (error) {
      if (signal.aborted || !(quiet.signal.aborted || brokeOff(error))) throw error;
      if (attempt === 2) throw new Stopped(`The AI service stopped answering. ${SAFE} Try again?`, [`It went quiet twice, for ${seconds} seconds each time.`]);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("unreachable");
}
