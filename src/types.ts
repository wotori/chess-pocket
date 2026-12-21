import type { Chess, Move } from "chess.js";
import type { Progress, Me } from "../shared/protocol";
export interface GameRow {
  id: number;
  day: string;
  white: string;
  black: string;
  result: string;
  event: string;
  round: string;
  search: string;
}
export interface Position {
  board: ReturnType<Chess["board"]>;
  move?: Move;
}
export interface User extends Me {
  byGame: Map<number, Progress>;
  queue: Promise<void>;
  flush?: () => void;
}
export type Notify = (message: string) => void;
export const formatDate = (d: string) =>
  d ? d.split("-").reverse().join(".") : "Без даты";
