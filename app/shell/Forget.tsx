"use client";

import { useEffect } from "react";
import { forgetKept } from "./keep";

/** The front door: nobody is signed in here any more, so nothing of theirs stays on the device. */
export function Forget() {
  useEffect(() => void forgetKept(), []);
  return null;
}
