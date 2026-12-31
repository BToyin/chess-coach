/** Set-up for the M2-11 tests: the printed reports on one line, and games with an overlooked reply. */

import type { Database } from "better-sqlite3";
import { exampleLines, lastFocusLines } from "../../../src/cli/commands/report.ts";
import type { Color, Habit, MissedReply, PieceRole } from "../../../src/core/index.ts";
import { exampleReport, lastFocusReport } from "../../../src/report/index.ts";
import { addGame, type GameSpec } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { pick } from "../M2-05/helpers.ts";

/** Spec 6.5, "Words", copied by hand and put after "In your next game". The games are 10 minutes. */
export const RULE_REPLY =
  "In your next game: before you move, look at every check and capture they would have, even from across the board.";
export const RULE_DEVELOP =
  "before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle.";
export const RULE_CLOCK = "In your next game: have 5 minutes left at move 20.";

const oneLine = (output: readonly string[]) => output.join(" ").replace(/\s+/g, " ").trim();

/** `coach report --last`, on one line. */
export const printedLast = (db: Database) => oneLine(lastFocusLines(lastFocusReport(db), "UTC"));

/** What `--last` gives to take away: between the line about the goal and the hint about boards. */
export function takeaway(db: Database): string {
  const output = lastFocusLines(lastFocusReport(db), "UTC");
  return oneLine(output.slice(output.indexOf("") + 1, -2));
}

/** `coach report --board`, on one line. */
export const printedBoard = (db: Database) =>
  oneLine(exampleLines(exampleReport(db, () => "comfortable")));

/** Three clean games, then a focus on `habit`, then this game. */
export function playLast(db: Database, color: Color, habit: Habit, spec: GameSpec): void {
  play(db, times(3, "+"));
  pick(db, habit, "evidence");
  const newest = Number(db.prepare("SELECT MAX(end_time) FROM games").pluck().get());
  addGame(db, color, spec, "test:last");
  db.prepare("UPDATE games SET end_time = ? WHERE id = 'test:last'").run(newest + 3_600_000);
}

export interface ReplyCase {
  name: string;
  /** The owner's moves and the replies, as if the owner has White. The last move is the slip. */
  moves: string;
  /** The stored line: the overlooked reply first. */
  reply: string;
  /** Default: the move played, so that there is no idea. */
  best?: string;
  want: MissedReply | null;
  /** Null when no piece is won. */
  freePiece?: PieceRole;
  /** What the reports say about the slip; null: nothing. */
  says: string | null;
}

/** The game of a case. The slip costs 20. */
export function gameOf({ moves, reply, best }: ReplyCase): GameSpec {
  const last = moveOf({ moves });
  return { moves, notes: { [last]: { blunder: { reply }, ...(best ? { best } : {}) } } };
}

/** The owner's move number of the slip. */
export const moveOf = ({ moves }: Pick<ReplyCase, "moves">) =>
  Math.ceil(moves.split(" ").length / 2);

const checkBy = (piece: PieceRole, costs: MissedReply["costs"] = null): MissedReply => ({
  kind: "check",
  piece,
  takes: null,
  gives: null,
  costs,
});
const mateBy = (piece: PieceRole, gives: MissedReply["gives"] = null): MissedReply => ({
  kind: "checkmate",
  piece,
  takes: null,
  gives,
  costs: null,
});
const capture = (
  piece: PieceRole,
  takes: PieceRole,
  gives: MissedReply["gives"] = null,
): MissedReply => ({ kind: "capture", piece, takes, gives, costs: null });

