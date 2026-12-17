/** Basic chess vocabulary shared by every module. Strings are validated at the boundaries. */

export type Color = "white" | "black";

export type PieceRole = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";

/** A square in algebraic notation, e.g. "e4". */
export type Square = string;

/** A full FEN string (six fields). */
export type Fen = string;

/**
 * The first four FEN fields with the normalisations in spec section 5: castling rights in
 * `KQkq` order (`-` if none), en-passant square only when the capture is legal.
 */
export type FenKey = string;

/** A move in standard UCI. Castling is king-to-destination (`e1g1`), as Stockfish expects. */
export type Uci = string;

/** A move in Standard Algebraic Notation, e.g. "Nf3". */
export type San = string;

/** chess.com time classes. */
export type TimeClass = "bullet" | "blitz" | "rapid" | "daily";

/** A calendar date, `YYYY-MM-DD`, in the owner's local time zone. */
export type IsoDate = string;

/** Milliseconds since the Unix epoch. Every `...At` field and `Game.endTime` uses this unit. */
export type EpochMs = number;
