import { notFound } from "next/navigation";

/**
 * Every address that doesn't exist comes here, so it looks exactly like one this person may not see.
 * Without this, the two would differ, and the difference would say that something is hidden.
 */
export default function Nowhere() {
  notFound();
}
