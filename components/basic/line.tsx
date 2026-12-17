"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCalm } from "@/components/kit";

export default function LineView({ points }: { points: { name: string; value: number }[] }) {
  const calm = useCalm();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }} accessibilityLayer>
        <XAxis dataKey="name" tickLine={false} minTickGap={24} />
        <YAxis width={48} tickLine={false} axisLine={false} />
        <Tooltip formatter={(value) => [Number(value).toLocaleString("en"), ""]} separator="" />
        <Line dataKey="value" stroke="var(--action)" strokeWidth={3} dot={{ r: 4, fill: "var(--action)" }} isAnimationActive={!calm} />
      </LineChart>
    </ResponsiveContainer>
  );
}
