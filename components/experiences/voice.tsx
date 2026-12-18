"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/**
 * A recording of one page made by the reading-voice service, or null when it is off, at its limit or
 * not working. The app gives it; a story never fetches by itself.
 */
export const MadeVoice = createContext<((page: number | null, words: string) => Promise<string | null>) | null>(null);

/** Whether reading aloud was on, so the next page or part keeps reading while the page is open. */
const wanted = { on: false };

/**
 * Reads pages aloud while "Read to me" is on: the service's voice when there is one, otherwise the
 * browser's own. Turning a page reads the new one; turning it off, or leaving, stops at once.
 */
export function useReadAloud() {
  const made = useContext(MadeVoice);
  const [on, setOn] = useState(wanted.on);
  const [busy, setBusy] = useState(false);
  const playing = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const stop = useCallback(() => {
    turn.current++;
    playing.current?.pause();
    playing.current = null;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);
  const read = useCallback(
    async (page: number | null, words: string) => {
      stop();
      const said = words.trim();
      if (!said) return;
      const mine = turn.current;
      setBusy(true);
      const url = made ? await made(page, said).catch(() => null) : null;
      setBusy(false);
      if (mine !== turn.current) return;
      if (url) {
        const audio = new Audio(url);
        playing.current = audio;
        void audio.play().catch(() => {});
        return;
      }
      if (typeof speechSynthesis === "undefined") return;
      const voice = new SpeechSynthesisUtterance(said);
      voice.rate = 0.95;
      speechSynthesis.speak(voice);
    },
    [made, stop],
  );
  useEffect(() => stop, [stop]);
  return { on, busy, read, toggle: (next: boolean) => ((wanted.on = next), setOn(next), next ? undefined : stop()) };
}

/** The switch that turns reading aloud on and off. */
export function ReadToMe({ on, busy, onChange }: { on: boolean; busy: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="wt-read-to-me" role="switch" aria-checked={on} aria-busy={busy} onClick={() => onChange(!on)}>
      {on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
      {on ? "Reading to you" : "Read to me"}
    </button>
  );
}
