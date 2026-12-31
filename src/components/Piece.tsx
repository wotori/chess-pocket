import type { Color, PieceSymbol } from "chess.js";

const names = {
  p: "пешка",
  r: "ладья",
  b: "слон",
  n: "конь",
  q: "ферзь",
  k: "король",
};
// 48 units per square. Keep the pawn's silhouette smaller than the back rank.
const shapes = {
  p: (
    <>
      <path d="M12.5 39.5v-2.2q0-2 2.8-3.6c3-2.1 4.7-5.7 5.2-10.1a7 7 0 1 1 7 0c.5 4.4 2.2 8 5.2 10.1q2.8 1.6 2.8 3.6v2.2Z" />
      <path
        className="shade"
        d="M27 13c6 7-2 10.3-2 10.3.2 4.5 1.3 8 3.4 11.4L16 35l-2 3.5h20.5l-.7-3C29 32 27 28 26.6 23.2c4.2-2 4.7-8 .4-10.2"
      />
      <path className="detail" d="M19.2 24h9.6M16.5 34.8h15" />
    </>
  ),
  r: (
    <>
      <path d="M9 9h6.5v5h5.3V9h6.4v5h5.3V9H39v10l-5.7 4.2v9.3l4 4.4V41H10.7v-4.1l4-4.4v-9.3L9 19Z" />
      <path
        className="shade"
        d="M38 10h-3v7l-6.2 6v10l3 4H12v3h24.3v-2.8l-4-4.4V23l5.7-5Z"
      />
      <path className="detail" d="M10.5 18.3h27M15 23h18M15 32.4h18M12 37h24" />
    </>
  ),
  n: (
    <>
      <path d="M11 40.7c.8-6.6 3.6-10.4 9.5-15l2.2-4.1-5.4 2.1-4.2 5-5.3-1.6-1.2-4.3 7-9.2 1.8-6.9 5.5 3.1L23 5.6l3.8 4.2c9.1 2.2 13.7 11 13.7 23.1l-1.7 3.4v4.4Z" />
      <path
        className="shade"
        d="M23 10c10 6 8.5 13.6 5.3 18.6Q26 32 26 37H13l-.7 2.7h25.5v-4l1.7-3c-.1-13.2-5.7-21.1-16.5-22.7"
      />
      <path
        className="detail"
        d="M26.4 13c8.5 3.9 10.2 12.3 9.4 20.2M12.8 36.3h25M22.7 21.6l2-2.1M15.4 17.7l2.5-1.3M10.3 23.8l.6-.6"
      />
    </>
  ),
  b: (
    <>
      <circle cx="24" cy="8" r="3.3" />
      <path d="M17.1 29C9.4 22.4 17 15.6 24 10c7 5.6 14.6 12.4 6.9 19l-1 3.4c1.7 2 4.3 3.3 8.6 4.7l1.3 4.1c-6.2 1.1-11.6.2-15.8-2.2-4.2 2.4-9.6 3.3-15.8 2.2l1.3-4.1c4.3-1.4 6.9-2.7 8.6-4.7Z" />
      <path
        className="shade"
        d="M23.6 11.8C28 19.5 29 24 24 29v4c3 3.2 6.4 4.6 13 5l1.2 2.3Q30 41.5 24 38q-6 3.5-14.4 2.3l1-2q8-.2 13.4-5l5-.4 1-4c7-6.6-.8-12.5-6.4-16.8"
      />
      <path className="detail" d="m29.3 15.1-6.6 8.1M17 28.5h14M17.8 33h12.4" />
    </>
  ),
  q: (
    <>
      <path d="m6 15 10 8L14 11l7 10 3-13 3 13 7-10-2 12 10-8-8 15 1 5 3 3v3H10v-3l3-3 1-5Z" />
      <path className="shade" d="m40 17-11 13 1 5 2 3H11v2h26v-2l-3-3-1-5Z" />
      {[
        [6, 14],
        [14, 10],
        [24, 7],
        [34, 10],
        [42, 14],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.6" />
      ))}
      <path
        className="detail"
        d="M14 30q10-3.2 20 0M14 34.7q10-2.8 20 0M12 38h24"
      />
    </>
  ),
  k: (
    <>
      <path fill="none" strokeWidth="2.8" d="M24 4v9m-4-5.5h8" />
      <path d="M13.5 30C2 19.5 9.4 10.7 18.7 16Q20 11 24 11t5.3 5C38.6 10.7 46 19.5 34.5 30l-.7 4.2 3.4 3.7V41H10.8v-3.1l3.4-3.7Z" />
      <path
        className="shade"
        d="M35.7 16c2.4 5.6-2 10-6.5 13l-.4 5.4 2.7 3.6H12v2h24v-2l-3.3-3.5.8-5.2c6.1-5.4 7.7-11.3 2.2-13.3"
      />
      <path
        className="detail"
        d="M18.7 16c3.8 2.8 5.3 7.4 5.3 11 0-3.6 1.5-8.2 5.3-11M13.7 29.7q10.3-4 20.6 0M14.4 34q9.6-3.5 19.2 0M12.3 38h23.4"
      />
    </>
  ),
};
export function Piece({
  type,
  color,
  square,
}: {
  type: PieceSymbol;
  color: Color;
  square?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-hidden={!square}
      aria-label={
        square &&
        [square, color === "w" ? "Белые" : "Чёрные", names[type]].join(", ")
      }
      className={"piece " + color}
      data-piece={type}
      strokeWidth="1.85"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {shapes[type]}
    </svg>
  );
}
