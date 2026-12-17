"use client";

import { useEffect, type ReactNode } from "react";
import { Sheet } from "konsta/react";
import styles from "./shell.module.css";

/** A sheet from the bottom. While it is closed, nothing in it can be reached by a keyboard or a screen reader. */
export function AppSheet({ opened, onClose, label, children }: { opened: boolean; onClose: () => void; label?: string; children: ReactNode }) {
  useEffect(() => {
    if (!opened) return;
    const before = document.activeElement as HTMLElement | null;
    const leave = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    addEventListener("keydown", leave);
    return () => {
      removeEventListener("keydown", leave);
      before?.focus?.();
    };
  }, [onClose, opened]);
  return (
    <Sheet className={styles.sheet} opened={opened} onBackdropClick={onClose} role="dialog" aria-modal aria-label={label} inert={!opened}>
      {opened ? children : null}
    </Sheet>
  );
}
