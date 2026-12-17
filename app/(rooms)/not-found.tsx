import Link from "next/link";
import styles from "@/app/shell/shell.module.css";

export default function NotHere() {
  return (
    <main className={styles.home}>
      <h1>There&apos;s nothing here</h1>
      <p className={styles.quiet}>It may have been put away, or the address may be wrong.</p>
      <p><Link className={styles.pointed} href="/">Go to my home</Link></p>
    </main>
  );
}
