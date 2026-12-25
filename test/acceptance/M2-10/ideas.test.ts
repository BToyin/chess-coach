/**
 * M2-10 AC2 to AC4: the idea behind the better move (spec 6.5), on positions worked out by hand.
 *
 * Every case is written with the owner as White and also run mirrored, with the owner as Black.
 * `best` stands for the engine's move: it is chosen to show one rule, and isn't always the very
 * best move on the board. "Wins 2" counts pawns: knight and bishop 3, rook 5, queen 9.
 */

import { describe, expect, it } from "vitest";
import type { Idea, MissedIdea, PieceRole } from "../../../src/core/index.ts";
import { missedIdea } from "../../../src/patterns/index.ts";
import { fenAfter } from "../M1-06/helpers.ts";
import { after, mirrorFen, mirrorUci } from "./helpers.ts";

interface Case {
  name: string;
  /** Moves from the starting position, or a FEN. White, the owner, is to move. */
  at: string;
  played: string;
  best: string;
  /** The opponent's best reply to the move played. Left out: none is given. */
  reply?: string;
  want: [Idea, PieceRole | null] | null;
}

const BACK_RANK = "6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1";
const ITALIAN = "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5"; // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
const SPANISH = "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6"; // 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6
const KNIGHT_HITS_BISHOP = "e2e4 e7e5 g1f3 b8c6 f1c4 c6a5"; // 3.Bc4 Na5
const QUEEN_HIT = "e2e4 e7e5 d1h5 g8f6"; // 1.e4 e5 2.Qh5 Nf6
const PAWN_HIT = "e2e4 g8f6"; // 1.e4 Nf6
const BISHOP_ON_G4 = "d2d4 d7d5 b1c3 c8g4"; // 1.d4 d5 2.Nc3 Bg4
const QUEEN_ON_G4 = "d2d4 b8c6 b1c3 d7d6 e2e4 d8d7 a2a3 d7g4"; // she faces Qd1, and Bc8 backs her
/** A knight ahead, queens on. */
const KNIGHT_UP = "3q2k1/5ppp/8/8/8/1QN5/5PPP/6K1 w - - 0 1";

const MATE: Case[] = [
  {
    name: "a mate on the back rank",
    at: BACK_RANK,
    played: "h2h3",
    best: "d1d8",
    want: ["mate", null],
  },
  {
    name: "not when the move played was another checkmate",
    at: BACK_RANK,
    played: "e1e8",
    best: "d1d8",
    want: null,
  },
];

/** ...Re1 is mate: no white piece can reach e1 or f1. */
const BACK_RANK_THREAT = "4r1k1/5ppp/8/R7/8/8/1P3PPP/6K1 w - - 0 1";
/** ...Re1 is mate here too, but the bishop can take the rook. */
const LOOSE_ROOK = "6k1/5ppp/8/4r3/8/8/1B3PPP/6K1 w - - 0 1";
/** ...Qxg2 is mate, backed by the bishop on b7. f3 closes its line, and hits the queen. */
const QUEEN_ON_G2 = "6k1/1b3ppp/8/8/6q1/8/P4PPP/R5K1 w - - 0 1";

