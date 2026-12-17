"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCalm } from "@/components/kit";

const QUIET = { fill: "#55547a", fontSize: 13 };

export default function LineView({ points }: { points: { name: string; value: number }[] }) {
  const calm = useCalm();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }} accessibilityLayer>
        <CartesianGrid vertical={false} stroke="#e3deef" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={QUIET} minTickGap={24} />
        <YAxis width={48} tick={QUIET} tickLine={false} axisLine={false} />
        <Tooltip formatter={(value) => [Number(value).toLocaleString("en"), ""]} separator="" />
        <Area type="monotone" dataKey="value" stroke="var(--action)" strokeWidth={3} fill="var(--action)" fillOpacity={0.1} dot={{ r: 4, fill: "var(--action)", fillOpacity: 1 }} isAnimationActive={!calm} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