/** AC1: checkmate, captures and checks. No piece is won, except where `freePiece` says so. No check costs a piece. */
export const REPLIES: ReplyCase[] = [
  {
    // 1.f3 e5 2.g4 Qh4#
    name: "checkmate",
    moves: "f2f3 e7e5 g2g4",
    reply: "d8h4",
    want: mateBy("queen"),
    says: "At move 2 you allowed checkmate by their queen.",
  },
  {
    // 1.Nf3 e6 2.Nh4 h6 3.f4 b6 4.g4 Qxh4#: the knight was free too, but checkmate comes first.
    name: "checkmate that takes a free knight",
    moves: "g1f3 e7e6 f3h4 h7h6 f2f4 b7b6 g2g4",
    reply: "d8h4",
    want: mateBy("queen", "nothing"),
    freePiece: "knight",
    says: "At move 4 you allowed checkmate by their queen.",
  },
  {
    // 1.e4 e5 2.f4 Qh4+
    name: "a quiet check",
    moves: "e2e4 e7e5 f2f4",
    reply: "d8h4 g2g3",
    want: checkBy("queen"),
    says: "At move 2 you missed their queen check.",
  },
  {
    // 1.e4 Nf6 2.h3 Nxe4: SEE 1, just enough to be named, too little to be a piece they win.
    name: "a free pawn: exactly 1 pawn",
    moves: "e2e4 g8f6 h2h3",
    reply: "f6e4 d2d3",
    want: capture("knight", "pawn"),
    says: "At move 2 you missed that their knight could take your pawn.",
  },
  {
    // 1.Nf3 e5 2.d3 Nc6 3.Ng5 Qxg5 4.Bxg5: SEE 3 - 9.
    name: "a capture that loses material, without check: not named",
    moves: "g1f3 e7e5 d2d3 b8c6 f3g5",
    reply: "d8g5 c1g5",
    want: null,
    says: null,
  },
  {
    // 1.Nf3 e6 2.Nc3 Bb4 3.a3 Bxc3 4.bxc3 (or dxc3): SEE 0. The pawn on d2 keeps it from being
    // check.
    name: "an even trade without check: not named",
    moves: "g1f3 e7e6 b1c3 f8b4 a2a3",
    reply: "b4c3 b2c3",
    want: null,
    says: null,
  },
  {
    // 1.d4 e6 2.Nc3 Bb4 3.a3 Bxc3+ 4.bxc3: SEE 0.
    name: "an even trade with check: named as a check",
    moves: "d2d4 e7e6 b1c3 f8b4 a2a3",
    reply: "b4c3 b2c3",
    want: checkBy("bishop"),
    says: "At move 3 you missed their bishop check.",
  },
  {
    // 1.b4 e6 2.d3 Bxb4+ 3.Nc3 Bxc3+: SEE 1, so it is a capture. Only a check has a cost, though
    // the knight on c3 is free too.
    name: "a capture that gives check and wins exactly 1 pawn, then a knight",
    moves: "b2b4 e7e6 d2d3",
    reply: "f8b4 b1c3 b4c3",
    want: capture("bishop", "pawn"),
    says: "At move 2 you missed that their bishop could take your pawn.",
  },
  {
    // 1.e4 e5 2.Nf3 Bc5 3.h3 Bxf2+ 4.Kxf2: SEE 1 - 3 = -2.
    name: "a capture that gives check but loses material",
    moves: "e2e4 e7e5 g1f3 f8c5 h2h3",
    reply: "c5f2 e1f2",
    want: checkBy("bishop"),
    says: "At move 3 you missed their bishop check.",
  },
  {
    // 1.e4 e5 2.d4 exd4 3.e5 Qe7 4.Nf3 Nc6 5.a3 Nxe5 6.a4 Ng4+: the queen on e7 gives the check.
    // From g4 the knight doesn't attack e1.
    name: "a discovered check",
    moves: "e2e4 e7e5 d2d4 e5d4 e4e5 d8e7 g1f3 b8c6 a2a3 c6e5 a3a4",
    reply: "e5g4",
    want: checkBy("queen"),
    says: "At move 6 you missed their queen check.",
  },
  {
    // The same game, but 6...Nd3+: the knight and the queen on e7 both give check. The knight moved.
    name: "a double check",
    moves: "e2e4 e7e5 d2d4 e5d4 e4e5 d8e7 g1f3 b8c6 a2a3 c6e5 a3a4",
    reply: "e5d3 e1d2",
    want: checkBy("knight"),
    says: "At move 6 you missed their knight check.",
  },
  {
    // 1.e4 d5 2.exd5 Bf5 3.d4 Nc6 4.dxc6 Qxd4 5.Nf3 Qxd1+ 6.Kxd1 O-O-O+
    name: "a check by castling",
    moves: "e2e4 d7d5 e4d5 c8f5 d2d4 b8c6 d5c6 d8d4 g1f3 d4d1 e1d1",
    reply: "e8c8",
    want: checkBy("rook"),
    says: "At move 6 you missed their rook check.",
  },
  {
    // 1.f4 d5 2.d3 d4 3.Nd2 h6 4.e4 dxe3 e.p.: the knight on d2 blocks the bishop on c1, so nothing
    // takes back. SEE 1.
    name: "a capture en passant",
    moves: "f2f4 d7d5 d2d3 d5d4 b1d2 h7h6 e2e4",
    reply: "d4e3",
    want: capture("pawn", "pawn"),
    says: "At move 4 you missed that their pawn could take your pawn.",
  },
  {
    // 1.Nf3 d5 2.g3 d4 3.e4 dxe3 e.p. 4.dxe3: SEE 0.
    name: "an even trade en passant: not named",
    moves: "g1f3 d7d5 g2g3 d5d4 e2e4",
    reply: "d4e3 d2e3",
    want: null,
    says: null,
  },
  {
    // 1.Nf3 h5 2.e3 h4 3.Be2 h3 4.Ng5 hxg2 5.a3 g1=Q+: the new queen gives the check, past f1.
    name: "a promotion with check",
    moves: "g1f3 h7h5 e2e3 h5h4 f1e2 h4h3 f3g5 h3g2 a2a3",
    reply: "g2g1q h1g1",
    want: checkBy("queen"),
    says: "At move 5 you missed their queen check.",
  },
];

