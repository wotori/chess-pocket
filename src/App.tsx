import { retryPositions } from "./services/progress";
import { useEffect, useState } from "react";
import { Profile } from "./components/Profile";
import { GamePlayer } from "./components/GamePlayer";
import { GameLibrary } from "./components/GameLibrary";
import type { Database } from "sql.js";
import type { GameRow, User } from "./types";
import { useLibrary } from "./hooks/useLibrary";
export function App({
  db,
  rows,
  blob,
  user,
}: {
  db: Database;
  rows: GameRow[];
  blob: string;
  user: User | null;
}) {
  const [status, notify] = useState("");
  useEffect(() => {
    if (!user) return;
    const retry = () => retryPositions(user, notify);
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [user]);
  const library = useLibrary(rows, user);
  const { row } = library;
  return (
    <>
      <header>
        <nav>
          <b>♞ Chess Pocket</b>
          <div>
            <a href="https://github.com/wotori/chess-pocket">GitHub</a>
            <a href={blob} download="games.sqlite">
              Скачать SQLite
            </a>
          </div>
        </nav>
      </header>
      <main>
        <section>
          <h1>Картотека партий</h1>
          <Profile
            user={user}
            rows={rows}
            status={status}
            resume={library.resume}
          />
          <GameLibrary {...library} />
          <footer>
            Данные ·{" "}
            <a href="https://www.pgnmentor.com/files.html">PGN Mentor</a>.{" "}
            <a href="https://en.wikipedia.org/wiki/World_Chess_Championship_1972">
              Рейкьявик 1972
            </a>
            . Неполные даты показаны как есть.
          </footer>
        </section>
        {row && (
          <GamePlayer
            user={user}
            notify={notify}
            db={db}
            key={row.id}
            favorite={library.favorites.has(row.id)}
            toggleFavorite={library.toggleFavorite}
            row={row}
          />
        )}
      </main>
    </>
  );
}
