import { answer } from "@/app/session";
import { backupLines, startBackup } from "@/server/backup";

export const maxDuration = 300;

/** Saves a sealed copy of the whole home. Only the Owner and OwnerDelegate can ask for it. */
export async function GET() {
  return answer(async (session) => {
    const { at } = await startBackup(session, {});
    const lines = backupLines();
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { value, done } = await lines.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      },
      cancel: () => void lines.return(undefined),
    });
    return new Response(body, {
      headers: {
        "content-type": "application/octet-stream",
        "content-disposition": `attachment; filename="widtoday-${at.slice(0, 10)}.widtoday"`,
        "cache-control": "no-store",
      },
    });
  });
}
