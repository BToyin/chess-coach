# ADR 001: Chess library, language and licence

- **Status:** accepted. **The owner chose option A on 2026-12-17: TypeScript with `chessops`, and the repository licensed GPL-3.0-or-later.**
- **Date:** 2026-12-16
- **Task:** `docs/tasks/M0-02-library-spike.md`
- **Spike:** `spikes/chess-library/` (run `node --test spike.test.ts`)

## Question

Does `chessops` do what the spec needs (spec 3.1, 3.2), or should we use the fallback (`chess.js` plus our own attack maps) or switch to Python (`python-chess`)? And what does each library's licence mean now that the repository is public?

## Results

Tested with `chessops` 0.15.2 on Node.js 22.23.5. All 6 spike tests pass.

| AC | Check | Result | How |
|---|---|---|---|
| AC1 | PGN with chess.com `[%clk]` comments | **Pass** | `parsePgn` plus `parseComment` gives each ply's SAN and clock (in seconds, converted to ms). A constructed chess.com-format PGN gave the expected clocks for 5 plies; a move without a comment gives no clock |
| AC2 | Attackers of a square, pinned pieces | **Pass** | `pos.kingAttackers(square, color, occupied)` works for any square, not only the king's: d5 attacked by `e4`, `f4` (white) and `b6`, `d8` (black). `pos.ctx().blockers` gives the side to move's absolutely pinned pieces; pins for the other side come from the same position with the turn flipped. Pin, no-pin and starting positions all correct |
| AC3 | SAN ↔ UCI round trip | **Pass**, with one finding | 20/20 moves round-trip (normal moves, captures, both castlings for both colours, promotion with and without capture, en passant for both colours, checks, knight disambiguation). **Finding:** `chessops`' own `makeUci` writes castling as king-takes-rook (`e1h1`, `e1a1`). Stockfish and the spec use standard UCI (`e1g1`, `e1c1`). A 10-line helper (`standardUci` in the spike) converts it, and `normalizeMove` converts back |
| AC4 | `fen_key` (spec section 5) | **Pass** | `makeFen(pos.toSetup())` already keeps the en-passant square only when the capture is legal, and writes castling in `KQkq` order. The key is its first four fields. A castling right whose rook is missing is dropped (`KQkq` → `KQq`), which is correct |

Not checked by the spike (they are later tasks' work, and `chessops` gives the building blocks): SEE and x-rays (M2-01), skewer and discovered-attack detection (M2-02), pins that are not to the king (M2-02, via ray scans).

## Decision

**Language: TypeScript.** The spec's rule (3.1) switches to Python only if `chessops` fails on clock comments *and* on attacks or pins. It passed everything.

**Library: depends on the licence, which the owner decides.**

| Option | Library licence (registry, checked 2026-12-16) | What the repository must be licensed as | Extra work |
|---|---|---|---|
| **A. `chessops` (recommended)** | GPL-3.0-or-later (npm) | **GPL-3.0-or-later.** Anyone may use, change and share the code, but anything they distribute that includes it must also be GPL. | None; everything above works today |
| B. `chess.js` | BSD-2-Clause (npm) | Any licence, including a permissive one like MIT | Our own attack maps and pin detection (more work in M2-01 and M2-02). PGN clock comments, attackers and `fen_key` would need a new spike; `chess.js` was not tested here |
| C. Python with `python-chess` | GPL-3.0-or-later (PyPI) | GPL-3.0-or-later, as option A | A language the owner reads less well, for no gain over A |

**Recommendation: option A.** This is a personal coaching tool, not a library others will build closed-source products on, so the GPL costs the owner nothing, and `chessops` is the only option with every spec requirement already working. Option B only makes sense if the owner wants others to be able to reuse this code under a permissive licence.

**If the owner chooses A:** M0-01 adds a `LICENSE` file with the GPL-3.0-or-later text and sets `"license": "GPL-3.0-or-later"` in `package.json`.

## Stockfish

- **Current release: Stockfish 19**, tagged `sf_19` on 2026-09-05 in the official repository (`github.com/official-stockfish/Stockfish`), checked 2026-12-16. The spec's "17.1 was the newest known" is out of date; the engine version is part of the eval cache key (spec 6.1), so it is recorded at analysis time anyway.
- **Licence:** GPL-3.0. The spec already runs it as a separate process (spec 12), which is unaffected by the choice above.

## Consequences

- Shared code needs two small helpers, planned in M0-03/M1: `standardUci` (castling as `e1g1`) and `fenKey`.
- M0-01 installs `chessops` (option A) or `chess.js` (option B) as the chess library.
