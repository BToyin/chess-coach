/**
 * Hand-checked exchanges for M2-01, worked out from chess and spec 6.3, not from any code.
 *
 * `see` is what the side making `move` nets, in pawns (P1 N3 B3 R5 Q9). The first move is always
 * played; after it, each side captures on the target square with its least valuable piece that
 * legally can, or stops if going on would lose material.
 */

export interface SeeCase {
  name: string;
  fen: string;
  move: string;
  see: number;
  why: string;
}

/** Plain exchanges: counting, stopping in time, and using the least valuable piece first. */
export const EXCHANGES: SeeCase[] = [
  {
    name: "pawn takes a defended knight",
    fen: "6k1/8/4p3/3n4/4P3/8/8/6K1 w - - 0 1",
    move: "e4d5",
    see: 2,
    why: "exd5 (+3) exd5 (-1).",
  },
  {
    name: "queen takes a pawn defended by a pawn",
    fen: "6k1/8/4p3/3p4/8/8/8/3Q2K1 w - - 0 1",
    move: "d1d5",
    see: -8,
    why: "Qxd5 (+1) exd5 (-9). The first move is played even though it loses.",
  },
  {
    name: "Black queen takes a rook defended by a pawn",
    fen: "6k1/8/1q6/8/3R4/2P5/8/6K1 b - - 0 1",
    move: "b6d4",
    see: -4,
    why: "Qxd4+ (+5) cxd4 (-9).",
  },
  {
    name: "rook trade with the king recapturing",
    fen: "3rk3/8/8/8/8/8/8/3R2K1 w - - 0 1",
    move: "d1d8",
    see: 0,
    why: "Rxd8+ (+5) Kxd8 (-5).",
  },
  {
    name: "the defending queen declines to recapture",
    fen: "3q2k1/8/8/3p4/8/2N5/8/3R2K1 w - - 0 1",
    move: "c3d5",
    see: 1,
    why: "Nxd5 (+1). Qxd5 Rxd5 would give a queen for a knight, so Black stops.",
  },
  {
    name: "White's defending queen declines to recapture",
    fen: "4r1k1/8/5n2/8/4P3/8/8/4Q1K1 b - - 0 1",
    move: "f6e4",
    see: 1,
    why: "Nxe4 (+1). Qxe4 Rxe4 would give a queen for a knight, so White stops.",
  },
  {
    name: "the pawn recaptures before the queen",
    fen: "3q2k1/8/4p3/3n4/8/2N5/8/3R2K1 w - - 0 1",
    move: "c3d5",
    see: 0,
    why: "Nxd5 (+3) exd5 (-3). Rxd5 Qxd5 would lose a rook for a pawn, so White stops.",
  },
  {
    name: "five captures, cheapest piece first on both sides",
    fen: "6k1/8/2np4/4p3/8/5N2/1B2Q3/6K1 w - - 0 1",
    move: "f3e5",
    see: -1,
    why: "Nxe5 (+1) dxe5 (-3) Bxe5 (+1) Nxe5 (-3) Qxe5 (+3).",
  },
];

/** AC2: a piece lined up behind another joins once the front one has captured. */
export const XRAYS: SeeCase[] = [
  {
    name: "doubled rooks defend each other through the front rook",
    fen: "3r2k1/3r4/8/3p4/8/8/3R4/3R2K1 w - - 0 1",
    move: "d2d5",
    see: -4,
    why: "Rxd5 (+1) Rxd5 (-5). Rxd5 Rxd5 is then even, because d8 stands behind d7.",
  },
  {
    name: "queen behind two rooks",
    fen: "3r2k1/3r4/8/3p4/8/3R4/3R4/3Q2K1 w - - 0 1",
    move: "d3d5",
    see: 1,
    why: "Rxd5 (+1) Rxd5 (-5) Rxd5 (+5) Rxd5 (-5) Qxd5 (+5).",
  },
  {
    name: "rook behind the queen that captures first",
    fen: "3r2k1/8/8/3p4/8/8/3Q4/3R2K1 w - - 0 1",
    move: "d2d5",
    see: -3,
    why: "Qxd5 (+1) Rxd5 (-9) Rxd5 (+5).",
  },
  {
    name: "bishop behind a pawn",
    fen: "6k1/8/5p2/4p3/3P4/8/1B6/6K1 w - - 0 1",
    move: "d4e5",
    see: 1,
    why: "dxe5 (+1) fxe5 (-1) Bxe5 (+1).",
  },
  {
    name: "Black queen behind the bishop keeps the king off",
    fen: "6k1/2q5/3b4/8/8/8/7P/6K1 b - - 0 1",
    move: "d6h2",
    see: 1,
    why: "Bxh2+ (+1). Kxh2 is illegal: the queen on c7 now looks through to h2.",
  },
  {
    name: "enemy rook behind the capturing rook",
    fen: "6k1/8/8/3p4/8/3R4/6K1/3r4 w - - 0 1",
    move: "d3d5",
    see: -4,
    why: "Rxd5 (+1) Rxd5 (-5): leaving d3 opens the file for the rook on d1.",
  },
];

