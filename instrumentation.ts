/** Runs once when the server starts, before it answers anyone. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/config/env");
  if (env().models) {
    // Say at once if a model isn't public. Every model call checks again, and refuses.
    const { confirmPublicModels } = await import("@/server/platform/models");
    await confirmPublicModels().catch((error: Error) => console.error(`The AI is off: ${error.message}`));
  }
}