const STOP_MATE: Case[] = [
  {
    name: "by guarding the back rank: Ra1",
    at: BACK_RANK_THREAT,
    played: "b2b4",
    best: "a5a1",
    reply: "e8e1",
    want: ["stop_mate", null],
  },
  {
    name: "by moving the king: after Kf1, Re1+ loses the rook",
    at: BACK_RANK_THREAT,
    played: "b2b4",
    best: "g1f1",
    reply: "e8e1",
    want: ["stop_mate", null],
  },
  {
    // Re1+ is still a safe check, but it is no longer mate.
    name: "by giving the king a way out: h3",
    at: BACK_RANK_THREAT,
    played: "b2b4",
    best: "h2h3",
    reply: "e8e1",
    want: ["stop_mate", null],
  },
  {
    name: "not when it is still mate after the best move: b3",
    at: BACK_RANK_THREAT,
    played: "b2b4",
    best: "b2b3",
    reply: "e8e1",
    want: null,
  },
  {
    name: "not when the move played allowed it: the rook on a1 guarded e1",
    at: "4r1k1/5ppp/8/8/8/8/1P3PPP/R5K1 w - - 0 1",
    played: "a1a5",
    best: "h2h3",
    reply: "e8e1",
    want: null,
  },
  {
    // Ra8+ Re8 only delays it.
    name: "not when the best move gives check",
    at: "6k1/4rppp/8/R7/8/8/1P3PPP/6K1 w - - 0 1",
    played: "b2b4",
    best: "a5a8",
    reply: "e7e1",
    want: null,
  },
  {
    // The bishop on c5 gives check now. After Kh1, Re1 is mate; after Kf1, the king takes on e1.
    name: "not when the owner is in check, because the question can't be asked",
    at: "4r1k1/5ppp/8/2b5/8/8/6PP/6K1 w - - 0 1",
    played: "g1h1",
    best: "g1f1",
    reply: "e8e1",
    want: null,
  },
  {
    name: "not when no reply is given",
    at: BACK_RANK_THREAT,
    played: "b2b4",
    best: "h2h3",
    want: null,
  },
];

const WIN_PIECE: Case[] = [
  {
    name: "a free queen: 1.e4 e5 2.Nf3 Qg5 3.Nxg5",
    at: "e2e4 e7e5 g1f3 d8g5",
    played: "b1c3",
    best: "f3g5",
    want: ["win_piece", "queen"],
  },
  {
    name: "a free pawn: 1.e4 e5 2.Nf3 Bc5 3.Nxe5",
    at: "e2e4 e7e5 g1f3 f8c5",
    played: "f1c4",
    best: "f3e5",
    want: ["win_piece", "pawn"],
  },
  {
    name: "a protected bishop taken by a pawn (3 - 1): 3.h3 Nf6 4.hxg4 Nxg4",
    at: `${BISHOP_ON_G4} h2h3 g8f6`,
    played: "g1f3",
    best: "h3g4",
    want: ["win_piece", "bishop"],
  },
  {
    name: "a pawn taken en passant",
    at: "6k1/5ppp/8/3pP3/8/8/5PPP/6K1 w - d6 0 1",
    played: "h2h3",
    best: "e5d6",
    want: ["win_piece", "pawn"],
  },
  {
    name: "the move played won a pawn, the better one a knight",
    at: "6k1/5ppp/8/2p1n3/8/2R5/5PPP/4R1K1 w - - 0 1",
    played: "c3c5",
    best: "e1e5",
    want: ["win_piece", "knight"],
  },
  {
    name: "not when the move played won as much: a bishop instead of a knight",
    at: "6k1/5ppp/8/2b1n3/8/2R5/5PPP/4R1K1 w - - 0 1",
    played: "c3c5",
    best: "e1e5",
    want: null,
  },
  {
    name: "with check too: 1.e4 e5 2.Qh5 Nf6 3.Qxe5+",
    at: QUEEN_HIT,
    played: "b1c3",
    best: "h5e5",
    want: ["win_piece", "pawn"],
  },
  {
    name: "not for an even trade: 1.e4 e5 2.Nf3 Nc6 3.Nc3 Nd4 4.Nxd4 exd4",
    at: "e2e4 e7e5 g1f3 b8c6 b1c3 c6d4",
    played: "a2a3",
    best: "f3d4",
    want: null,
  },
];

