import { blockedIn, type Safety } from "@/server/safety";

/**
 * Lets a screen be seen while it is being written. Only whole lines go out, and for a child the words
 * so far are checked before each one. The first blocked subject ends it: nothing more is shown until
 * the finished screen has passed every check.
 */
export function showEarly(safety: Safety | null, show: (source: string) => void) {
  let closed = false;
  let last = "";
  return (source: string) => {
    if (closed) return;
    const whole = source.slice(0, source.lastIndexOf("\n") + 1).trimEnd();
    if (whole.length <= last.length) return;
    if (safety && blockedIn(whole, safety).length) closed = true;
    else show((last = whole));
  };
}
