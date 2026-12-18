"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAsk } from "@/app/shell/AskProvider";
import { upload } from "@/app/shell/upload";
import { Screen } from "../../more/parts";
import styles from "../../more/more.module.css";

const Album = dynamic(() => import("@/components/basic/photos"), { ssr: false });

export function Photos({ photos, full }: { photos: { id: string; caption: string; width: number; height: number }[]; full: boolean }) {
  const router = useRouter();
  const { say } = useAsk();
  const [sending, setSending] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const add = async (files: FileList) => {
    for (const [index, file] of [...files].entries()) {
      setSending(`Adding ${index + 1} of ${files.length}…`);
      const done = await upload("photo", file);
      if (!done.ok) say(done.message);
    }
    setSending("");
    router.refresh();
  };
  return (
    <Screen title="Photos" back={{ href: "/family", name: "Family" }}>
      <p className={styles.quiet}>Everyone at home can see the photos here. They are kept smaller than you took them, so keep the originals on your phone too.{full && " Your space is nearly full."}</p>
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(event) => event.target.files?.length && void add(event.target.files)} />
      <button type="button" className="wt-button" disabled={Boolean(sending)} onClick={() => picker.current?.click()}>{sending || "Add photos"}</button>
      {photos.length ? (
        <Album photos={photos.map(({ id, ...photo }) => ({ file: id, ...photo }))} />
      ) : (
        <p>No photos yet.</p>
      )}
    </Screen>
  );
}