const MOVE_AWAY: Case[] = [
  {
    // 4...axb5 5.Nxb5 would win 2, even though Nc3 protects the bishop.
    name: "a bishop attacked by a pawn: 4.Ba4, not 4.Nc3",
    at: SPANISH,
    played: "b1c3",
    best: "b5a4",
    want: ["move_away", "bishop"],
  },
  {
    name: "a knight attacked by a pawn: 1.Nc3 d5 2.e3 d4 3.Ne4",
    at: "b1c3 d7d5 e2e3 d5d4",
    played: "g1f3",
    best: "c3e4",
    want: ["move_away", "knight"],
  },
  {
    name: "a queen attacked by a knight: 3.Qf3",
    at: QUEEN_HIT,
    played: "b1c3",
    best: "h5f3",
    want: ["move_away", "queen"],
  },
  {
    name: "a pawn: 1.e4 d5 2.e5",
    at: "e2e4 d7d5",
    played: "a2a3",
    best: "e4e5",
    want: ["move_away", "pawn"],
  },
  {
    name: "the move played put the queen where she is still attacked: 3.Qg4 Nxg4",
    at: QUEEN_HIT,
    played: "h5g4",
    best: "h5f3",
    want: ["move_away", "queen"],
  },
  {
    name: "not when the move played also took her to safety: 3.Qe2",
    at: QUEEN_HIT,
    played: "h5e2",
    best: "h5f3",
    want: null,
  },
  {
    name: "not when she is still attacked after the best move",
    at: QUEEN_HIT,
    played: "b1c3",
    best: "h5g4",
    want: null,
  },
  {
    name: "not when the move played protected the piece: 4.d3 Nxc4 5.dxc4",
    at: KNIGHT_HITS_BISHOP,
    played: "d2d3",
    best: "c4e2",
    want: null,
  },
  {
    name: "not when nothing attacked the piece: 1.Nf3 d5 2.Nd4",
    at: "g1f3 d7d5",
    played: "a2a3",
    best: "f3d4",
    want: null,
  },
  {
    // 1.d4 e5 2.Nf3 e4 3.h3 Bb4+: e4 attacks the knight, but White can't pass while in check.
    name: "not when the owner is in check, because the question can't be asked",
    at: "d2d4 e7e5 g1f3 e5e4 h2h3 f8b4",
    played: "c2c3",
    best: "f3d2",
    want: null,
  },
  {
    // ...d5 attacks the bishop. On b5 nothing can take it, but Black must answer the check first.
    name: "not when the best move gives check: 1.e4 e5 2.Bc4 d5 3.Bb5+",
    at: "e2e4 e7e5 f1c4 d7d5",
    played: "a2a3",
    best: "c4b5",
    want: null,
  },
];

const PROTECT: Case[] = [
  {
    name: "a pawn: 1.e4 Nf6 2.d3",
    at: PAWN_HIT,
    played: "h2h3",
    best: "d2d3",
    want: ["protect", "pawn"],
  },
  {
    name: "a bishop: 4.d3 Nxc4 5.dxc4",
    at: KNIGHT_HITS_BISHOP,
    played: "h2h3",
    best: "d2d3",
    want: ["protect", "bishop"],
  },
  {
    // 1.b3 g6 2.Nf3 Bg7 looks at a1 along the diagonal, and 3.d4 closes it.
    name: "a rook, by blocking the attacker",
    at: "b2b3 g7g6 g1f3 f8g7",
    played: "e2e3",
    best: "d2d4",
    want: ["protect", "rook"],
  },
  {
    // 3.Bb5 Nd4 4.Nxd4 exd4 trades knights (0), and the attacker of b5 is gone.
    name: "a bishop, by trading off the attacker",
    at: "e2e4 e7e5 g1f3 b8c6 f1b5 c6d4",
    played: "e1g1",
    best: "f3d4",
    want: ["protect", "bishop"],
  },
  {
    name: "a bishop, when the move played put it where it is still attacked: 4.Ba6 bxa6",
    at: "e2e4 e7e5 g1f3 b8c6 f1b5 c6d4",
    played: "b5a6",
    best: "f3d4",
    want: ["protect", "bishop"],
  },
  {
    name: "the most valuable of two: b3 protects the knight on c4 and the pawn on a4",
    at: "6k1/5ppp/8/8/PrN5/8/1P3PPP/6K1 w - - 0 1",
    played: "h2h3",
    best: "b2b3",
    want: ["protect", "knight"],
  },
  {
    name: "not when the move played protected it too: 2.Nc3 instead of 2.d3",
    at: PAWN_HIT,
    played: "b1c3",
    best: "d2d3",
    want: null,
  },
  {
    name: "then the next idea that fits: 2.d3 protected the pawn too, but 2.Nc3 brings out a knight",
    at: PAWN_HIT,
    played: "d2d3",
    best: "b1c3",
    want: ["develop", "knight"],
  },
  {
    name: "not when it is still attacked after the best move: 4.c4 axb5 5.cxb5 loses 2",
    at: SPANISH,
    played: "h2h3",
    best: "c2c4",
    want: null,
  },
  {
    // After 2.Bb5+ c6 the pawn on e4 is still attacked. The bishop did come out.
    name: "not when the best move gives check: 1.e4 d5 2.Bb5+",
    at: "e2e4 d7d5",
    played: "a2a3",
    best: "f1b5",
    want: ["develop", "bishop"],
  },
];

