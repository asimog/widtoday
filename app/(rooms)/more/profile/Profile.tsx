"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLoginWith, setNameWith, setPhotoWith } from "@/app/actions";
import { upload } from "@/app/shell/upload";
import { Face } from "@/components/basic/face";
import { DrawnPicture } from "@/components/art/picture";
import { PLACES } from "@/components/art/doodle/places";
import { seeded } from "@/shared/seed";
import { ThemeToggle } from "@/app/shell/ThemeMode";
import { Screen } from "../parts";
import styles from "../more.module.css";

type Done = { ok: true } | { ok: false; message: string };

/** Someone's own name, picture, and the username and password they sign in with. */
export function Profile({ name, photo, username, role }: { name: string; photo: string | null; username: string | null; role: string }) {
  const router = useRouter();
  const [said, setSaid] = useState<{ where: string; words: string; good: boolean } | null>(null);
  const [busy, start] = useTransition();
  const picker = useRef<HTMLInputElement>(null);
  const run = (where: string, good: string, work: () => Promise<Done>) =>
    start(async () => {
      const done = await work();
      setSaid({ where, words: done.ok ? good : done.message, good: done.ok });
      if (done.ok) router.refresh();
    });
  const note = (where: string) => said?.where === where && <p role={said.good ? "status" : "alert"} className={said.good ? styles.quiet : undefined}>{said.words}</p>;
  const age = role === "child" ? "child" : role === "grandparent" ? "elder" : "adult";

  return (
    <Screen title="Profile" back={{ href: "/more", name: "More" }}>
      {/* The room this person's home is seen from, drawn the same way as Home. */}
      <DrawnPicture
        className={styles.room}
        width={960}
        picture={{ style: "storybook", place: seeded(name).pick(PLACES), time: "day", layer: "both", people: [] }}
      />
      <ThemeToggle className={styles.look} />
      <section className={styles.form} aria-label="Your picture">
        <div className={styles.portrait}>
          {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
          {photo ? <img src={`/api/files/${photo}?preview`} alt="Your picture" /> : <Face name={name} age={age} />}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            run("photo", "Your picture is changed.", async () => {
              const sent = await upload("photo", file, { longest: 800 });
              return sent.ok ? setPhotoWith(sent.id) : sent;
            });
          }}
        />
        <button type="button" className="wt-button" disabled={busy} onClick={() => picker.current?.click()}>{photo ? "Choose another picture" : "Upload a picture"}</button>
        {photo && <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => run("photo", "Your drawn face is back.", () => setPhotoWith(null))}>Use my drawn face</button>}
        <p className={styles.quiet}>Everyone at home can see it.</p>
        {note("photo")}
      </section>

      <form
        className={styles.form}
        aria-label="Your name"
        onSubmit={(event) => {
          event.preventDefault();
          const given = String(new FormData(event.currentTarget).get("name") ?? "");
          run("name", "Your name is changed.", () => setNameWith(given));
        }}
      >
        <label>Your name<input name="name" required maxLength={60} defaultValue={name} autoComplete="name" /></label>
        <button type="submit" className="wt-button" disabled={busy}>Save my name</button>
        {note("name")}
      </form>

      <form
        className={styles.form}
        aria-label="Signing in"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const password = String(form.get("password") ?? "");
          if (password !== String(form.get("again") ?? "")) return setSaid({ where: "login", words: "The two passwords aren't the same.", good: false });
          run("login", "Saved. Sign in with it on any device.", () => setLoginWith({ username: String(form.get("username") ?? ""), password }));
          event.currentTarget.reset();
        }}
      >
        <h2>Signing in</h2>
        <p className={styles.quiet}>{username ? `You sign in as ${username}.` : "Choose a username and password, so you can sign in on any device without a link."}</p>
        <label>Username<input name="username" required minLength={3} maxLength={32} defaultValue={username ?? ""} autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label>{username ? "New password" : "Password"}<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>The same password again<input name="again" type="password" required minLength={8} autoComplete="new-password" /></label>
        <button type="submit" className="wt-button" disabled={busy}>{username ? "Change it" : "Save"}</button>
        {note("login")}
      </form>
    </Screen>
  );
}
