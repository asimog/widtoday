"use client";

import { useEffect, useMemo, useRef } from "react";
import { lostTouch } from "./keep";
import type { Tools } from "@/components/ProgramView";

type Reply = { result: unknown; versions: Record<string, number> };

const WORDS: Record<string, string> = {
  signed_out: "You're signed out on this device. Open your link again.",
  not_found: "That isn't there any more.",
  ask_first: "Someone needs to say yes to this first.",
  out_of_date: "Someone changed this first. Here is the latest. Try again.",
};

/** Sends once more if the connection drops. The key makes sure it is only done once. */
async function post(path: string, body: object): Promise<Response> {
  const send = () =>
    fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return send().catch(send);
}

/**
 * Connects a screen's Query and Mutation to the server. It remembers the version of every record it
 * has loaded and sends it with each save, so the AI never has to.
 */
export function useTools(names: string[], onProblem: (message: string, outOfDate: boolean) => void): Tools {
  const versions = useRef(new Map<string, number>());
  const problem = useRef(onProblem);
  useEffect(() => {
    problem.current = onProblem;
  });

  return useMemo(
    () =>
      Object.fromEntries(
        names.map((name) => [
          name,
          async (input: Record<string, unknown>) => {
            const basedOn = Object.fromEntries(
              Object.values(input).flatMap((value) =>
                typeof value === "string" && versions.current.has(value) ? [[value, versions.current.get(value)!]] : [],
              ),
            );
            let response: Response;
            try {
              response = await post(`/api/tools/${name}`, { input, basedOn, requestKey: crypto.randomUUID() });
            } catch {
              lostTouch();
              problem.current("We can't reach your home right now. Nothing was saved.", false);
              throw new Error("offline");
            }
            if (!response.ok) {
              const { error, message } = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
              problem.current(message ?? WORDS[error ?? ""] ?? "That didn't work. Try again?", error === "out_of_date");
              throw new Error(error ?? "failed");
            }
            const reply = (await response.json()) as Reply;
            for (const [id, version] of Object.entries(reply.versions)) versions.current.set(id, version);
            return reply.result;
          },
        ]),
      ),
    [names],
  );
}