/**
 * ...Ba4+ comes next: nothing guards a4, and behind the king on c2 stands the rook on d1. White
 * could still answer b3, but the rule only asks if the checking piece is safe when it lands.
 */
const BISHOP_CHECK = "4b1k1/5ppp/8/8/8/8/PPK2PPP/3R4 w - - 0 1";
/** 1.f4 e6: ...Qh4+ is there, and after 2.g4 it is mate. */
const QUEEN_CHECK = "f2f4 e7e6";
/** The bishops on h5 and e8 face each other, each protected: Bxe8 Rxe8 is even. */
const bishops = (kingside: string) => `r3b1k1/p5pp/8/7B/6P1/8/PPK2${kingside}/3R4 w - - 0 1`;

const STOP_CHECK: Case[] = [
  {
    name: "by blocking the line: b3",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "b2b3",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "by guarding the square: Rd4, and Ba4+ loses the bishop",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "d1d4",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "by moving the king: after Kb1, Ba4 is no check",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "c2b1",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "by taking the piece that would give it, for a piece of the same value",
    at: bishops("3"),
    played: "a2a3",
    best: "h5e8",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "a check that only the move played made mate: 1.f4 e6 2.g4 Qh4#, better 2.g3",
    at: QUEEN_CHECK,
    played: "g2g4",
    best: "g2g3",
    reply: "d8h4",
    want: ["stop_check", null],
  },
  {
    // 1.d4 e6: ...Bb4+ was coming. 2.Nc3 blocks it, so ...Bb4 is no check any more.
    name: "not when the move played stopped the check too: 2.Nc3 Bb4, better 2.c3",
    at: "d2d4 e7e6",
    played: "b1c3",
    best: "c2c3",
    reply: "f8b4",
    want: null,
  },
  {
    name: "not when the check still works after the best move: a4 Bxa4+",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "a2a4",
    reply: "e8a4",
    want: null,
  },
  {
    name: "then the next idea that fits: 2.Nc3 leaves ...Qh4+, but brings out a knight",
    at: QUEEN_CHECK,
    played: "g2g4",
    best: "b1c3",
    reply: "d8h4",
    want: ["develop", "knight"],
  },
  {
    name: "not when the move played opened the line: the pawn on b3 blocked it",
    at: "4b1k1/5ppp/8/8/8/1P6/P1K2PPP/3R4 w - - 0 1",
    played: "b3b4",
    best: "c2b1",
    reply: "e8a4",
    want: null,
  },
  {
    name: "not when the move played walked into the check: Kc2",
    at: "4b1k1/5ppp/8/8/8/8/PP3PPP/1K1R4 w - - 0 1",
    played: "b1c2",
    best: "h2h3",
    reply: "e8a4",
    want: null,
  },
  {
    name: "not when the check lost the piece before the move played: the knight on c3 guarded a4",
    at: "4b1k1/5ppp/8/8/8/2N5/PPK2PPP/3R4 w - - 0 1",
    played: "c3d5",
    best: "c2b1",
    reply: "e8a4",
    want: null,
  },
  {
    name: "not when the reply isn't a check: ...Bc6",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "b2b3",
    reply: "e8c6",
    want: null,
  },
  {
    // The rook on c8 gives check now. Rc3 blocks it, and ...Ba4+ comes next.
    name: "not when the owner is in check, because the question can't be asked",
    at: "2r1b1k1/5ppp/8/8/8/3R4/PPK2PPP/8 w - - 0 1",
    played: "d3c3",
    best: "c2b1",
    reply: "e8a4",
    want: null,
  },
  {
    // Rd8+ Be8 only delays it.
    name: "not when the best move gives check",
    at: "6k1/5ppp/2b5/8/8/6P1/PPK2P1P/3R4 w - - 0 1",
    played: "h2h3",
    best: "d1d8",
    reply: "c6a4",
    want: null,
  },
  {
    name: "not when no reply is given",
    at: BISHOP_CHECK,
    played: "h2h3",
    best: "b2b3",
    want: null,
  },
];

