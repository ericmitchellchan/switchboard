// A side-menu band's open/closed state, persisted per band under
// `switchboard:sidemenu:<key>` so a band reopens as it was left. Shared by the
// menu's own bands and the threads band.

import { useCallback, useState } from "react";

export function useBandOpen(key: string, initial: boolean): [boolean, () => void] {
  const storageKey = `switchboard:sidemenu:${key}`;
  const [open, setOpen] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored === null ? initial : stored === "open";
    } catch {
      return initial;
    }
  });
  const toggle = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, next ? "open" : "closed");
      } catch {
        // ignore
      }
      return next;
    });
  }, [storageKey]);
  return [open, toggle];
}
