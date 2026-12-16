# M0-02: Library spike

| Field | Value |
|---|---|
| Milestone | M0 (order 1) |
| Role | Implementer |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: it decides the language and the licence (spec 3.1, D1, D2) |
| Depends on | – |
| Owned paths | `spikes/chess-library/` (throwaway code), `docs/adr/001-chess-library.md` |

## Goal

Find out whether `chessops` does what the spec needs, decide TypeScript or the Python fallback (spec 3.1), and settle the licence question before any project code is written.

## Acceptance criteria

- **AC1 PGN with clocks.** Given a PGN in chess.com's format with `[%clk h:mm:ss.s]` comments (a constructed sample; no real games yet), when the spike parses it, then it prints every ply's SAN and clock in milliseconds, and the numbers match the comments.
- **AC2 Attacks and pins.** Given 3 FENs with known answers (a square attacked by several pieces of both colours, an absolute pin, a position with no pins), when the spike lists the attackers of a named square and the pinned pieces, then the output matches the expected answers written in the spike's test.
- **AC3 SAN and UCI.** Given 20 moves covering normal moves, captures, both castlings, promotion with and without capture, en passant and check, when converted SAN → UCI → SAN, then every move round-trips unchanged.
- **AC4 `fen_key`.** Given positions with a legal en-passant capture, with an en-passant square but no legal capture, and with partial castling rights, when the spike computes `fen_key` per spec section 5, then the en-passant square is kept only when the capture is legal and castling is in `KQkq` order.
- **AC5 Decision.** `docs/adr/001-chess-library.md` records, for each of AC1–AC4, pass or fail with how it was done, and decides **TypeScript with `chessops`**, **TypeScript with `chess.js` and our own attack maps**, or **Python with `python-chess`**, using the rule in spec 3.1.
- **AC6 Licence.** The ADR records the licence of each candidate library, as listed on its package registry with the date checked (`chessops`: GPL-3.0-or-later; `chess.js`: BSD-2-Clause; `python-chess`: GPL-3.0). It states what each choice means for this public repository, and what licence the repository would then need. **The owner decides.**
- **AC7 Stockfish version.** The ADR records the current Stockfish release, the date checked and the source (the official Stockfish releases on GitHub or stockfishchess.org).

## Evidence expected

- The spike's test output for AC1–AC4 (command and output in the PR body).
- The ADR itself for AC5–AC7.

## Out of scope

- Any code outside `spikes/`. The spike is not part of the product and is excluded from the build in M0-01.
- Choosing other libraries (spec 3.2 stands unless the spike finds a problem; if it does, add it to the ADR).

## Notes

- `chessops` is GPL-3.0-or-later. If the owner picks GPL for the repository, `chessops` is fine. If the owner wants a permissive licence (MIT, for example), use `chess.js` (BSD-2-Clause), which needs our own attack maps and pin detection: more work in M2-01, which already builds SEE over attack maps.
