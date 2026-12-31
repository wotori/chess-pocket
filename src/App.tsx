import { Icon } from "./components/Icon";
import { Piece } from "./components/Piece";
import { loginUrl } from "./services/auth";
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
  // Keep the board mounted above the mobile search even when the query
  // temporarily has no matches. Otherwise the focused input jumps off screen.
  const [row, setRow] = useState(library.row);
  if (library.row && library.row !== row) setRow(library.row);
  const login = loginUrl(row?.id);
  useEffect(() => {
    if (!user || !row) return;
    const url = new URL(location.href);
    url.searchParams.set("game", String(row.id));
    history.replaceState(history.state, "", url);
  }, [user, row]);
  const links = (
    <div className="links">
      <a href="https://github.com/wotori/chess-pocket">
        GitHub <Icon name="external" size={16} />
      </a>
      <a href={blob} download="games.sqlite">
        <Icon name="download" size={17} /> Скачать SQLite
      </a>
    </div>
  );
  return (
    <>
      <header>
        <nav>
          <b className="brand">
            <Piece type="n" color="w" />
            Chess Pocket
          </b>
          <div className="nav-actions">
            {links}
            <a className="jump" href="#library">
              <Icon name="list" size={18} />
              Картотека
            </a>
            {login && (
              <a
                className="profile-link"
                href={user ? "#profile" : login}
                title={user ? "Профиль" : "Войти через Ekza или Zhong"}
              >
                <Icon name="user" size={17} />
                <span>{user ? "Профиль" : "Войти"}</span>
              </a>
            )}
          </div>
        </nav>
      </header>
      <main>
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
        <section id="library">
          <div className="split library-title">
            <h1>Картотека партий</h1>
            {row && (
              <a className="jump" href="#game">
                <Icon name="up" size={16} />К доске
              </a>
            )}
          </div>
          <Profile
            login={login}
            user={user}
            rows={rows}
            status={status}
            resume={library.resume}
          />
          <GameLibrary {...library} />
          <footer>
            {links}
            Данные ·{" "}
            <a href="https://www.pgnmentor.com/files.html">PGN Mentor</a>.{" "}
            <a href="https://en.wikipedia.org/wiki/World_Chess_Championship_1972">
              Рейкьявик 1972
            </a>
            . Неполные даты показаны как есть.
          </footer>
        </section>
      </main>
    </>
  );
}
