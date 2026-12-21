export const origin =
  "https://chess-archive-wotori.spry-acorn-7841.chatgpt.site";
export interface Progress {
  game: number;
  ply: number;
  total: number;
  updated: number;
  completed: number;
}
export interface Me {
  owner: string;
  favorites: number[];
  name: string;
  session: string;
  progress: Progress[];
}
export type Study = Omit<Progress, "updated" | "completed"> & {
  updated?: number;
  title: string;
  result: string;
  moves: string;
};
export type Revision = Pick<Progress, "updated" | "completed">;
