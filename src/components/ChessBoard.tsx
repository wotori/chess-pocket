import type { Position } from "../types";
import { Piece } from "./Piece";

export function ChessBoard({
  p,
  hidden,
  flipped,
}: {
  p: Position;
  hidden: string | null;
  flipped: boolean;
}) {
  const board = p.board.flat();
  if (flipped) board.reverse();
  return (
    <div className="board" aria-label="Шахматная доска" role="group">
      {hidden ? (
        <strong>{hidden}</strong>
      ) : (
        board.map((piece, i) => {
          const index = flipped ? 63 - i : i;
          const sq = "abcdefgh"[index % 8] + (8 - (index >> 3));
          const dark = (i + (i >> 3)) % 2;
          const hit = sq === p.move?.from || sq === p.move?.to;
          return (
            <div
              key={sq}
              className={"square" + (dark ? " dark" : "") + (hit ? " hit" : "")}
              data-square={sq}
            >
              {i % 8 === 0 && (
                <span aria-hidden="true" className="rank">
                  {sq[1]}
                </span>
              )}
              {i >= 56 && (
                <span aria-hidden="true" className="file">
                  {sq[0]}
                </span>
              )}
              {piece && (
                <Piece square={sq} type={piece.type} color={piece.color} />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
