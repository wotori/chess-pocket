import { useState, useMemo, useEffect } from "react";
import { Chess } from "chess.js";
import type { Database } from "sql.js";
import {
  formatDate as date,
  type User,
  type GameRow,
  type Position,
  type Notify,
} from "../types";
import { loadMoves } from "../services/database";
import { useProgress } from "../hooks/useProgress";
import { ChessBoard } from "./ChessBoard";
export function GamePlayer({
  db,
  row,
  user,
  notify,
  favorite,
  toggleFavorite,
}: {
  db: Database;
  row: GameRow;
  user: User | null;
  notify: Notify;
  favorite: boolean;
  toggleFavorite: (id: number) => void;
}) {
  const { id, day: d, white: w, black: b, result: res, event, round } = row;
  const [step, set] = useState(user?.byGame.get(id)?.ply || 0),
    [blind, hide] = useState(false),
    [playing, play] = useState(false);
  const moves = useMemo(() => loadMoves(db, id), [db, id]);
  const positions = useMemo(() => {
    const c = new Chess(),
      a: Position[] = [{ board: c.board() }];
    for (const san of moves) {
      const m = c.move(san);
      a.push({ move: m, board: c.board() });
    }
    return a;
  }, [moves]);
  const p = positions[step],
    last = moves.length;
  const changed = useProgress(user, row, positions, step, notify);
  function go(n: number) {
    changed.current = true;
    play(false);
    set(Math.max(0, Math.min(n, last)));
  }
  useEffect(() => {
    if (!playing) return;
    if (step === last) {
      play(false);
      return;
    }
    const t = setTimeout(() => {
      changed.current = true;
      set(step + 1);
    }, 1800);
    return () => clearTimeout(t);
  }, [playing, step]);
  return (
    <aside>
      <div className="split">
        <small>
          {date(d)} · {event}
          {round !== "?" ? " · № " + round : ""}
        </small>
        <button onClick={() => hide(!blind)}>
          {blind ? "К доске" : "Вслепую"}
        </button>
      </div>
      <button
        aria-pressed={favorite}
        className={favorite ? "accent" : ""}
        onClick={() => toggleFavorite(id)}
      >
        {favorite ? "★ В избранном" : "☆ В избранное"}
      </button>
      <h2>
        {w} — {b}
      </h2>
      <ChessBoard p={p} hidden={blind ? moves[step - 1] || "Начало" : null} />
      <div className="split move">
        <b>
          {step
            ? Math.ceil(step / 2) + (step % 2 ? ". " : "... ") + moves[step - 1]
            : "Начало партии"}{" "}
          {step === last && res}
        </b>
        <small>
          {step} / {last}
        </small>
      </div>
      <input
        aria-label="Полуход"
        type="range"
        min="0"
        max={last}
        value={step}
        onChange={(e) => go(+e.target.value)}
      />
      <div className="controls">
        <button disabled={!step} onClick={() => go(0)}>
          В начало
        </button>
        <button disabled={!step} onClick={() => go(step - 1)}>
          Назад
        </button>
        <button
          className="accent"
          onClick={() => {
            if (step === last) set(0);
            play(!playing);
          }}
        >
          {playing ? "Пауза" : "Авто"}
        </button>
        <button disabled={step === last} onClick={() => go(step + 1)}>
          Далее
        </button>
      </div>
    </aside>
  );
}
