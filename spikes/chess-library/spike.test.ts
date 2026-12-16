// M0-02 library spike: does chessops do what docs/SPEC.md needs?
// Throwaway code. Run with: node --test spike.test.ts (Node 22.18+ strips the types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, castlingSide, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parsePgn, parseComment, startingPosition } from 'chessops/pgn';
import { parseSan, makeSan } from 'chessops/san';
import { makeUci, parseUci, makeSquare, parseSquare, opposite } from 'chessops/util';
import type { Move, NormalMove } from 'chessops/types';
import type { Position } from 'chessops/chess';

const fromFen = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

// Standard UCI, as Stockfish expects: castling as the king's two-square move (e1g1).
// chessops' own makeUci writes castling as king-takes-rook (e1h1).
const standardUci = (pos: Position, move: Move): string => {
  const side = castlingSide(pos, move);
  if (side && 'from' in move) {
    const rank = Math.floor(move.from / 8);
    const to = rank * 8 + (side === 'h' ? 6 : 2);
    return makeUci({ from: move.from, to });
  }
  return makeUci(move);
};

// fen_key, as defined in spec section 5: first four FEN fields.
const fenKey = (pos: Position): string => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');

test('AC1: PGN with chess.com clock comments', () => {
  const pgn = `[Event "Live Chess"]
[Site "Chess.com"]
[White "Me"]
[Black "Opponent"]
[Result "*"]
[TimeControl "600"]

1. e4 {[%clk 0:09:58.1]} 1... e5 {[%clk 0:09:57.3]} 2. Nf3 {[%clk 0:09:50]} 2... Nc6 {[%clk 0:09:41.9]} 3. Bb5 {[%clk 0:09:40.2]} *`;
  const [game] = parsePgn(pgn);
  assert.equal(game.headers.get('TimeControl'), '600');
  const pos = startingPosition(game.headers).unwrap();
  const plies: { san: string; clockMs: number | undefined }[] = [];
  for (const node of game.moves.mainline()) {
    const move = parseSan(pos, node.san);
    assert.ok(move, `illegal SAN ${node.san}`);
    pos.play(move);
    const clock = (node.comments ?? []).map(parseComment).find(c => c.clock !== undefined)?.clock;
    plies.push({ san: node.san, clockMs: clock === undefined ? undefined : Math.round(clock * 1000) });
  }
  console.log('AC1 plies:', JSON.stringify(plies));
  assert.deepEqual(plies, [
    { san: 'e4', clockMs: 598100 },
    { san: 'e5', clockMs: 597300 },
    { san: 'Nf3', clockMs: 590000 },
    { san: 'Nc6', clockMs: 581900 },
    { san: 'Bb5', clockMs: 580200 },
  ]);
});

test('AC1b: a move without a clock comment gives no clock', () => {
  const [game] = parsePgn('1. e4 e5 {[%clk 0:09:57.3]} *');
  const clocks = [...game.moves.mainline()].map(n => (n.comments ?? []).map(parseComment).find(c => c.clock !== undefined)?.clock);
  assert.deepEqual(clocks, [undefined, 597.3]);
});

const squares = (set: Iterable<number>): string[] => [...set].map(makeSquare).sort();
const pinned = (pos: Chess): string[] => squares(pos.ctx().blockers.intersect(pos.board[pos.turn]));
const pinnedFor = (fen: string, color: 'white' | 'black'): string[] => {
  const setup = parseFen(fen).unwrap();
  return pinned(Chess.fromSetup({ ...setup, turn: color }).unwrap());
};

test('AC2: attackers of a square, both colours', () => {
  // d5 black pawn: attacked by white Pe4 and Nf4, defended by black Qd8 and Nb6.
  const pos = fromFen('3qk3/8/1n6/3p4/4PN2/8/8/4K3 w - - 0 1');
  const d5 = parseSquare('d5')!;
  const white = squares(pos.kingAttackers(d5, 'white', pos.board.occupied));
  const black = squares(pos.kingAttackers(d5, 'black', pos.board.occupied));
  console.log('AC2 attackers of d5:', { white, black });
  assert.deepEqual(white, ['e4', 'f4']);
  assert.deepEqual(black, ['b6', 'd8']);
});

