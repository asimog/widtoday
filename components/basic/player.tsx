"use client";

import { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useCalm } from "@/components/kit";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** The little waves. They are the same each time for one recording, and only show how far it has played. */
const waves = (seed: string) => Array.from({ length: 28 }, (_, at) => 0.3 + 0.7 * Math.abs(Math.sin((seed.charCodeAt(at % seed.length) || 7) * 1.7 + at * 2.3)));

/** Plays a voice the family kept. It looks the same everywhere, on every device. */
export function Player({ file, label }: { file: string; label?: string }) {
  const sound = useRef<HTMLAudioElement>(null);
  const calm = useCalm();
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [long, setLong] = useState(0);
  const [lost, setLost] = useState(false);
  const part = long ? at / long : 0;
  const press = () => {
    const now = sound.current;
    if (!now) return;
    if (playing) now.pause();
    else void now.play().catch(() => setLost(true));
  };
  // Some recordings don't say how long they are until they have been played.
  const learn = (from: HTMLAudioElement) => Number.isFinite(from.duration) && setLong(from.duration);
  if (lost) return <p className="wt-text">This recording couldn&apos;t be played.</p>;
  return (
    <div className="wt-player" data-playing={playing && !calm}>
      <audio
        ref={sound} preload="none" src={`/api/files/${file}`}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => (setPlaying(false), setAt(0))}
        onLoadedMetadata={(event) => learn(event.currentTarget)} onDurationChange={(event) => learn(event.currentTarget)} onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
      />
      <button type="button" aria-label={`${playing ? "Pause" : "Play"}${label ? ` ${label}` : " the recording"}`} onClick={press}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
      <span className="wt-waves">
        {waves(file).map((high, index, all) => <i key={index} aria-hidden data-past={index / all.length < part} style={{ blockSize: `${high * 100}%` }} />)}
        <input type="range" aria-label="How far through" min={0} max={long || 1} step={0.1} value={at} disabled={!long} onChange={(event) => { const to = Number(event.target.value); setAt(to); if (sound.current) sound.current.currentTime = to; }} />
      </span>
      <time>{playing || at || long ? clock(playing || at ? at : long) : ""}</time>
    </div>
  );
}
