import { Icon } from "./Icon";
import { Players } from "./Players";
import { formatDate as date } from "../types";
const fmt = (n: number) => n.toLocaleString("ru");
import { PAGE_SIZE, type useLibrary } from "../hooks/useLibrary";
type Props = ReturnType<typeof useLibrary>;
export function GameLibrary({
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
  count,
  query,
  from,
  to,
  sort,
  turn,
  pick,
  reset,
  favorites,
  onlyFavorites,
  filterFavorites,
  saveError,
  notice,
}: Props) {
  return (
    <>
      <Players names={names} player={player} choose={choose}>
        <button
          aria-pressed={onlyFavorites}
          className={onlyFavorites ? "accent" : ""}
          onClick={() => {
            filterFavorites(!onlyFavorites);
            turn(0);
          }}
        >
          <Icon name="star" size={16} filled={onlyFavorites} />
          Избранное ({favorites.size})
        </button>
        <button onClick={reset} className="reset">
          Сбросить
        </button>
      </Players>
      <div className="search">
        <div className="query">
          <Icon name="search" size={19} />
          <input
            type="search"
            placeholder={player ? "Соперник" : "Игроки или турнир"}
            aria-label="Поиск"
            value={q}
            onChange={(e) => {
              query(e.target.value);
              turn(0);
            }}
          />
        </div>
        {(
          [
            ["Год от", lo, from],
            ["Год до", hi, to],
          ] as const
        ).map(([label, v, f]) => (
          <input
            key={label}
            aria-label={label}
            inputMode="numeric"
            placeholder={label}
            value={v}
            onChange={(e) => {
              f(e.target.value.replace(/\D/g, "").slice(0, 4));
              turn(0);
            }}
          />
        ))}
      </div>
      <div className="chips">
        {["Фишер", "Спасский", "Таль", "Каспаров", "Карлсен"].map((n) => (
          <button
            key={n}
            aria-pressed={q === n}
            className={q === n ? "accent" : ""}
            onClick={() => {
              query(q === n ? "" : n);
              turn(0);
            }}
          >
            {n}
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {saveError && (
        <p role="alert">
          Избранное доступно только до закрытия страницы. Проверьте настройки
          хранилища браузера.
        </p>
      )}
      <div className="split meta">
        <b>{fmt(count)} партий</b>
        <button
          onClick={() => {
            sort(!asc);
            turn(0);
          }}
        >
          {asc ? "Сначала старые" : "Сначала новые"}{" "}
          <Icon name="sort" size={16} />
        </button>
      </div>
      {portion.map(
        ({
          id: i,
          day: d,
          white: w,
          black: b,
          result: r,
          event: e,
          round: num,
        }) => (
          <button
            className={"row " + (row?.id === i ? "chosen" : "")}
            key={i}
            aria-current={row?.id === i ? "true" : undefined}
            onClick={() => {
              pick(i);
              if (innerWidth < 800)
                requestAnimationFrame(() =>
                  document
                    .querySelector("aside")
                    ?.scrollIntoView({ block: "start" }),
                );
            }}
          >
            <time>{date(d)}</time>
            <b>
              {favorites.has(i) && <Icon name="star" size={14} filled />}
              {w} — {b}
            </b>
            <small>
              {e}
              {num !== "?" ? " · № " + num : ""}
            </small>
            <em>{r.replace("1/2-1/2", "½–½").replace("-", "–")}</em>
          </button>
        ),
      )}
      {!row ? (
        onlyFavorites && !favorites.size ? (
          <p>Здесь появятся партии, которые вы отметите звёздочкой.</p>
        ) : (
          <p>Нет партий. Проверьте фамилию и годы или сбросьте фильтры.</p>
        )
      ) : (
        <div className="split pages">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            Назад
          </button>
          {page + 1} / {Math.ceil(count / PAGE_SIZE)}
          <button
            disabled={(page + 1) * PAGE_SIZE >= count}
            onClick={() => turn(page + 1)}
          >
            Дальше
          </button>
        </div>
      )}
    </>
  );
}
