"use client";

import { VerticalTimeline, VerticalTimelineElement } from "react-vertical-timeline-component";
import "react-vertical-timeline-component/style.min.css";

export type Moment = { title: string; text: string; when: string; kind: string; who: string; photo: string; recording: string };
const MARKS: Record<string, [string, string]> = {
  memory: ["💭", "#7a2e8e"], milestone: ["⭐", "#b4690e"], date: ["📅", "#2f3cf0"], treasure: ["🗝️", "#0f6b5c"], birth: ["🌱", "#3f7d3a"],
};

/** The family's history along a line. The line itself is a ready-made component. */
export default function HistoryView({ moments }: { moments: Moment[] }) {
  return (
    <div className="wt-history">
      {/* Its animation hides each moment until it is scrolled to, which can leave a blank line, so it is off. */}
      <VerticalTimeline animate={false} layout="1-column-left" lineColor="#c9c7e6">
        {moments.map((each, index) => {
          const [mark, colour] = MARKS[each.kind] ?? ["•", "#2f3cf0"];
          return (
            <VerticalTimelineElement
              key={index}
              date={each.when || undefined}
              icon={<span aria-hidden className="wt-mark">{mark}</span>}
              iconStyle={{ background: "#fff", boxShadow: `0 0 0 3px ${colour}` }}
              contentStyle={{ background: "var(--soft)", boxShadow: "none", borderRadius: "1.25rem", padding: "1rem 1.25rem" }}
              contentArrowStyle={{ borderRightColor: "var(--soft)" }}
            >
              <h3>{each.title}</h3>
              {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
              {each.photo && <img src={`/api/files/${each.photo}`} alt="" loading="lazy" />}
              {each.text && <p>{each.text}</p>}
              {each.recording && <audio controls preload="none" src={`/api/files/${each.recording}`} />}
              {each.who && each.who !== each.title && <small>{each.who}</small>}
            </VerticalTimelineElement>
          );
        })}
      </VerticalTimeline>
    </div>
  );
}