/** AC3: only legal captures count, judged in the position reached at that point. */
export const PINS_AND_KINGS: SeeCase[] = [
  {
    name: "a pinned knight can't recapture",
    fen: "4k3/4n3/8/3p4/8/5B2/8/4R1K1 w - - 0 1",
    move: "f3d5",
    see: 1,
    why: "Bxd5 (+1). The knight on e7 is pinned to e8 by the rook on e1.",
  },
  {
    name: "White's pinned knight can't recapture",
    fen: "6k1/8/5n2/8/1b2P3/2N5/8/4K3 b - - 0 1",
    move: "f6e4",
    see: 1,
    why: "Nxe4 (+1). The knight on c3 is pinned to e1 by the bishop on b4.",
  },
  {
    name: "a pinned rook captures along the pin line",
    fen: "4k3/4r3/8/4p3/8/8/7Q/4R1K1 w - - 0 1",
    move: "h2e5",
    see: -3,
    why: "Qxe5 (+1) Rxe5 (-9) Rxe5+ (+5). The rook stays on the e-file, so it may capture.",
  },
  {
    name: "a pinned bishop captures the piece that pins it",
    fen: "4k3/3b4/8/1p6/8/8/8/5BK1 w - - 0 1",
    move: "f1b5",
    see: -2,
    why: "Bxb5 (+1) Bxb5 (-3): capturing the pinning piece is legal.",
  },
  {
    name: "a pin ends when the pinning queen joins the exchange",
    fen: "4k3/4n3/2p5/3pQ3/8/5B2/8/6K1 w - - 0 1",
    move: "f3d5",
    see: -2,
    why: "Bxd5 (+1) cxd5 (-3). Qxd5 would leave the e-file and free Nxd5, so White stops.",
  },
  {
    name: "no recapture is legal while another piece gives check",
    fen: "4k3/8/1p6/2p5/4N3/8/8/4R1K1 w - - 0 1",
    move: "e4c5",
    see: 1,
    why: "Nxc5+ (+1) uncovers check from e1. bxc5 doesn't answer it, so it is illegal.",
  },
  {
    name: "the king recaptures an undefended rook",
    fen: "6k1/5p2/8/8/8/8/8/5RK1 w - - 0 1",
    move: "f1f7",
    see: -4,
    why: "Rxf7 (+1) Kxf7 (-5).",
  },
  {
    name: "the king can't recapture a defended rook",
    fen: "6k1/5p2/8/8/2B5/8/8/5RK1 w - - 0 1",
    move: "f1f7",
    see: 1,
    why: "Rxf7 (+1). Kxf7 is illegal: the bishop on c4 guards f7.",
  },
  {
    name: "a pinned defender still keeps the king off",
    fen: "4r1k1/5p2/8/4N3/8/8/8/4KR2 w - - 0 1",
    move: "f1f7",
    see: 1,
    why: "Rxf7 (+1). The knight on e5 is pinned, but it still guards f7 against the king.",
  },
  {
    name: "the king captures last, once the square is safe",
    fen: "3rk3/3p4/8/8/8/8/3R4/3R2K1 w - - 0 1",
    move: "d2d7",
    see: -4,
    why: "Rxd7 (+1) Rxd7 (-5). Rxd7 Kxd7 is then even; Kxd7 at once would be illegal.",
  },
  {
    name: "Black's king makes the first capture",
    fen: "8/8/8/3k4/4P3/8/8/6K1 b - - 0 1",
    move: "d5e4",
    see: 1,
    why: "Kxe4 (+1), and nothing can take a king.",
  },
];

