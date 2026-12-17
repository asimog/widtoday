import { EventEmitter } from "node:events";
import { env } from "@/config/env";

/**
 * Says that something changed, never what. A screen that hears it loads the records again through
 * the normal permission check. Off unless the setting is on, and everything works without it.
 *
 * This one reaches the people connected to the same running server. A deployment with several
 * servers can swap this file for one that uses its own message service.
 */
export type Topic = "chats" | "shared";

const bus = new EventEmitter().setMaxListeners(0);

const isOn = (topic: Topic) => {
  const setting = env().liveUpdates;
  return setting === "shared" || (setting === "chats" && topic === "chats");
};

export function announce(householdId: string, topic: Topic) {
  // Told a moment later, so whoever listens reads what was saved and not what was there before.
  if (isOn(topic)) setTimeout(() => bus.emit(householdId, topic), 150);
}

export const liveIsOn = () => env().liveUpdates !== "off";

/** Calls `on` for each change until the returned function is called. */
export function listen(householdId: string, on: (topic: Topic) => void) {
  bus.on(householdId, on);
  return () => void bus.off(householdId, on);
}