/** Rooks face each other; Rxd8+ Kxd8 is even. The owner is ahead by the pawns on a2 and b2. */
const rooks = (pawns: string) => `3rk3/5ppp/8/8/8/8/${pawns}3PPP/3R2K1 w - - 0 1`;

const TRADE: Case[] = [
  {
    name: "a rook for a rook, exactly 2 pawns ahead",
    at: rooks("PP"),
    played: "h2h3",
    best: "d1d8",
    want: ["trade", null],
  },
  {
    name: "not when only 1 pawn ahead",
    at: rooks("1P"),
    played: "h2h3",
    best: "d1d8",
    want: null,
  },
  { name: "not when level", at: rooks("2"), played: "h2h3", best: "d1d8", want: null },
  {
    name: "a knight for a bishop: Nxe5 dxe5, a rook ahead",
    at: "6k1/5ppp/3p4/4b3/8/5N2/5PPP/1R4K1 w - - 0 1",
    played: "h2h3",
    best: "f3e5",
    want: ["trade", null],
  },
  {
    name: "letting the opponent take: Qd5 Qxd5 Nxd5",
    at: KNIGHT_UP,
    played: "h2h3",
    best: "b3d5",
    want: ["trade", null],
  },
  {
    name: "not when the move played offered the trade too: Qd1 Qxd1+ Nxd1",
    at: KNIGHT_UP,
    played: "b3d1",
    best: "b3d5",
    want: null,
  },
  {
    name: "not when the opponent can take for free: nothing protects Rd1, but it attacks Rd8",
    at: "3r2k1/5ppp/8/8/8/5N2/5PPP/R5K1 w - - 0 1",
    played: "h2h3",
    best: "a1d1",
    want: ["attack", "rook"],
  },
  {
    name: "never for a pawn: exd5 exd5, a knight ahead",
    at: "6k1/5ppp/4p3/3p4/4P3/3P1N2/5PPP/6K1 w - - 0 1",
    played: "h2h3",
    best: "e4d5",
    want: null,
  },
];

