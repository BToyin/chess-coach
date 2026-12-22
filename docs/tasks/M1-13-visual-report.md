# M1-13: Blunders on a board (visual report)

| Field | Value |
|---|---|
| Milestone | M1 (after M1-07, before M1-AUDIT) |
| Role | Implementer (effort medium) |
| Lane | – (join) |
| Tester | no |
| Proposed risk | **high**: how the page looks and steps can only be judged by opening it, which a Reviewer can't fully verify (spec 8.7), so the owner opens the evidence page before adding `owner-approved` (Gate 2). The path floor alone would make it medium (it changes M1-07's files) |
| Depends on | M1-07, M1-12 (bound PVs) |
| Owned paths | `src/report/board-page/`, `src/report/assets/`, `src/report/` (only to add the lines this page needs to the report data), `src/cli/commands/report.ts`, `src/cli/open-file.ts`, `README.md` |

## Goal

The owner can't follow a game from move names alone. After `coach report --last`, they see each blunder on a real board: the move they played, how the opponent punishes it, and the better move, each as a line they can step through (spec S15, D21).

The page is **one self-contained HTML file** that the CLI writes and opens in the default browser. No server, no new dependency, no network: the page carries the board states as data and only shows them.

## Acceptance criteria

- **AC1 Page written and opened.** Given analysed games, when `coach report --last` runs, then it prints the text report of M1-07 as before, writes `~/.chess-coach/reports/last-game.html`, prints that path with the home folder shown as `~` (so transcripts don't depend on where the home folder is), and opens it in the default browser (`open` on macOS, `xdg-open` on Linux, `cmd /c start "" <path>` on Windows). The browser command is chosen by a pure function of the platform and path. With `--no-open` it writes the page and prints the path without opening it. If the browser can't be started, the command still succeeds and the printed path is the fallback.
- **AC2 What the move allowed.** For each blunder in the report (the same ones, same order), the page shows the position before the move from the owner's side, with the move played as a red arrow. Stepping forward plays the move, then the refutation line (up to `REFUTATION_MAX_PLIES` plies, the same line as the text report) with the opponent's moves in a second colour. The last move's squares are highlighted.
- **AC3 Better move.** A second view of the same blunder starts from the same position with the engine's best move (`move_evals.best_uci`) as a green arrow, and steps through the engine's best line from that position (the pass-2 PV of the before position, up to `REFUTATION_MAX_PLIES` plies, starting with the best move).
- **AC4 Stepping.** Each view can be stepped with previous and next buttons, the left and right arrow keys, and by clicking a move in the move list. Stepping is a pure function (`state, action → state`, for actions previous, next, go to move n and switch view) in `src/report/board-page/`, which the page's script calls; the script only binds buttons and keys to it. Each step has a one-sentence caption in plain words (for example "After Rd1, look at the orange arrow: that is how your opponent punishes it.").
- **AC5 Numbers beside the board.** Each blunder shows the move number and move played, the better move, win % before → after (also drawn as a bar beside the board), and the owner's clock after the move with its time bucket, or "clock unknown". Same values as the text report.
- **AC6 Fewer, none, nothing to show.** One or two blunders: the page shows those and says the rest of the game had none. No blunders: the page says so (no board). Empty or unanalysed database: no page is written, and the M1-07 message is printed.
- **AC7 Chess work in Node, not in the page.** Every board state, SAN move and arrow is computed in `src/report/` with `chessops` and embedded as JSON; the page's script only draws and steps. `src/report/board-page/` returns the HTML as a string; only `src/cli/` writes the file and starts the browser (spec 4, 14).
- **AC8 Self-contained and deterministic.** The file has no external URLs or requests (inline CSS, script and SVG pieces), works offline, and is byte-identical for the same database and time zone. The only date or time on it is the game's own end time, in the same time zone as the text report; never the time the page was made. (Owner's choice on 2026-12-21, recorded in PR 32; amended by M1-16.)
- **AC9 Pieces and licence.** Pieces are the `cburnett` set (Colin M.L. Burnett, GPLv2+, from the Lichess repository), stored in `src/report/assets/` with their licence and credited in the page footer. GPLv2+ is compatible with this repository's GPL-3.0-or-later.
- **AC10 Readable on a phone screen too.** At 360 px wide the board and controls stack and fit without sideways scrolling; buttons have a visible keyboard focus; colours meet WCAG AA contrast for text. The palette is a set of named constants in `src/report/board-page/`.
- **AC11 Privacy.** The page holds no username, opponent name, rating or game URL (spec 4); the existing privacy test covers the committed evidence page.
- **AC12 Docs.** The README's usage section and `coach report --help` describe the page and `--no-open`.

## Evidence expected

- **AC1:** named tests for the `~` path form and for the browser command per platform (`darwin`, `linux`, `win32`), and that a failing browser start still exits 0 and prints the path; generated transcript of `coach report --last --no-open` on the fixture database (last game: missed-rook-skewer).
- **AC2, AC3, AC5, AC6:** named tests that read the JSON embedded in the page for the fixture database (board states, arrow moves and colours, SAN lines, numbers), plus cases with one, two and no blunders and an empty database.
- **AC4:** named tests of the stepping function (bounds at both ends, go to move n, switching view resets to the start).
- **AC7, AC8:** named tests that the page has no `http`/`https` URL and no `src=`/`href=` to another file, and that rendering twice gives identical bytes.
- **Evidence page:** a named test renders the page from the fixture database and compares it byte for byte with the committed `docs/evidence/M1-13/last-game.html`, so the file is generated and can't drift. `pnpm evidence` is not changed.
- **AC9:** the licence file in `src/report/assets/`, with the source URL and commit it was taken from, and a named test that the page footer credits it.
- **AC10:** a named test that every text and background pair in the palette constants meets a WCAG AA contrast ratio of 4.5 (3 for large text); the layout at 360 px is checked by the owner (below).
- **AC11:** the existing privacy test passing over the committed evidence page.
- **AC12:** the README diff, and the `coach report --help` transcript.
- **Owner check (Gate 2):** the owner opens `docs/evidence/M1-13/last-game.html` on a computer and a phone-sized window, steps through one blunder in both views, and says whether it is readable before adding `owner-approved`.

## Notes

- A clickable preview built from the M1-08 recordings of the missed-rook-skewer game shows the intended look; it is not code to copy.
- Spec 15 question 18: M1-12 (bound PVs, PR 26, merged) keeps the full PV when the engine's last line is a bound. In the recording of the position after 28. Rd1 the final line is a lowerbound whose PV is only `Ba4+ Kc3`, which would cut the refutation before `Bxd1`.

## Out of scope

- A served web app, a local server, accounts or a phone app (spec 14).
- Moving pieces or playing out other moves on the board.
- Other reports (`--patterns`, M2-05) and the drill (M3).

## Rollback

Revert the squash commit; `coach report --last` goes back to text only.
