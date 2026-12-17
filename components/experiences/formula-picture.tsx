"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useCalm } from "@/components/kit";
import type { TopicName } from "@/shared/science";

/**
 * A small moving picture for each formula, drawn from the same numbers as its answer, so moving a
 * slider changes what you see and not only a figure. The formula itself is never worked out here.
 */
type Draw = (given: Record<string, number>, result: number, time: number) => ReactNode;
const [NAVY, BLUE, RED, GREEN, SUN, VIOLET, PALE] = ["#14124a", "#2f3cf0", "#e2543d", "#1d8a3c", "#f2a93b", "#6d4df2", "#c9d8ff"];
const ground = (y: number, colour = "#8cbf85") => <rect x="0" y={y} width="320" height={150 - y} fill={colour} />;
const loop = (time: number, long: number) => (time % long) / long;
const person = (x: number, y: number, colour: string, size = 1) => <g transform={`translate(${x} ${y}) scale(${size})`}><circle cy="-21" r="6" fill="#dba57c" /><path d="M-6 0v-9a6 6 0 0 1 12 0V0z" fill={colour} /></g>;

const PICTURES: Record<TopicName, Draw> = {
  "falling time": ({ height }, result, time) => {
    const top = 120 - Math.min(104, 18 + (height! / 200) * 86);
    const long = Math.max(0.7, Math.min(6, result));
    const at = Math.min(1, ((time % (long + 0.8)) / long)) ** 2;
    return <>{ground(128)}<rect x="60" y={top} width="46" height={128 - top} fill="#9a8fb8" /><path d={`M56 ${top}h54`} stroke={NAVY} strokeWidth="4" /><path d={`M134 ${top}V126`} stroke={NAVY} strokeDasharray="3 5" /><circle cx="134" cy={top + at * (120 - top)} r="9" fill={RED} /></>;
  },
  pendulum: ({ length }, result, time) => {
    const long = 34 + (length! / 10) * 74;
    const angle = 0.42 * Math.cos((time / Math.max(0.4, result)) * Math.PI * 2);
    const [x, y] = [160 + Math.sin(angle) * long, 14 + Math.cos(angle) * long];
    return <>{ground(136)}<path d="M100 12h120" stroke={NAVY} strokeWidth="6" strokeLinecap="round" /><path d={`M160 14L${x} ${y}`} stroke="#7a5236" strokeWidth="3" />{person(x, y + 8, VIOLET, 0.9)}<path d={`M${x - 11} ${y + 8}h22`} stroke={NAVY} strokeWidth="4" strokeLinecap="round" /></>;
  },
  lever: ({ load, near, far }, result, time) => {
    const all = near! + far!;
    const middle = 60 + (near! / all) * 200;
    const tip = Math.sin(time * 1.4) * 5;
    const size = 16 + Math.min(26, load! / 18);
    return <>{ground(126)}<path d={`M${middle} 100l-13 26h26z`} fill={NAVY} /><g transform={`rotate(${tip} ${middle} 98)`}><path d="M50 98h220" stroke="#7a5236" strokeWidth="7" strokeLinecap="round" /><rect x={62 - size / 2} y={95 - size} width={size} height={size} rx="3" fill="#8b90a8" /><path d={`M258 ${60 - Math.min(22, result / 14)}V88m-7-9l7 9 7-9`} stroke={RED} strokeWidth={3 + Math.min(5, result / 60)} fill="none" strokeLinecap="round" /></g></>;
  },
  floating: ({ mass, volume }, result, time) => {
    const size = 26 + Math.min(44, volume! / 45);
    const sinks = result >= 100;
    const y = sinks ? 142 - size : 62 - size + (size * result) / 100 + Math.sin(time * 1.6) * 2;
    return <><rect width="320" height="62" fill="#dff1fb" /><rect x={160 - size / 2} y={y} width={size} height={size} rx="5" fill={`hsl(24 45% ${Math.max(26, 72 - mass! / 45)}%)`} /><path d={`M0 62${Array.from({ length: 8 }, (_, index) => `q20 ${Math.sin(time * 2 + index) * 5} 40 0`).join("")}V150H0z`} fill={BLUE} opacity="0.42" /></>;
  },
  "wing lift": ({ speed, tilt }, result, time) => {
    const lift = Math.min(46, Math.sqrt(Math.max(0, result)) / 4);
    return <><rect width="320" height="150" fill="#dff1fb" />{Array.from({ length: 7 }, (_, index) => { const x = 340 - ((time * (20 + speed! / 4) + index * 57) % 400); const y = 26 + index * 17; return <path key={index} d={`M${x} ${y}h${18 + speed! / 14}`} stroke={BLUE} opacity="0.4" strokeWidth="2.5" strokeLinecap="round" />; })}<g transform={`rotate(${-tilt!} 160 84)`}><path d="M96 84q18-24 62-18 40 5 70 20-60 6-132-2z" fill={NAVY} /></g><path d={`M160 60v${-lift}m-9 9l9-9 9 9`} stroke={GREEN} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>;
  },
  "thunder distance": ({ wait }, _, time) => {
    const x = 60 + (wait! / 30) * 190;
    const at = loop(time, 1 + wait! / 8);
    return <><rect width="320" height="150" fill="#2b3263" />{ground(128, "#39406f")}<path d={`M${x - 26} 34a14 14 0 0 1 4-27 20 20 0 0 1 38-1 15 15 0 0 1 8 28z`} fill="#8f95c4" />{at < 0.12 && <path d={`M${x} 34l-9 40h11l-8 52 25-62h-12l8-30z`} fill="#ffe15a" />}<circle cx={x} cy="110" r={at * (x - 18)} fill="none" stroke="#fff" strokeWidth="2.5" opacity={0.75 - at * 0.5} />{person(26, 128, SUN)}</>;
  },
  circuit: ({ volts }, result, time) => {
    const glow = Math.min(1, (result * volts!) / 12);
    const dots = Array.from({ length: 18 }, (_, index) => ((index / 18 + time * Math.min(1.4, 0.05 + result * 0.5)) % 1) * 520);
    const place = (along: number): [number, number] => (along < 180 ? [70 + along, 28] : along < 260 ? [250, 28 + along - 180] : along < 440 ? [250 - (along - 260), 108] : [70, 108 - (along - 440)]);
    return <><path d="M70 28h180v80H70z" fill="none" stroke={NAVY} strokeWidth="4" />{dots.map((along, index) => { const [x, y] = place(along); return <circle key={index} cx={x} cy={y} r="4" fill={BLUE} />; })}<rect x="54" y="48" width="32" height="40" rx="5" fill={GREEN} /><path d="M64 44h12" stroke={NAVY} strokeWidth="5" /><circle cx="250" cy="68" r={22 + glow * 24} fill="#ffd84a" opacity={glow * 0.45} /><circle cx="250" cy="68" r="17" fill={`rgb(255 ${Math.round(236 - glow * 20)} ${Math.round(210 - glow * 130)})`} stroke={NAVY} strokeWidth="3" /></>;
  },
  "light travel": ({ distance }, _, time) => {
    const x = 90 + (distance! / 4500) * 190;
    const at = loop(time, 2.6);
    return <><rect width="320" height="150" fill="#0d0b33" />{Array.from({ length: 26 }, (_, index) => <circle key={index} cx={(index * 97) % 320} cy={(index * 53) % 150} r="1" fill="#fff" />)}<circle cx="40" cy="75" r="17" fill="#3f8cff" /><circle cx={x} cy="75" r="13" fill={SUN} /><path d={`M${x - 16 - at * (x - 76)} 75h16`} stroke="#ffe58a" strokeWidth="5" strokeLinecap="round" /></>;
  },
  "planet year": ({ distance }, result, time) => {
    const wide = 26 + Math.sqrt(distance! / 40) * 112;
    const turn = (time * 1.4) / Math.max(0.08, result) ** 0.55;
    return <><rect width="320" height="150" fill="#0d0b33" /><ellipse cx="160" cy="75" rx={wide} ry={wide * 0.46} fill="none" stroke="#ffffff55" strokeWidth="1.5" /><circle cx="160" cy="75" r="13" fill="#ffc94d" /><circle cx={160 + Math.cos(turn) * wide} cy={75 + Math.sin(turn) * wide * 0.46} r="7" fill="#7aa2ff" /></>;
  },
  "half-life": ({ start }, result) => {
    const left = Math.round((result / start!) * 100);
    return <>{Array.from({ length: 100 }, (_, index) => <rect key={index} x={62 + (index % 20) * 10} y={42 + Math.floor(index / 20) * 14} width="8" height="11" rx="2" fill={(index * 37) % 100 < left ? VIOLET : "#dedbf2"} />)}</>;
  },
  "boiling point": ({ height }, result, time) => <><path d="M0 150L108 24l62 70 34-34 116 90z" fill="#9a8fb8" /><path d="M86 50l22-26 25 28-14 7-12-6-11 8z" fill="#fff" /><g transform={`translate(${40 + Math.min(62, (height! / 8800) * 62)} ${132 - (height! / 8800) * 94})`}><rect x="-13" y="-17" width="26" height="17" rx="3" fill={NAVY} />{[0, 1, 2].map((index) => <circle key={index} cx={(index - 1) * 8 + Math.sin(time * 3 + index) * 2} cy={-21 - loop(time + index * 0.4, 1.2) * 19} r="3.4" fill={BLUE} opacity={1 - loop(time + index * 0.4, 1.2)} />)}</g><rect x="262" y="20" width="12" height="96" rx="6" fill="#fff" stroke={NAVY} strokeWidth="2" /><rect x="265" y={113 - (result / 100) * 88} width="6" height={(result / 100) * 88} fill={RED} /><circle cx="268" cy="120" r="11" fill={RED} /></>,
  spreading: ({ people }, result, time) => {
    const reach = (result / people!) * 90 * Math.min(1, loop(time, 5) * 1.6);
    return <>{Array.from({ length: 90 }, (_, index) => { const [x, y] = [35 + (index % 15) * 18, 26 + Math.floor(index / 15) * 20]; const order = Math.hypot(x - 160, (y - 76) * 1.6) / 1.75; return <circle key={index} cx={x} cy={y} r="6.5" fill={order < reach ? RED : PALE} />; })}</>;
  },
  "stopping distance": ({ speed, think }, result, time) => {
    const scale = 232 / 420;
    const thinking = (speed! / 3.6) * think! * scale;
    const whole = Math.min(232, result * scale);
    const at = Math.min(1, loop(time, 3.4) * 1.4);
    const x = 22 + (1 - (1 - at) ** 2) * whole;
    return <><rect y="72" width="320" height="50" fill="#55547a" /><path d="M0 97h320" stroke="#fff" strokeWidth="3" strokeDasharray="16 14" /><rect x="40" y="128" width={Math.max(2, thinking)} height="9" fill={SUN} /><rect x={40 + thinking} y="128" width={Math.max(2, whole - thinking)} height="9" fill={RED} /><g transform={`translate(${x} 90)`}><path d="M-18 8v-11l9-4 6-9h15l8 10 9 3v11z" fill={BLUE} /><circle cx="-8" cy="9" r="5.5" fill={NAVY} /><circle cx="18" cy="9" r="5.5" fill={NAVY} /></g></>;
  },
  "heart beats": ({ rate }, _, time) => {
    const beat = loop(time, 60 / rate!);
    const size = 1 + Math.max(0, Math.sin(beat * Math.PI * 2)) * 0.16;
    return <><g transform={`translate(90 78) scale(${size})`}><path d="M0 38C-52 4-34-34-12-30-3-28 0-18 0-18S3-28 12-30C34-34 52 4 0 38z" fill={RED} /></g><path d={`M150 78${Array.from({ length: 3 }, () => "h18l6-9 7 34 9-52 8 35 5-8h4").join("")}`} stroke={RED} strokeWidth="3.5" fill="none" strokeDasharray="600" strokeDashoffset={600 - loop(time, 3) * 640} /></>;
  },
  "savings growing": ({ each, rate, years }) => {
    const grown = (year: number) => { const month = rate! / 1200; return month ? each! * (((1 + month) ** (year * 12) - 1) / month) : each! * year * 12; };
    const most = grown(years!);
    return <>{ground(136, "#e3dff6")}{Array.from({ length: Math.min(12, years!) }, (_, index) => { const bars = Math.min(12, years!); const year = ((index + 1) / bars) * years!; const [all, put] = [(grown(year) / most) * 112, ((each! * year * 12) / most) * 112]; const x = 34 + index * (252 / bars); return <g key={index}><rect x={x} y={136 - all} width={180 / bars} height={all} rx="3" fill={GREEN} /><rect x={x} y={136 - put} width={180 / bars} height={put} rx="3" fill={BLUE} /></g>; })}</>;
  },
  "home loan": ({ loan, years }, result) => {
    const all = result * years! * 12;
    const share = Math.min(1, loan! / all);
    return <><path d="M26 136V72l38-32 38 32v64z" fill={PALE} /><path d="M18 76l46-39 46 39" stroke={NAVY} strokeWidth="6" fill="none" strokeLinejoin="round" /><rect x="54" y="100" width="20" height="36" fill={VIOLET} /><rect x="136" y="68" width="160" height="30" rx="6" fill={SUN} /><rect x="136" y="68" width={160 * share} height="30" rx="6" fill={BLUE} /><text x="136" y="120" fontSize="12" fontWeight="700" fill={BLUE}>Borrowed</text><text x="296" y="120" fontSize="12" fontWeight="700" fill="#8a5200" textAnchor="end">Interest</text></>;
  },
};

export function FormulaPicture({ name, given, result, label }: { name: TopicName; given: Record<string, number>; result: number; label: string }) {
  const calm = useCalm();
  const [time, setTime] = useState(0.35);
  useEffect(() => {
    if (calm) return;
    let frame = 0;
    let last = 0;
    const began = performance.now();
    const tick = (now: number) => {
      // Thirty times a second is enough for a small drawing, and leaves room for everything else.
      if (now - last > 32 && !document.hidden) {
        last = now;
        setTime((now - began) / 1000);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [calm]);
  return <svg className="wt-formula-picture" viewBox="0 0 320 150" role="img" aria-label={label}>{PICTURES[name](given, result, time)}</svg>;
}
