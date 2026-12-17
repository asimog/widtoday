"use client";

import { useEffect, useRef, useState } from "react";

/** Records a voice. It starts and stops only when pressed, and shows that it is on. */
export function useRecorder(onDone: (note: Blob, seconds: number) => void) {
  const [on, setOn] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const toggle = async (failed: (message: string) => void) => {
    if (recorder.current) return recorder.current.stop();
    try {
      const sound = await navigator.mediaDevices.getUserMedia({ audio: true });
      const made = new MediaRecorder(sound);
      const parts: Blob[] = [];
      const started = Date.now();
      made.ondataavailable = (event) => parts.push(event.data);
      made.onstop = () => {
        sound.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        setOn(false);
        onDone(new Blob(parts, { type: made.mimeType.split(";")[0] }), Math.max(1, (Date.now() - started) / 1000));
      };
      recorder.current = made;
      made.start();
      setOn(true);
    } catch {
      failed("We can't use your microphone. Check that your browser allows it.");
    }
  };
  useEffect(() => () => recorder.current?.stop(), []);
  return { on, toggle };
}