const ATTACK: Case[] = [
  {
    name: "a knight, with a pawn: 1.e4 Nc6 2.d4 a6 3.d5",
    at: "e2e4 b8c6 d2d4 a7a6",
    played: "a2a3",
    best: "d4d5",
    want: ["attack", "knight"],
  },
  {
    name: "a bishop, with a pawn: 3.h3",
    at: BISHOP_ON_G4,
    played: "a2a3",
    best: "h2h3",
    want: ["attack", "bishop"],
  },
  {
    name: "a bishop, by opening a line: the knight leaves f3 and Qd1 sees g4",
    at: "e2e4 d7d6 g1f3 c8g4 b1c3 a7a6",
    played: "a2a3",
    best: "f3d4",
    want: ["attack", "bishop"],
  },
  {
    name: "the most valuable of two: d5 forks the queen on e6 and the knight on c6",
    at: "d2d4 b8c6 b1c3 d7d6 e2e4 d8d7 a2a3 d7e6",
    played: "h2h3",
    best: "d4d5",
    want: ["attack", "queen"],
  },
  {
    name: "a bishop before a knight: d5 forks Nc6 and Be6",
    at: "6k1/5ppp/2n1b3/8/3P4/8/5PPP/6K1 w - - 0 1",
    played: "h2h3",
    best: "d4d5",
    want: ["attack", "bishop"],
  },
  {
    name: "a bishop before a knight, the other way round: d5 forks Bc6 and Ne6",
    at: "6k1/5ppp/2b1n3/8/3P4/8/5PPP/6K1 w - - 0 1",
    played: "h2h3",
    best: "d4d5",
    want: ["attack", "bishop"],
  },
  {
    // 1.d4 e6 2.h3 Bb4+ 3.c3
    name: "not when the owner was in check",
    at: "d2d4 e7e6 h2h3 f8b4",
    played: "c1d2",
    best: "c2c3",
    want: null,
  },
  {
    name: "a queen, when the move played attacked only a knight",
    at: QUEEN_ON_G4,
    played: "d4d5",
    best: "f2f3",
    want: ["attack", "queen"],
  },
  {
    name: "not a knight, when the move played attacked the queen",
    at: QUEEN_ON_G4,
    played: "f2f3",
    best: "d4d5",
    want: null,
  },
  {
    name: "not when the move played attacked the same bishop: 3.f3",
    at: BISHOP_ON_G4,
    played: "f2f3",
    best: "h2h3",
    want: null,
  },
  {
    name: "not when it was attacked already: 3.h3 a6 4.f3",
    at: `${BISHOP_ON_G4} h2h3 a7a6`,
    played: "a2a3",
    best: "f2f3",
    want: null,
  },
  {
    name: "not a pawn: 1.e4 e5 2.Qh5 attacks e5",
    at: "e2e4 e7e5",
    played: "d2d3",
    best: "d1h5",
    want: null,
  },
  {
    name: "not a protected knight, with a knight: 4.Nd5 looks at f6",
    at: "e2e4 e7e5 b1c3 g8f6 g1f3 b8c6",
    played: "a2a3",
    best: "c3d5",
    want: null,
  },
  {
    name: "not with check: Nc7+ also hits the rook on a8",
    at: "r3k3/pp3ppp/8/1N6/8/8/5PPP/6K1 w - - 0 1",
    played: "h2h3",
    best: "b5c7",
    want: null,
  },
];

const DEVELOP: Case[] = [
  {
    name: "a knight: 1.e4 e5 2.Nf3",
    at: "e2e4 e7e5",
    played: "a2a3",
    best: "g1f3",
    want: ["develop", "knight"],
  },
  {
    name: "a bishop: 1.e4 e5 2.Bc4",
    at: "e2e4 e7e5",
    played: "a2a3",
    best: "f1c4",
    want: ["develop", "bishop"],
  },
  {
    name: "castling short",
    at: ITALIAN,
    played: "h2h3",
    best: "e1g1",
    want: ["develop", null],
  },
  {
    // 1.d4 d5 2.Nc3 Nf6 3.Bf4 e6 4.Qd3 Be7 5.O-O-O
    name: "castling long",
    at: "d2d4 d7d5 b1c3 g8f6 c1f4 e7e6 d1d3 f8e7",
    played: "a2a3",
    best: "e1c1",
    want: ["develop", null],
  },
  {
    name: "not when the move played brought out another knight",
    at: "e2e4 e7e5",
    played: "b1c3",
    best: "g1f3",
    want: null,
  },
  {
    name: "not when the move played castled",
    at: ITALIAN,
    played: "e1g1",
    best: "b1c3",
    want: null,
  },
  {
    name: "not castling, when the move played brought out a knight",
    at: ITALIAN,
    played: "b1c3",
    best: "e1g1",
    want: null,
  },
];

