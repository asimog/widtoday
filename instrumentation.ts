/** Runs once when the server starts, before it answers anyone. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/config/env");
  if (!env().sampleFamily) return;
  const [{ database }, { refuseSampleBesideReal }] = await Promise.all([import("@/server/platform/database"), import("@/server/sample/apart")]);
  await refuseSampleBesideReal(await database());
}
