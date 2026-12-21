import { useState, useMemo } from "react";
import type { GameRow } from "../types";
export const PAGE_SIZE = 12;
const aliases: Record<string, string> = {
  фишер: "fischer",
  спасский: "spassky",
  карлсен: "carlsen",
  таль: "tal",
  каспаров: "kasparov",
  карпов: "karpov",
  морфи: "morphy",
  капабланка: "capablanca",
  алехин: "alekhine",
  крамник: "kramnik",
  ананд: "anand",
  ботвинник: "botvinnik",
  накамура: "nakamura",
  непомнящий: "nepomniachtchi",
  смыслов: "smyslov",
  широв: "shirov",
  корчной: "korchnoi",
  бронштейн: "bronstein",
  петросян: "petrosian",
  полгар: "polgar",
  иванчук: "ivanchuk",
  гукеш: "gukesh",
  каруана: "caruana",
  штейниц: "steinitz",
  ласкер: "lasker",
  дин: "ding",
};
export function useLibrary(rows: GameRow[], owner = "guest") {
  const key = "chess-pocket:favorites:" + owner;
  const [favorites, setFavorites] = useState<Set<number>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(
        Array.isArray(saved) ? saved.filter(Number.isSafeInteger) : [],
      );
    } catch {
      return new Set();
    }
  });
  const [onlyFavorites, filterFavorites] = useState(false);
  const [saveError, setSaveError] = useState(false);
  function toggleFavorite(game: number) {
    const next = new Set(favorites);
    if (next.has(game)) next.delete(game);
    else next.add(game);
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
    setFavorites(next);
    if (onlyFavorites && portion.length === 1 && page) turn(page - 1);
  }
  const [q, query] = useState(""),
    [lo, from] = useState(""),
    [hi, to] = useState(""),
    [asc, sort] = useState(false),
    [page, turn] = useState(0),
    [id, pick] = useState<number | null>(null);
  const list = useMemo(() => {
    const words = q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .map((x) => aliases[x] || x);
    const filtered = rows.filter(
      (r) =>
        (!onlyFavorites || favorites.has(r.id)) &&
        (!lo || +r.day.slice(0, 4) >= +lo) &&
        (!hi || (r.day && +r.day.slice(0, 4) <= +hi)) &&
        words.every((x) => r.search.includes(x)),
    );
    if (asc)
      filtered.sort((a, b) =>
        a.day && b.day ? a.day.localeCompare(b.day) : +!!b.day - +!!a.day,
      );
    return filtered;
  }, [rows, q, lo, hi, asc, onlyFavorites, favorites]);
  const portion = list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE),
    row = portion.find((r) => r.id === id) || portion[0];
  function reset() {
    filterFavorites(false);
    query("");
    from("");
    to("");
    turn(0);
    sort(false);
  }
  function resume(game: GameRow) {
    reset();
    pick(game.id);
    turn(Math.floor(rows.indexOf(game) / PAGE_SIZE));
    requestAnimationFrame(() =>
      document.querySelector("aside")?.scrollIntoView({ block: "nearest" }),
    );
  }
  return {
    q,
    lo,
    hi,
    asc,
    page,
    row,
    portion,
    count: list.length,
    query,
    from,
    to,
    sort,
    turn,
    pick,
    reset,
    resume,
    favorites,
    onlyFavorites,
    filterFavorites,
    toggleFavorite,
    saveError,
  };
}
