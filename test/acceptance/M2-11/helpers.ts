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

const checkBy = (piece: PieceRole): MissedReply => ({
  kind: "check",
  piece,
  takes: null,
  gives: null,
});
const mateBy = (piece: PieceRole, gives: MissedReply["gives"] = null): MissedReply => ({
  kind: "checkmate",
  piece,
  takes: null,
  gives,
});
const capture = (
  piece: PieceRole,
  takes: PieceRole,
  gives: MissedReply["gives"] = null,
): MissedReply => ({ kind: "capture", piece, takes, gives });

/** AC1: checkmate, captures and checks. No piece is won, except where `freePiece` says so. */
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
    // 1.e4 Nf6 2.h3 Nxe4: SEE 1, too little to be a piece they win.
    name: "a free pawn",
    moves: "e2e4 g8f6 h2h3",
    reply: "f6e4 d2d3",
    want: capture("knight", "pawn"),
    says: "At move 2 you missed that their knight could take your pawn.",
  },
  {
    // 1.Nf3 e5 2.d3 Nc6 3.Ng5 Qxg5 4.Bxg5: SEE 3 - 9, but it is no check, so still a capture.
    name: "a capture that loses material, without check",
    moves: "g1f3 e7e5 d2d3 b8c6 f3g5",
    reply: "d8g5 c1g5",
    want: capture("queen", "knight"),
    says: "At move 3 you missed that their queen could take your knight.",
  },
  {
    // 1.d4 e6 2.Nc3 Bb4 3.a3 Bxc3+ 4.bxc3: SEE 0.
    name: "a capture that gives check and loses nothing",
    moves: "d2d4 e7e6 b1c3 f8b4 a2a3",
    reply: "b4c3 b2c3",
    want: capture("bishop", "knight"),
    says: "At move 3 you missed that their bishop could take your knight.",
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
    // 1.Nf3 d5 2.g3 d4 3.e4 dxe3 e.p.: e4 took nothing, so it is no take-back.
    name: "a capture en passant",
    moves: "g1f3 d7d5 g2g3 d5d4 e2e4",
    reply: "d4e3 d2e3",
    want: capture("pawn", "pawn"),
    says: "At move 3 you missed that their pawn could take your pawn.",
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
    name: "a protected knight that took a pawn: just worth less, so it is named",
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