/** AC4: two or more ideas fit, and the first in the list is said. */
const ORDER: Case[] = [
  {
    name: "mate before win_piece: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#",
    at: "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6",
    played: "d2d3",
    best: "h5f7",
    want: ["mate", null],
  },
  {
    name: "stop_mate before win_piece: Bxe5 takes the rook that threatens Re1#",
    at: LOOSE_ROOK,
    played: "b2a3",
    best: "b2e5",
    reply: "e5e1",
    want: ["stop_mate", null],
  },
  {
    name: "the same without a reply: win_piece",
    at: LOOSE_ROOK,
    played: "b2a3",
    best: "b2e5",
    want: ["win_piece", "rook"],
  },
  {
    name: "stop_mate before protect and attack: f3",
    at: QUEEN_ON_G2,
    played: "a2a3",
    best: "f2f3",
    reply: "g4g2",
    want: ["stop_mate", null],
  },
  {
    name: "the same without a reply: protect",
    at: QUEEN_ON_G2,
    played: "a2a3",
    best: "f2f3",
    want: ["protect", "pawn"],
  },
  {
    name: "win_piece before move_away: 1.e4 e5 2.Bc4 b5 3.Bxb5",
    at: "e2e4 e7e5 f1c4 b7b5",
    played: "a2a3",
    best: "c4b5",
    want: ["win_piece", "pawn"],
  },
  {
    name: "move_away before protect: ...d5 forks bishop and pawn, and Bd3 saves both",
    at: "e2e4 e7e5 f1c4 c7c6 g1f3 d7d5",
    played: "b1c3",
    best: "c4d3",
    want: ["move_away", "bishop"],
  },
  {
    name: "move_away before attack: 1.e4 Nf6 2.e5 saves the pawn and hits the knight",
    at: PAWN_HIT,
    played: "g1f3",
    best: "e4e5",
    want: ["move_away", "pawn"],
  },
  {
    // A queen up: 1.e4 e5 2.Nf3 Qg5 3.Nxg5 Nc6 4.Nf3 h6 5.Bb5 Nd4 6.Nxd4 exd4.
    name: "protect before trade",
    at: "e2e4 e7e5 g1f3 d8g5 f3g5 b8c6 g5f3 h7h6 f1b5 c6d4",
    played: "e1g1",
    best: "f3d4",
    want: ["protect", "bishop"],
  },
  {
    name: "protect before develop: 1.e4 Nf6 2.Nc3",
    at: PAWN_HIT,
    played: "h2h3",
    best: "b1c3",
    want: ["protect", "pawn"],
  },
  {
    // ...Qxh2+ takes a pawn with check. g3 closes the bishop's line to h2, and hits the queen.
    name: "protect before stop_check and attack",
    at: "6k1/5ppp/3b4/8/7q/8/P4PPP/4R1K1 w - - 0 1",
    played: "a2a3",
    best: "g2g3",
    reply: "h4h2",
    want: ["protect", "pawn"],
  },
  {
    name: "stop_check before trade: Bxe8 Rxe8, 2 pawns ahead",
    at: bishops("P1P"),
    played: "a2a3",
    best: "h5e8",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "the same without a reply: trade",
    at: bishops("P1P"),
    played: "a2a3",
    best: "h5e8",
    want: ["trade", null],
  },
  {
    name: "stop_check before attack: Rd4 guards a4 and hits the knight on h4",
    at: "4b1k1/5ppp/8/8/7n/8/PPK2P1P/3R4 w - - 0 1",
    played: "h2h3",
    best: "d1d4",
    reply: "e8a4",
    want: ["stop_check", null],
  },
  {
    name: "the same without a reply: attack",
    at: "4b1k1/5ppp/8/8/7n/8/PPK2P1P/3R4 w - - 0 1",
    played: "h2h3",
    best: "d1d4",
    want: ["attack", "knight"],
  },
  {
    name: "stop_check before develop: 1.f4 e6 2.Nf3 guards h4",
    at: QUEEN_CHECK,
    played: "g2g4",
    best: "g1f3",
    reply: "d8h4",
    want: ["stop_check", null],
  },
  {
    // A queen up: 1.e4 e5 2.Nf3 Qg5 3.Nxg5 Bc5 4.d3 Nc6 5.Be3 Bxe3 6.fxe3. Be3 also attacks c5.
    name: "trade before attack and develop",
    at: "e2e4 e7e5 g1f3 d8g5 f3g5 f8c5 d2d3 b8c6",
    played: "a2a3",
    best: "c1e3",
    want: ["trade", null],
  },
  {
    name: "attack before develop: 1.e4 e5 2.d3 Qh4 3.Nf3",
    at: "e2e4 e7e5 d2d3 d8h4",
    played: "a2a3",
    best: "g1f3",
    want: ["attack", "queen"],
  },
];