/** AC1: the reply takes back the piece that had just moved. */
export const TAKE_BACKS: ReplyCase[] = [
  {
    // 1.e4 d5 2.exd5 Nc6 3.Nf3 Qd6 4.h3 Ne5 5.Nxe5 Qxe5+: 3 - 3 = 0, but the e-file is open.
    name: "a knight that took a knight, taken back with check: named as a check",
    moves: "e2e4 d7d5 e4d5 b8c6 g1f3 d8d6 h2h3 c6e5 f3e5",
    reply: "d6e5",
    want: checkBy("queen"),
    says: "At move 5 you missed their queen check.",
  },
  {
    // 1.Nf3 g6 2.Ne5 Bg7 3.Nxf7 h6 4.Nxh8 Bxh8
    name: "a knight that took a rook",
    moves: "g1f3 g7g6 f3e5 f8g7 e5f7 h7h6 f7h8",
    reply: "g7h8 d2d4",
    want: null,
    says: null,
  },
  {
    // 1.Nf3 Nc6 2.h3 e5 3.b3 Nd4 4.Nxd4 exd4
    name: "a knight that took a knight: exactly as much",
    moves: "g1f3 b8c6 h2h3 e7e5 b2b3 c6d4 f3d4",
    reply: "e5d4 c1b2",
    want: null,
    says: null,
  },
  {
    // 1.e4 h6 2.e5 d5 3.exd6 e.p. cxd6
    name: "a pawn that took a pawn en passant",
    moves: "e2e4 h7h6 e4e5 d7d5 e5d6",
    reply: "c7d6 d2d4",
    want: null,
    says: null,
  },
  {
    // 1.e4 e6 2.Nc3 h6 3.Bc4 d5 4.Nxd5 exd5 5.exd5: the knight took only a pawn. After taking that
    // pawn off, they win 1, so it is no piece they win.
    name: "a protected knight that took a pawn: exactly 1 pawn, so it is named",
    moves: "e2e4 e7e6 b1c3 h7h6 f1c4 d7d5 c3d5",
    reply: "e6d5 e4d5",
    want: capture("pawn", "knight"),
    says: "At move 4 you missed that their pawn could take your knight.",
  },
  {
    // 1.Nf3 Nc6 2.h3 e5 3.Nxe5 Nxe5: the capture costs them nothing.
    name: "a loose knight that took a pawn",
    moves: "g1f3 b8c6 h2h3 e7e5 f3e5",
    reply: "c6e5 d2d4",
    want: capture("knight", "knight", "nothing"),
    freePiece: "knight",
    says: "At move 3 you left a knight that could be taken for free.",
  },
];

/**
 * AC1: a check, and the piece their next move in the stored line takes. It costs that piece when
 * they win at least 2 by it, less what the owner took in between.
 */
