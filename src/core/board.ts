export interface Entry { readonly name: string; readonly score: number; readonly read: number; readonly crew: boolean; readonly at: number }
export const BOARD_SIZE = 8;

/** Solo and crew runs are ranked apart: a shouting queue is a real advantage. */
export const rankOf = (board: readonly Entry[], score: number, crew: boolean): number =>
  board.filter((e) => e.crew === crew && e.score >= score).length + 1;

export function addEntry(board: readonly Entry[], entry: Entry): Entry[] {
  const all = [...board, entry].sort((a, b) => b.score - a.score || a.at - b.at);
  return [...all.filter((e) => !e.crew).slice(0, BOARD_SIZE), ...all.filter((e) => e.crew).slice(0, BOARD_SIZE)];
}

/** Whatever is in storage, the booth must start: anything unreadable is an empty board. */
export function parseBoard(raw: string | null): Entry[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((e): e is Entry => typeof e === 'object' && e !== null
      && typeof e.name === 'string' && /^[A-Z0-9]{1,3}$/.test(e.name)
      && Number.isFinite(e.score) && Number.isFinite(e.read) && typeof e.crew === 'boolean' && Number.isFinite(e.at));
  } catch {
    return [];
  }
}