const fenOf = (c: Case) => (c.at.includes("/") ? c.at : after(c.at));

/** `missedIdea` for an owner with White and, mirrored, with Black. Every move must be legal. */
function bothColours(c: Case): (MissedIdea | null)[] {
  const { played, best, reply } = c;
  const fen = fenOf(c);
  fenAfter(fen, best);
  const next = fenAfter(fen, played);
  if (reply === undefined) {
    return [
      missedIdea(fen, played, best),
      missedIdea(mirrorFen(fen), mirrorUci(played), mirrorUci(best)),
    ];
  }
  fenAfter(next, reply);
  return [
    missedIdea(fen, played, best, reply),
    missedIdea(mirrorFen(fen), mirrorUci(played), mirrorUci(best), mirrorUci(reply)),
  ];
}

describe.each<[string, Case[]]>([
  ["mate", MATE],
  ["stop_mate", STOP_MATE],
  ["win_piece", WIN_PIECE],
  ["move_away", MOVE_AWAY],
  ["protect", PROTECT],
  ["stop_check", STOP_CHECK],
  ["trade", TRADE],
  ["attack", ATTACK],
  ["develop", DEVELOP],
])("M2-10 AC2, AC3: %s", (_idea, cases) => {
  it.each(cases)("$name", (c) => {
    const want = c.want && { idea: c.want[0], piece: c.want[1] };
    expect(bothColours(c)).toEqual([want, want]);
  });
});

describe("M2-10 AC4: the first idea in the list", () => {
  it.each(ORDER)("$name", (c) => {
    const want = c.want && { idea: c.want[0], piece: c.want[1] };
    expect(bothColours(c)).toEqual([want, want]);
  });
});

it("M2-10 AC3: nothing was missed when the best move was played", () => {
  for (const c of [...MATE, ...WIN_PIECE, ...MOVE_AWAY, ...PROTECT, ...TRADE, ...ATTACK]) {
    expect(bothColours({ ...c, played: c.best })).toEqual([null, null]);
  }
});

it("M2-10 AC2: a reply of null is the same as none", () => {
  expect(missedIdea(BISHOP_CHECK, "h2h3", "b2b3", null)).toBeNull();
  expect(missedIdea(after(QUEEN_CHECK), "g2g4", "g1f3", null)).toEqual({
    idea: "develop",
    piece: "knight",
  });
});
