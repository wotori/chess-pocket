import { useEffect, useRef } from "react";
import type { GameRow, User, Position, Notify } from "../types";
import { record } from "../services/progress";
export function useProgress(
  user: User | null,
  row: GameRow,
  positions: Position[],
  step: number,
  notify: Notify,
) {
  const changed = useRef(false);
  const pending = useRef<null | (() => void)>(null);
  useEffect(() => {
    const flush = () => pending.current?.();
    if (user) user.flush = flush;
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
  useEffect(() => {
    if (!changed.current || !user) return;
    pending.current = () => {
      pending.current = null;
      record(user, row, positions, step, notify);
    };
    const timer = setTimeout(() => pending.current?.(), 400);
    return () => clearTimeout(timer);
  }, [step]);
  return changed;
}
