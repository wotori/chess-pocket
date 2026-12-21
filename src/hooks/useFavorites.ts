import { useEffect, useState, useRef } from "react";
import { api } from "../services/auth";
import type { User } from "../types";

type Pending = Record<string, boolean>;
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function useFavorites(user: User | null) {
  const key = "chess-pocket:favorites:" + (user?.owner ?? "guest");
  const queueKey = key + ":pending";
  const pending = useRef<Pending>(read(queueKey, {}));
  const [saveError, setSaveError] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const [favorites, setFavorites] = useState(() => {
    const saved = user?.favorites ?? read<number[]>(key, []);
    const ids = new Set<number>(
      Array.isArray(saved) ? saved.filter(Number.isSafeInteger) : [],
    );
    for (const [id, on] of Object.entries(pending.current))
      on ? ids.add(+id) : ids.delete(+id);
    return ids;
  });

  async function sync() {
    if (!user || busy.current) return;
    busy.current = true;
    try {
      while (Object.keys(pending.current).length) {
        const entry = Object.entries(pending.current).sort(
          (a, b) => Number(a[1]) - Number(b[1]),
        )[0];
        const [id, active] = entry;
        await api("favorites", user.session, { game: +id, active });
        if (pending.current[id] === active) delete pending.current[id];
        localStorage.setItem(queueKey, JSON.stringify(pending.current));
      }
      const data = await api<{ owner: string; favorites: number[] }>(
        "favorites",
      );
      if (data.owner !== user.owner)
        throw Error("Обновите страницу после смены профиля");
      if (!Object.keys(pending.current).length) {
        setFavorites(new Set(data.favorites));
        setNotice("");
      } else queueMicrotask(() => void sync());
    } catch (e) {
      setNotice(
        e instanceof TypeError
          ? "Нет связи. Повторим синхронизацию автоматически."
          : e instanceof Error
            ? e.message
            : "Не удалось обновить избранное",
      );
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      if (!document.hidden) void sync();
    };
    refresh();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user]);
  function toggle(game: number) {
    const next = new Set(favorites);
    if (next.has(game)) next.delete(game);
    else {
      if (user && next.size >= 256) {
        setNotice("В профиле помещается 256 избранных партий");
        return;
      }
      next.add(game);
    }
    setFavorites(next);
    try {
      if (user) {
        pending.current[game] = next.has(game);
        localStorage.setItem(queueKey, JSON.stringify(pending.current));
      } else localStorage.setItem(key, JSON.stringify([...next]));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
    void sync();
  }
  return { favorites, toggle, saveError, notice };
}
