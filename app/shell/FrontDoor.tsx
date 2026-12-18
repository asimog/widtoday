"use client";

import { useMemo, useState, useTransition } from "react";
import { setUpWith, signInWith } from "@/app/actions";
import styles from "@/app/(rooms)/front-door.module.css";
import { ThemeToggle } from "./ThemeMode";

/** A fixed list, so the server and the browser draw the same form. */
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "AED", "SAR", "QAR", "KWD", "NZD", "JPY", "CNY", "HKD", "KRW", "MYR", "THB", "IDR", "PHP", "VND", "LKR", "NPR", "BDT", "PKR", "ZAR", "NGN", "KES", "EGP", "BRL", "MXN", "CHF", "SEK", "NOK", "DKK", "PLN", "TRY", "ILS"];

/** The front door: a new install sets up its home here, and everyone with a username signs in here. */
export function FrontDoor({ setUp, needsKey }: { setUp: boolean; needsKey: boolean }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);

  const send = (run: () => Promise<{ ok: boolean; message?: string } | undefined>) =>
    start(async () => {
      setMessage(null);
      const done = await run();
      if (done && !done.ok) setMessage(done.message ?? "Something went wrong.");
    });

  if (setUp) {
    return (
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const get = (name: string) => String(form.get(name) ?? "");
          send(() => setUpWith({ name: get("name"), username: get("username"), password: get("password"), currency: get("currency"), timeZone, key: needsKey ? get("key") : undefined }));
        }}
      >
        <h1>Set up your home</h1>
        <p>You will be its Owner. You can add everyone else once you are in.</p>
        <label>Your name<input name="name" required maxLength={60} autoComplete="name" /></label>
        <label>Username<input name="username" required minLength={3} maxLength={32} autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label>Password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>Currency
          <select name="currency" defaultValue="INR">{CURRENCIES.map((code) => <option key={code}>{code}</option>)}</select>
        </label>
        {needsKey && <label>Setup key<input name="key" type="password" required autoComplete="off" /></label>}
        <button type="submit" className="wt-button" disabled={busy}>{busy ? "Setting up…" : "Set up my home"}</button>
        {message && <p role="alert" className={styles.alert}>{message}</p>}
        <ThemeToggle className={styles.look} />
      </form>
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        send(() => signInWith({ username: String(form.get("username") ?? ""), password: String(form.get("password") ?? "") }));
      }}
    >
      <h1>WidToday</h1>
      <label>Username<input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <button type="submit" className="wt-button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {message && <p role="alert" className={styles.alert}>{message}</p>}
      <p>No username yet? Open the link someone at home gave you.</p>
      <ThemeToggle className={styles.look} />
    </form>
  );
}