test('AC2: pinned pieces (absolute pin, and none)', () => {
  // White Bb5 pins black Nc6 to Ke8.
  const fen = '4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1';
  assert.deepEqual(pinnedFor(fen, 'black'), ['c6']);
  assert.deepEqual(pinnedFor(fen, 'white'), []);
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.deepEqual(pinnedFor(start, 'white'), []);
  assert.deepEqual(pinnedFor(start, 'black'), []);
});

test('AC3: SAN -> UCI -> SAN round trip for 20 moves', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const cases: [string, string, string][] = [
    [start, 'e4', 'e2e4'],
    [start, 'Nf3', 'g1f3'],
    [start, 'd4', 'd2d4'],
    [start, 'Nc3', 'b1c3'],
    [start, 'a3', 'a2a3'],
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O', 'e1g1'],
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O-O', 'e1c1'],
    ['r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1', 'O-O', 'e8g8'],
    ['r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1', 'O-O-O', 'e8c8'],
    ['8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=Q', 'a7a8q'],
    ['8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=N', 'a7a8n'],
    ['1r5k/P7/8/8/8/8/8/K7 w - - 0 1', 'axb8=Q+', 'a7b8q'],
    ['1r5k/P7/8/8/8/8/8/K7 w - - 0 1', 'axb8=R+', 'a7b8r'],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6', 'e5d6'],
    ['4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1', 'dxe3', 'd4e3'],
    ['4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+', 'a1a8'],
    ['4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'Qd7+', 'd1d7'],
    ['4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5', 'e4d5'],
    ['4k3/8/8/3p4/8/2N1N3/8/4K3 w - - 0 1', 'Ncxd5', 'c3d5'],
    ['4k3/8/8/3p4/8/2N1N3/8/4K3 w - - 0 1', 'Nexd5', 'e3d5'],
  ];
  const nativeCastling: string[] = [];
  for (const [fen, san, uci] of cases) {
    const pos = fromFen(fen);
    const move = parseSan(pos, san);
    assert.ok(move, `parseSan failed: ${san} in ${fen}`);
    if (castlingSide(pos, move)) nativeCastling.push(`${san} -> chessops makeUci ${makeUci(move)}`);
    assert.equal(standardUci(pos, move), uci, `UCI for ${san}`);
    const back = normalizeMove(pos, parseUci(uci)!);
    assert.equal(makeSan(pos, back), san, `SAN back from ${uci}`);
  }
  console.log('AC3: 20/20 round-tripped. chessops castling UCI:', nativeCastling);
});

test('AC4: fen_key keeps en passant only when legal, castling in KQkq order', () => {
  const key = (fen: string) => fenKey(fromFen(fen));
  // Legal en-passant capture (d4xe3): kept.
  assert.equal(key('4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1'), '4k3/8/8/8/3pP3/8/8/4K3 b - e3');
  // En-passant square but no pawn can capture: dropped.
  assert.equal(key('4k3/8/8/8/4P3/8/8/4K3 b - e3 0 1'), '4k3/8/8/8/4P3/8/8/4K3 b - -');
  // Castling rights given out of order: written as KQkq order.
  assert.equal(key('r3k2r/8/8/8/8/8/8/R3K2R w qK - 0 50'), 'r3k2r/8/8/8/8/8/8/R3K2R w Kq -');
  // Move counters dropped: same key for different counters.
  assert.equal(key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 7 30'), key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
  // A castling right whose rook is missing.
  const missingRook = key('r3k3/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  console.log('AC4 castling right with missing rook ->', missingRook);
  assert.equal(missingRook, 'r3k3/8/8/8/8/8/8/R3K2R w KQq -');
  void opposite;
});
