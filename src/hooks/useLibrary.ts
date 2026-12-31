import { initialGame } from "../services/auth";
import { useFavorites } from "./useFavorites";
import type { User } from "../types";
import { useState, useMemo } from "react";
import type { GameRow } from "../types";
export const PAGE_SIZE = 12;
export const aliases: Record<string, string> = {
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
  корчной: "kortschnoj",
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
export function useLibrary(rows: GameRow[], user: User | null) {
  const { favorites, toggle, saveError, notice } = useFavorites(user);
  const [onlyFavorites, filterFavorites] = useState(false);
  function toggleFavorite(game: number) {
    toggle(game);
    if (onlyFavorites && portion.length === 1 && page) turn(page - 1);
  }
  const [player, setPlayer] = useState("");
  const names = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { white, black } of rows) {
      counts.set(white, (counts.get(white) || 0) + 1);
      if (white !== black) counts.set(black, (counts.get(black) || 0) + 1);
    }
    const collator = new Intl.Collator("en");
    return [...counts].sort(([a], [b]) => collator.compare(a, b));
  }, [rows]);
  function choose(name: string) {
    reset();
    setPlayer(name);
  }
  const [initialIndex] = useState(() => {
    const id = initialGame() ?? user?.progress[0]?.game;
    return id
      ? Math.max(
          0,
          rows.findIndex((row) => row.id === id),
        )
      : 0;
  });
  const [q, query] = useState(""),
    [lo, from] = useState(""),
    [hi, to] = useState(""),
    [asc, sort] = useState(false),
    [requestedPage, turn] = useState(Math.floor(initialIndex / PAGE_SIZE)),
    [id, pick] = useState<number | null>(rows[initialIndex]?.id ?? null);
  const list = useMemo(() => {
    const words = q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .map((x) => aliases[x] || x);
    const filtered = rows.filter(
      (r) =>
        (!player || r.white === player || r.black === player) &&
        (!onlyFavorites || favorites.has(r.id)) &&
        (!lo || +r.day.slice(0, 4) >= +lo) &&
        (!hi || (r.day && +r.day.slice(0, 4) <= +hi)) &&
        words.every((x) =>
          player
            ? (r.white === player ? r.black : r.white).toLowerCase().includes(x)
            : r.search.includes(x),
        ),
    );
    if (asc)
      filtered.sort((a, b) =>
        a.day && b.day ? a.day.localeCompare(b.day) : +!!b.day - +!!a.day,
      );
    return filtered;
  }, [rows, q, lo, hi, asc, onlyFavorites, favorites, player]);
  const page = Math.min(
    requestedPage,
    Math.max(0, Math.ceil(list.length / PAGE_SIZE) - 1),
  );
  const portion = list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE),
    row = portion.find((r) => r.id === id) || portion[0];
  function reset() {
    setPlayer("");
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
    names,
    player,
    choose,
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
    notice,
  };
}
