"use client";

import { useState, useTransition } from "react";
import { joinWith } from "@/app/actions";

export function JoinButton({ code }: { code: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div style={{ marginTop: "1.5rem" }}>
      <button
        type="button"
        className="wt-button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const done = await joinWith(code);
            if (done && !done.ok) setMessage(done.message);
          })
        }
      >
        Open my home
      </button>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
