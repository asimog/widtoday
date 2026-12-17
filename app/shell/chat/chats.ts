"use client";

import { createContext, useContext } from "react";
import type { Thread } from "@/shared/chat";

/** The chats as the server knows them. */
export type ChatsValue = { threads: ReadonlyMap<string, Thread> };
export const ChatsContext = createContext<ChatsValue | null>(null);
export const useChats = () => {
  const found = useContext(ChatsContext);
  if (!found) throw new Error("useChats is for the parts inside the chat frame.");
  return found;
};