export const COSTS: ReplyCase[] = [
  {
    // 1.d4 e6 2.Nf3 Nf6 3.h3 h6 4.Bg5 Bb4+ 5.c3 hxg5 6.Nxg5: 3 - 1 = 2. The knight on f6 keeps
    // their queen from taking on g5.
    name: "a bishop for a pawn: exactly 2",
    moves: "d2d4 e7e6 g1f3 g8f6 h2h3 h7h6 c1g5",
    reply: "f8b4 c2c3 h6g5 f3g5",
    want: checkBy("bishop", "bishop"),
    says: "At move 4 you missed their bishop check. It could cost you your bishop.",
  },
  {
    // The same. Better was 4.c3, which closes the bishop's line to the king.
    // Before 4.Bg5 the check cost no piece, so they weren't threatening that yet.
    name: "the cost, then the idea",
    moves: "d2d4 e7e6 g1f3 g8f6 h2h3 h7h6 c1g5",
    reply: "f8b4 c2c3 h6g5 f3g5",
    best: "c2c3",
    want: checkBy("bishop", "bishop"),
    says: "At move 4 you missed their bishop check. It could cost you your bishop. The better move stopped that check.",
  },
  {
    // The same, but the stored line stops before their next move.
    name: "a stored line of 2 moves: no cost",
    moves: "d2d4 e7e6 g1f3 g8f6 h2h3 h7h6 c1g5",
    reply: "f8b4 c2c3",
    want: checkBy("bishop"),
    says: "At move 4 you missed their bishop check.",
  },
  {
    // The same, but they take the bishop a move later.
    name: "a quiet next move, and a piece taken after it: no cost",
    moves: "d2d4 e7e6 g1f3 g8f6 h2h3 h7h6 c1g5",
    reply: "f8b4 c2c3 b8c6 a2a3 h6g5",
    want: checkBy("bishop"),
    says: "At move 4 you missed their bishop check.",
  },
  {
    // 1.e4 e5 2.f4 Qh4+ 3.Ke2 Qxf4: SEE 1.
    name: "a free pawn: exactly 1, so no cost",
    moves: "e2e4 e7e5 f2f4",
    reply: "d8h4 e1e2 h4f4",
    want: checkBy("queen"),
    says: "At move 2 you missed their queen check.",
  },
  {
    // 1.e4 e5 2.d4 d6 3.dxe5 dxe5 4.a3 Bc5 5.h3 Bxf2+ 6.Kxf2 Qxd1: the king left the queen, 9 - 3.
    name: "the owner took a bishop in between: the queen, for 6",
    moves: "e2e4 e7e5 d2d4 d7d6 d4e5 d6e5 a2a3 f8c5 h2h3",
    reply: "c5f2 e1f2 d8d1",
    want: checkBy("bishop", "queen"),
    says: "At move 5 you missed their bishop check. It could cost you your queen.",
  },
  {
    // The same. Better was 5.Nc3, which brings out a knight.
    name: "the cost, then an idea that isn't about the check",
    moves: "e2e4 e7e5 d2d4 d7d6 d4e5 d6e5 a2a3 f8c5 h2h3",
    reply: "c5f2 e1f2 d8d1",
    best: "b1c3",
    want: checkBy("bishop", "queen"),
    says: "At move 5 you missed their bishop check. It could cost you your queen. The better move brought out a knight.",
  },
  {
    // 1.f3 h5 2.b3 h4 3.c3 h3 4.d3 hxg2 5.Bxg2 e6 6.Bf1 Bd6 7.b4 Bg3+ 8.hxg3 Rxh1: nothing
    // protects h1, and the owner took a bishop: 5 - 3 = 2.
    name: "the owner took a bishop in between: a free rook, exactly 2",
    moves: "f2f3 h7h5 b2b3 h5h4 c2c3 h4h3 d2d3 h3g2 f1g2 e7e6 g2f1 f8d6 b3b4",
    reply: "d6g3 h2g3 h8h1",
    want: checkBy("bishop", "rook"),
    says: "At move 7 you missed their bishop check. It could cost you your rook.",
  },
  {
    // 1.a4 e5 2.Ra3 e4 3.h3 Nc6 4.h4 Ne5 5.g3 Nd3+ 6.Rxd3 exd3 7.cxd3: they win rook for pawn, 4,
    // but the owner took a knight: 4 - 3 = 1.
    name: "the owner took a knight in between: rook for pawn, exactly 1, so no cost",
    moves: "a2a4 e7e5 a1a3 e5e4 h2h3 b8c6 h3h4 c6e5 g2g3",
    reply: "e5d3 a3d3 e4d3 c2d3",
    want: checkBy("knight"),
    says: "At move 5 you missed their knight check.",
  },
];

