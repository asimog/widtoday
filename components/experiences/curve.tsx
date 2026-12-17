"use client";

import { Line, LineChart, ReferenceDot, ResponsiveContainer, XAxis, YAxis } from "recharts";

const short = (value: number) => Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 3 }).format(value);

/** The line a formula draws, with a dot where the sliders are now. */
export default function Curve({ points, at, value, label }: { points: { at: number; value: number }[]; at: number; value: number; label: string }) {
  return (
    <div role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          <XAxis dataKey="at" type="number" domain={["dataMin", "dataMax"]} tickFormatter={short} tickLine={false} />
          <YAxis width={52} tickFormatter={short} tickLine={false} axisLine={false} />
          <Line dataKey="value" stroke="var(--action)" strokeWidth={3} dot={false} isAnimationActive={false} />
          <ReferenceDot x={at} y={value} r={7} fill="var(--action)" stroke="#fff" strokeWidth={3} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
