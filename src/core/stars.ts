/** Stars of one win (GDD §1): ★1 for the win, ★2 without hints, ★3 with the gift packed. Each is earned on its own. */
export interface Stars {
  readonly won: true;
  readonly noHints: boolean;
  readonly gift: boolean;
  readonly count: number;
}

export function starsFor(giftPlaced: boolean, hintsUsed: number): Stars {
  const noHints = hintsUsed === 0;
  return { won: true, noHints, gift: giftPlaced, count: 1 + Number(noHints) + Number(giftPlaced) };
}