/** AC4: the pawn taken en passant and the promoted piece are counted. */
export const PAWN_SPECIALS: SeeCase[] = [
  {
    name: "en passant, no recapture",
    fen: "6k1/8/8/3pP3/8/8/8/6K1 w - d6 0 2",
    move: "e5d6",
    see: 1,
    why: "exd6 (+1) takes the pawn on d5.",
  },
  {
    name: "en passant, recaptured by a pawn",
    fen: "6k1/2p5/8/3pP3/8/8/8/6K1 w - d6 0 2",
    move: "e5d6",
    see: 0,
    why: "exd6 (+1) cxd6 (-1).",
  },
  {
    name: "en passant opens the file behind the pawn taken",
    fen: "6k1/2p5/8/3pP3/8/8/8/3R2K1 w - d6 0 2",
    move: "e5d6",
    see: 1,
    why: "exd6 (+1) cxd6 (-1) Rxd6 (+1): with d5 gone, the rook on d1 reaches d6.",
  },
  {
    name: "Black takes en passant with a bishop behind",
    fen: "6k1/8/1b6/8/3pP3/8/5P2/7K b - e3 0 1",
    move: "d4e3",
    see: 1,
    why: "dxe3 (+1) fxe3 (-1) Bxe3 (+1).",
  },
  {
    name: "capture and promote to a queen, no recapture",
    fen: "r5k1/1P6/8/8/8/8/8/6K1 w - - 0 1",
    move: "b7a8q",
    see: 13,
    why: "bxa8=Q+: rook (+5) and pawn into queen (+8).",
  },
  {
    name: "capture and promote to a knight, no recapture",
    fen: "r5k1/1P6/8/8/8/8/8/6K1 w - - 0 1",
    move: "b7a8n",
    see: 7,
    why: "bxa8=N: rook (+5) and pawn into knight (+2).",
  },
  {
    name: "capture and promote, then the new queen is taken",
    fen: "2r1r1k1/1P6/8/8/8/8/8/6K1 w - - 0 1",
    move: "b7c8q",
    see: 4,
    why: "bxc8=Q (+5 +8) Rxc8 (-9).",
  },
  {
    name: "Black captures and promotes, then the king takes the queen",
    fen: "6k1/8/8/8/8/8/2K1p3/3R4 b - - 0 1",
    move: "e2d1q",
    see: 4,
    why: "exd1=Q+ (+5 +8) Kxd1 (-9).",
  },
  {
    name: "a pawn recaptures and promotes",
    fen: "3R3r/2P3k1/8/8/8/8/8/6K1 b - - 0 1",
    move: "h8d8",
    see: -8,
    why: "Rxd8 (+5) cxd8=Q (-5 -8).",
  },
  {
    name: "a pawn recaptures and promotes, then the new queen is taken",
    fen: "3R3r/2P3k1/8/q7/8/8/8/6K1 b - - 0 1",
    move: "h8d8",
    see: 1,
    why: "Rxd8 (+5) cxd8=Q (-5 -8) Qxd8 (+9): the pawn leaving c7 opens a5-d8.",
  },
];

/** AC5: moves that capture nothing. */
export const QUIET: SeeCase[] = [
  {
    name: "knight to a safe square",
    fen: "6k1/8/8/8/8/2N5/8/6K1 w - - 0 1",
    move: "c3d5",
    see: 0,
    why: "Nothing attacks d5.",
  },
  {
    name: "knight to a square a pawn attacks",
    fen: "6k1/8/4p3/8/8/2N5/8/6K1 w - - 0 1",
    move: "c3d5",
    see: -3,
    why: "Nd5 (0) exd5 (-3).",
  },
  {
    name: "pawn to a square attacked by a queen but defended",
    fen: "3q2k1/8/8/8/8/4P3/3P4/6K1 w - - 0 1",
    move: "d2d4",
    see: 0,
    why: "d4 (0). Qxd4 exd4 would lose the queen for a pawn, so Black stops.",
  },
  {
    name: "Black queen to a defended square a rook attacks",
    fen: "6k1/8/2n5/8/q7/8/8/3R2K1 b - - 0 1",
    move: "a4d4",
    see: -4,
    why: "Qd4+ (0) Rxd4 (-9) Nxd4 (+5).",
  },
  {
    name: "promotion without a capture",
    fen: "8/P5k1/8/8/8/8/8/6K1 w - - 0 1",
    move: "a7a8q",
    see: 0,
    why: "a8=Q takes nothing, so the gain isn't counted (Planner's ruling on AC5).",
  },
  {
    name: "castling",
    fen: "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
    move: "e1g1",
    see: 0,
    why: "O-O takes nothing, and a king can't be taken.",
  },
];

/** AC5: each illegal move is paired with a legal one in the same position. */
export const ILLEGAL = [
  {
    name: "a rook moving like a bishop",
    fen: "6k1/8/8/8/8/8/8/3R2K1 w - - 0 1",
    illegal: "d1e2",
    legal: "d1d2",
  },
  {
    name: "a move from an empty square",
    fen: "6k1/8/8/8/8/8/8/3R2K1 w - - 0 1",
    illegal: "a4a5",
    legal: "d1d2",
  },
  {
    name: "a move by the side not to move",
    fen: "3r2k1/8/8/8/8/8/8/3R2K1 w - - 0 1",
    illegal: "d8d1",
    legal: "d1d8",
  },
  {
    name: "capturing your own piece",
    fen: "6k1/8/8/8/8/8/3P4/3R2K1 w - - 0 1",
    illegal: "d1d2",
    legal: "d1c1",
  },
  {
    name: "a capture by a pinned knight",
    fen: "4k3/4n3/8/3P4/8/8/8/4R1K1 b - - 0 1",
    illegal: "e7d5",
    legal: "e8d8",
  },
  {
    name: "a king capturing a defended pawn",
    fen: "8/8/8/3k4/4P3/3P4/8/6K1 b - - 0 1",
    illegal: "d5e4",
    legal: "d5c5",
  },
  {
    name: "en passant when it isn't available",
    fen: "6k1/8/8/3pP3/8/8/8/6K1 w - - 0 2",
    illegal: "e5d6",
    legal: "e5e6",
  },
];
