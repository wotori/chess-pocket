import type { Position } from "../types";
const symbols = { k: "♚", q: "♛", r: "♜", n: "♞", b: "♝", p: "♟" };
export function ChessBoard({
  p,
  hidden,
}: {
  p: Position;
  hidden: string | null;
}) {
  return (
    <div className="board">
      {hidden ? (
        <strong>{hidden}</strong>
      ) : (
        p.board.flat().map((piece, i) => {
          const sq = "abcdefgh"[i % 8] + (8 - (i >> 3));
          return (
            <div
              key={i}
              className={
                sq === p.move?.from || sq === p.move?.to
                  ? "hit"
                  : (i + (i >> 3)) % 2
                    ? "dark"
                    : ""
              }
            >
              {piece && (
                <span className={piece.color}>{symbols[piece.type]}</span>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
