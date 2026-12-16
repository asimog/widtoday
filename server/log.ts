/**
 * Says that something failed and what kind of failure it was. Errors from the database carry the
 * values of the query, which can be what a family wrote, so their text is never written down.
 */
export function kindOf(error: unknown): string {
  const inner = error instanceof Error && error.cause ? error.cause : error;
  const { name, code } = (inner ?? {}) as { name?: string; code?: string };
  return [name ?? typeof inner, code].filter(Boolean).join(" ");
}

export function logFailure(what: string, error: unknown) {
  console.error(`${what} failed: ${kindOf(error)}`);
}

/** Runs something and, if it fails, passes on an error that is safe for a server to print. */
export async function safely<T>(what: string, run: () => Promise<T>, let_through: (error: unknown) => boolean = () => false): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (let_through(error)) throw error;
    throw new Error(`${what} failed: ${kindOf(error)}`);
  }
}
