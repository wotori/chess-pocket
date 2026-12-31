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
import { Icon } from "./Icon";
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
    [flipped, flip] = useState(false),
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
  const move = step
    ? Math.ceil(step / 2) + (step % 2 ? ". " : "... ") + moves[step - 1]
    : "Начало партии";
  function player(white: boolean) {
    const active = step < last && (step % 2 === 0) === white;
    return (
      <div className="opponent">
        <i
          className={white ? "stone white" : "stone"}
          role="img"
          aria-label={white ? "Белые" : "Чёрные"}
        />
        <b>{white ? w : b}</b>
        {active && (
          <span className="turn">{white ? "Ход белых" : "Ход чёрных"}</span>
        )}
      </div>
    );
  }
  const favoriteLabel = favorite ? "В избранном" : "В избранное";
  const blindLabel = blind ? "К доске" : "Вслепую";
  const playLabel = playing ? "Пауза" : "Авто";
  return (
    <aside id="game" aria-label="Просмотр партии">
      <div className="event">
        <div>
          <h2>{event}</h2>
          <small>
            {date(d)}
            {round !== "?" && (
              <>
                {" "}
                · <span>Тур {round}</span>
              </>
            )}
          </small>
        </div>
        <div className="tools">
          <button
            type="button"
            aria-label={favoriteLabel}
            title={favoriteLabel}
            aria-pressed={favorite}
            onClick={() => toggleFavorite(id)}
          >
            <Icon name="star" filled={favorite} />
          </button>
          <button
            type="button"
            aria-label={blindLabel}
            title={blindLabel}
            aria-pressed={blind}
            onClick={() => hide(!blind)}
          >
            <Icon name={blind ? "eye" : "blind"} />
          </button>
          <button
            type="button"
            aria-label="Перевернуть доску"
            title="Перевернуть доску"
            onClick={() => flip(!flipped)}
          >
            <Icon name="flip" />
          </button>
        </div>
      </div>
      {player(flipped)}
      <ChessBoard
        p={p}
        hidden={blind ? moves[step - 1] || "Начало" : null}
        flipped={flipped}
      />
      {player(!flipped)}
      <div className="split move">
        <b aria-live="polite">
          {move}
          {step === last && " · " + res.replace("1/2-1/2", "½–½")}
        </b>
        <small>
          {step} / {last}
        </small>
      </div>
      <input
        aria-label="Полуход"
        aria-valuetext={move}
        type="range"
        min="0"
        max={last}
        value={step}
        style={{
          backgroundSize: (100 * step) / (last || 1) + "% 4px, 100% 4px",
        }}
        onChange={(e) => go(+e.target.value)}
      />
      <div className="controls">
        <button
          aria-label="В начало"
          title="В начало"
          disabled={!step}
          onClick={() => go(0)}
        >
          <Icon name="first" size={23} />
        </button>
        <button
          aria-label="Назад"
          title="Назад"
          disabled={!step}
          onClick={() => go(step - 1)}
        >
          <Icon name="previous" size={24} />
        </button>
        <button
          className="play"
          aria-label={playLabel}
          title={playLabel}
          onClick={() => {
            if (step === last) set(0);
            play(!playing);
          }}
        >
          <Icon name={playing ? "pause" : "play"} size={24} filled />
        </button>
        <button
          aria-label="Далее"
          title="Далее"
          disabled={step === last}
          onClick={() => go(step + 1)}
        >
          <Icon name="next" size={24} />
        </button>
        <button
          aria-label="В конец"
          title="В конец"
          disabled={step === last}
          onClick={() => go(last)}
        >
          <Icon name="last" size={23} />
        </button>
      </div>
    </aside>
  );
}
