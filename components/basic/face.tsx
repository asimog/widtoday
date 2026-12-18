"use client";

import { createContext, useContext, type CSSProperties } from "react";
import { faceIn } from "@/components/art/doodle/draw";
import { lookFrom } from "@/components/art/doodle/people";
import { DrawnPicture } from "@/components/art/picture";
import { KnownLooks } from "@/components/art/scene";
import { seeded } from "@/shared/seed";

/** Pictures people uploaded of themselves, by name in small letters: a file id. */
export const KnownPhotos = createContext<Record<string, string>>({});

/** A small face: their own picture if they uploaded one, otherwise drawn. Someone the family has described looks the same here as in their stories. */
export function Face({ name, age = "adult" }: { name: string; age?: "child" | "adult" | "elder" }) {
  const known = useContext(KnownLooks);
  const photo = useContext(KnownPhotos)[name.toLowerCase()];
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  if (photo) return <span className="wt-face"><img src={`/api/files/${photo}?preview`} alt="" /></span>;
  const look = known[name.toLowerCase()] ?? lookFrom(name, seeded, age);
  const { x, y, size } = faceIn(look.age);
  return (
    <span className="wt-face" style={{ "--wide": 1 / size, "--x": x, "--y": y } as CSSProperties}>
      <DrawnPicture picture={{ style: "storybook", place: "sky", time: "day", layer: "people", people: [{ look, at: 0.5, feeling: "happy" }] }} width={700} />
    </span>
  );
}