/** AC2: a piece they win, and what it costs them. */
export const WON: ReplyCase[] = [
  {
    // 1.Nf3 e5 2.Ng5 Qxg5
    name: "a knight for nothing",
    moves: "g1f3 e7e5 f3g5",
    reply: "d8g5 d2d4",
    want: capture("queen", "knight", "nothing"),
    freePiece: "knight",
    says: "At move 2 you left a knight that could be taken for free.",
  },
  {
    // 1.Nf3 e6 2.Nh4 h6 3.f4 Qxh4+ 4.g3
    name: "a knight for nothing, with check",
    moves: "g1f3 e7e6 f3h4 h7h6 f2f4",
    reply: "d8h4 g2g3",
    want: capture("queen", "knight", "nothing"),
    freePiece: "knight",
    says: "At move 3 you left a knight that could be taken for free.",
  },
  {
    // 1.b3 h5 2.b4 h4 3.b5 h3 4.b6 hxg2 5.d3 gxh1=Q: nothing can take the new queen.
    name: "a rook for nothing, by a pawn that promotes",
    moves: "b2b3 h7h5 b3b4 h5h4 b4b5 h4h3 b5b6 h3g2 d2d3",
    reply: "g2h1q",
    want: capture("pawn", "rook", "nothing"),
    freePiece: "rook",
    says: "At move 5 you left a rook that could be taken for free.",
  },
  {
    // 1.b3 g6 2.Nc3 Bg7 3.Ba3 d6 4.Nd5 Bxa1 5.Qxa1: 5 - 3 = 2.
    name: "a rook for a bishop",
    moves: "b2b3 g7g6 b1c3 f8g7 c1a3 d7d6 c3d5",
    reply: "g7a1 d1a1",
    want: capture("bishop", "rook", "bishop"),
    freePiece: "rook",
    says: "At move 4 you left a rook they could win for a bishop.",
  },
  {
    // 1.d4 d5 2.Bg5 h6 3.Nf3 hxg5 4.Nxg5: 3 - 1 = 2. Better was 3.Bh4.
    name: "a bishop for a pawn, and the idea",
    moves: "d2d4 d7d5 c1g5 h7h6 g1f3",
    reply: "h6g5 f3g5",
    best: "g5h4",
    want: capture("pawn", "bishop", "pawn"),
    freePiece: "bishop",
    says: "At move 3 you left a bishop they could win for a pawn. Your bishop was attacked. The better move took it out of danger.",
  },
  {
    // 1.h4 d5 2.Rh3 e6 3.a3 Bd6 4.a4 Nf6 5.b3 Ne4 6.Rg3 Nxg3 7.fxg3 Bxg3+: 5 - (3 - 1) = 3. They
    // give a knight and get a rook and a pawn, so it isn't simply "for a knight".
    name: "a rook for a knight, but they get a pawn back",
    moves: "h2h4 d7d5 h1h3 e7e6 a2a3 f8d6 a3a4 g8f6 b2b3 f6e4 h3g3",
    reply: "e4g3 f2g3 d6g3",
    want: capture("knight", "rook", null),
    freePiece: "rook",
    says: "At move 6 you left a rook they could win.",
  },
];

/** AC3: the idea after a named check or checkmate that they were already threatening. */
export const THREATS: ReplyCase[] = [
  {
    // 1.f4 e6 2.h3 Qh4+ 3.g3. Better was 2.g3.
    name: "stop_check",
    moves: "f2f4 e7e6 h2h3",
    reply: "d8h4 g2g3",
    best: "g2g3",
    want: checkBy("queen"),
    says: "At move 2 you missed their queen check. They were already threatening it. The better move stopped it.",
  },
  {
    // 1.f4 e6 2.g4 Qh4#. Better was 2.g3. Before 2.g4, Qh4+ was only a check, so they weren't
    // threatening checkmate already.
    name: "stop_check after checkmate says nothing",
    moves: "f2f4 e7e6 g2g4",
    reply: "d8h4",
    best: "g2g3",
    want: mateBy("queen"),
    says: "At move 2 you allowed checkmate by their queen.",
  },
  {
    // 1.e4 e5 2.Nc3 Bc5 3.a3 Qh4 4.a4 Qxf2#. Better was 4.g3, which closes the queen's line.
    name: "stop_mate",
    moves: "e2e4 e7e5 b1c3 f8c5 a2a3 d8h4 a3a4",
    reply: "h4f2",
    best: "g2g3",
    want: mateBy("queen"),
    says: "At move 4 you allowed checkmate by their queen. They were already threatening it. The better move stopped it.",
  },
  {
    // 1.f4 e6 2.a3 Bc5 3.h3 Qh4+ 4.g3. Better was 3.Nf3, which protects h4 and brings out a knight.
    name: "a check they threatened, stopped by a move that also develops",
    moves: "f2f4 e7e6 a2a3 f8c5 h2h3",
    reply: "d8h4 g2g3",
    best: "g1f3",
    want: checkBy("queen"),
    says: "At move 3 you missed their queen check. They were already threatening it. The better move stopped it.",
  },
];
