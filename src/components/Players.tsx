import { Icon } from "./Icon";
import { type ReactNode, useState } from "react";
import { aliases } from "../hooks/useLibrary";

export function Players({
  names,
  player,
  choose,
  children,
}: {
  children: ReactNode;
  names: [string, number][];
  player: string;
  choose: (name: string) => void;
}) {
  const [open, show] = useState(false);
  const [text, search] = useState("");
  const [page, turn] = useState(0);
  const term = text.trim().toLowerCase();
  const match = aliases[term] || term;
  const list = open
    ? names.filter(
        ([n]) =>
          n.toLowerCase().startsWith(match) ||
          Object.entries(aliases).some(
            ([ru, en]) => ru.startsWith(term) && n.toLowerCase() === en,
          ),
      )
    : [];
  const size = 12;
  function filter(q: string) {
    search(q);
    turn(0);
  }
  return (
    <div className="players">
      <div className="filters">
        <button
          className={open || player ? "accent" : ""}
          aria-expanded={open}
          onClick={() => show(!open)}
        >
          <Icon name="people" size={17} /> Шахматисты
        </button>
        {children}
      </div>
      {(player || open) && (
        <div className="split selection">
          {player ? (
            <>
              <b>{player}</b>
              <button
                onClick={() => {
                  choose("");
                  show(false);
                }}
              >
                Все партии ×
              </button>
            </>
          ) : (
            <small>{names.length.toLocaleString("ru")} имён</small>
          )}
        </div>
      )}
      {open && (
        <>
          <input
            autoFocus
            type="search"
            aria-label="Фамилия шахматиста"
            placeholder="Начните вводить фамилию"
            value={text}
            onChange={(e) => filter(e.target.value)}
          />
          <div className="alphabet">
            {Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").map((c) => (
              <button
                key={c}
                className={text === c ? "accent" : ""}
                onClick={() => filter(text === c ? "" : c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="names">
            {list.slice(page * size, page * size + size).map(([n, count]) => (
              <button
                key={n}
                onClick={() => {
                  choose(n);
                  show(false);
                }}
              >
                <span>{n}</span>
                <small>{count}</small>
              </button>
            ))}
          </div>
          {list.length ? (
            <div className="split">
              <button disabled={!page} onClick={() => turn(page - 1)}>
                Назад
              </button>
              <small>
                {page + 1} / {Math.ceil(list.length / size)}
              </small>
              <button
                disabled={(page + 1) * size >= list.length}
                onClick={() => turn(page + 1)}
              >
                Дальше
              </button>
            </div>
          ) : (
            <p>Нет совпадений. Попробуйте латиницу.</p>
          )}
        </>
      )}
    </div>
  );
}
