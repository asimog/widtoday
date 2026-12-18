"use client";

import { useEffect, useId, useState } from "react";
import { CalendarDays } from "lucide-react";
import { ART } from "@/components/art/surfaces";

const SOON = 14;
const REAL = /^\d{4}-\d\d-\d\d$/;
/** Noon, so no clock change can move it to another day. */
const dateOf = (day: string) => new Date(`${day}T12:00`);
const write = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const say = (date: Date, how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", how).format(date);

/** The next two weeks to press, and any other day behind one more button. */
export function DayPicker({ label, day, set }: { label: string; day: string; set: (day: string) => void }) {
  const id = useId();
  // Known only on the person's own device, where it is their day.
  const [days, setDays] = useState<Date[]>([]);
  useEffect(() => {
    const today = dateOf(write(new Date()));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The server can't know which day it is here.
    setDays(Array.from({ length: SOON }, (_, after) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + after, 12)));
  }, []);
  const chosen = REAL.test(day);
  return (
    <div className="wt-field wt-day-picker" data-art={ART.calendar}>
      <span className="wt-slider-top"><label htmlFor={id}>{label}</label><output>{chosen ? say(dateOf(day), { weekday: "long", day: "numeric", month: "long" }) : ""}</output></span>
      <div>
        <div role="radiogroup" aria-label={label}>
          {days.map((each, index) => (
            <button key={index} type="button" role="radio" aria-checked={write(each) === day} aria-label={say(each, { weekday: "long", day: "numeric", month: "long" })} onClick={() => set(write(each))}>
              <small>{index ? say(each, { weekday: "short" }) : "Today"}</small><b>{each.getDate()}</b>
            </button>
          ))}
        </div>
        <span className="wt-any-day"><CalendarDays aria-hidden />Another day<input id={id} type="date" value={chosen ? day : ""} onClick={(event) => event.currentTarget.showPicker?.()} onChange={(event) => set(event.target.value)} /></span>
      </div>
    </div>
  );
}
