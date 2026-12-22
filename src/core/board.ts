/** `seed` is there only on tournament runs. */
export interface Entry { readonly name: string; readonly score: number; readonly read: number; readonly crew: boolean; readonly at: number; readonly seed?: number }
export const BOARD_SIZE = 8;
export const MAX_SEED = 2147483647;

export const isSeed = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_SEED;

/** One list of the board. Solo and crew runs are ranked apart: a shouting queue is a real advantage. So is each seed. */
export const listOf = (board: readonly Entry[], crew: boolean, seed?: number): Entry[] =>
  board.filter((e) => e.crew === crew && e.seed === seed);

export const rankOf = (board: readonly Entry[], score: number, crew: boolean, seed?: number): number =>
  listOf(board, crew, seed).filter((e) => e.score >= score).length + 1;

/** Only the list the entry joins is cut to size; the others are kept as they are. The sort is stable, so on a tie the new entry comes last. */
export function addEntry(board: readonly Entry[], entry: Entry): Entry[] {
  const all = [...board, entry].sort((a, b) => b.score - a.score);
  const dropped = new Set(listOf(all, entry.crew, entry.seed).slice(BOARD_SIZE));
  return all.filter((e) => !dropped.has(e));
}

/** Whatever is in storage, the booth must start: anything unreadable is an empty board. */
export function parseBoard(raw: string | null): Entry[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((e): e is Entry => typeof e === 'object' && e !== null
      && typeof e.name === 'string' && /^[A-Z0-9]{1,3}$/.test(e.name)
      && Number.isFinite(e.score) && Number.isFinite(e.read) && typeof e.crew === 'boolean' && Number.isFinite(e.at)
      && (e.seed === undefined || isSeed(e.seed)));
  } catch {
    return [];
  }
}
