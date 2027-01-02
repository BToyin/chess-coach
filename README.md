# Chess Coach

A personal chess coaching agent with one job: **help me build better habits, so I stop blundering.**

My chess.com rapid rating is below 1000. At this level games are decided by simple habits: keeping time for the end, looking at what the opponent can do, and bringing pieces out before pushing pawns. So the coach looks for the habits that show up across my games and gives me one to work on at a time.

> **Status:** Milestones 1 and 2 are built. `coach init`, `sync` and `analyze` fetch and check my games. In the habit report, `coach report` shows my focus, and `coach report --last` says if my last game kept to it. Milestone 3 is planned: it teaches the theme of a better move, with a move I could find myself instead of the computer's favourite. The detailed MVP spec for the builder agents is in [`docs/SPEC.md`](docs/SPEC.md).

## What it will do

1. **Fetch** my finished games from chess.com through its public API.
2. **Analyse** every move I made in my recent games (the last 20 by default) with a chess engine (Stockfish).
3. **Detect blunders**: moves that sharply reduce my chance of winning or drawing.
4. **Check my habits** over every move and clock time, across games, not just single mistakes.
5. **Give me one focus** for my next 10 games: one plain rule, and why.
6. **Tell me after each game** whether I kept to it.

If there are too few games to tell, or nothing stands out, it says so and uses a general rule: look at their checks and captures before you move.

Steps 4 and 5 work in `coach report`, and step 6 in `coach report --last`. `coach report --last --board` shows the three worst blunders of that game on a board.

## Habits it checks

| Habit | What it looks for |
|---|---|
| Keep time for the end | My clock runs down to almost nothing |
| Look at their checks and captures | I blunder, and their best answer is a check or a capture |
| Stay careful when I'm winning | I blunder when I am ahead in pieces, and the coach can name what the better move was for |
| Bring my pieces out first | An early pawn move, or moving the same piece twice, costs me something while a knight or bishop is still at home |

## The daily drill (on hold)

I decide whether to build this after using the coach's game review (Milestone 3) for about 10 games. The first idea was:

- About 5 positions, 5 to 10 minutes.
- Taken mainly from my own games: "you were here, find a safe move".
- One theme per day, chosen from my most common recent blunder, or a time-management theme when the clock is the bigger problem.
- Positions I get wrong come back later.
- A one-line reminder to use during real games, such as "What does their last move attack?"

## How I'll use it

It is a command-line tool on my own computer. Once a day I run `coach today`: it fetches my new games, analyses them and shows my focus. `coach report` and `coach stats` show my habits and my progress.

## How I'll know it works

- Fewer blunders per game over a rolling 20 games.
- A smaller share of my blunders made in time trouble, and fewer games where I get into time trouble.
- Better accuracy on repeated drill positions, tracked separately from accuracy on positions I haven't seen before.
- Rating is tracked but is not the main measure, because it is noisy.

## Out of scope (for now)

- Any help during a live game. The coach only reads finished games.
- Opening repertoire and endgame theory. Opening principles, such as developing pieces and castling, are in.
- Playing against me.
- A mobile version. This is planned for the next version, and the first version is structured so it can be added without a rewrite.

## Learning goals

This is also a sandbox for multi-agent setups, autonomous coding and agentic workflows. It will be built by specialised coding agents, starting with a small team:

| Agent | Job |
|---|---|
| Planner | Turns each milestone into small tasks with acceptance criteria, and owns the shared types and database layout |
| Implementer | Builds one task at a time, with an evidence pack showing each acceptance criterion is met; several can run in parallel on tasks that touch different folders |
| Tester | Writes tests from the acceptance criteria without seeing the code, only on tasks where the chess logic is easy to get subtly wrong |
| Reviewer | Checks every change's evidence and labels its risk |

I started with six roles and cut them to four to avoid over-engineering. A new role gets added only when the task log shows a problem that keeps happening.

I don't review every change. Low- and medium-risk changes merge automatically once the tests, the evidence and the Reviewer all pass, enforced by GitHub rather than by the agents' goodwill. I approve the spec, each milestone's plan and acceptance criteria, my labelled test positions and anything high-risk, and I audit a sample of merged work. That fits into about one 25-minute session a day. To make that possible, every change starts with a short plain-language summary, and reviews and test reports lead with their verdict ([output standard](docs/output-standard.md)).

## Approach

- TypeScript on Node.js, with `chessops` for the chess rules and a local Stockfish for analysis. I first planned Python; I switched because I read TypeScript best, and I read the code when I approve plans and audit merged work.
- SQLite for games, blunders and drill history
- A command-line interface first, with the blunders shown on a board in a page it opens in the browser
- Code and the engine decide everything that has a right answer. An LLM only writes the plain-English explanations, and the coach works without it.

## First milestone

Fetch my games and show the three worst blunders from the most recent one, on a board in my browser: the move I played, how it gets punished, and the better move, which I can step through move by move. Then I use it for a week before deciding on the rest. A second stop point comes after the pattern and clock report.

## Usage

The commands that work so far, in the order you run them:

| Command | What it does |
|---|---|
| `coach init` | Asks for your chess.com username and sets up `~/.chess-coach/` |
| `coach sync` | Downloads your new finished games from chess.com, without analysing them |
| `coach analyze` | Downloads your new games first, as `coach sync` does, then checks your 20 most recent games with Stockfish and ends with your focus and its rule (`--recent <n>` or `--all` for more games, `--verbose` to list the blunders in each game instead, with the game's date and time) |
| `coach report` | Shows your focus: the one habit to work on in your next 10 games, its rule and why (`--details` adds every habit, how you use your clock, how your Italian and Pirc games went, and which typical ideas you missed) |
| `coach report --board` | Shows one example of your focus on a board in your browser: the move that cost you most (`--no-open` to only write the page) |
| `coach report --last` | Says if your most recent game kept to your focus, and gives one rule for the next game. After an Italian or a Pirc it also names a typical idea of that opening |
| `coach report --last --board` | Shows the 3 worst blunders of that game, worst first, and opens them on a board in your browser (`--no-open` to only write the page) |

`coach analyze` starts by checking chess.com for new games and prints one line, such as `Checked chess.com: 2 new games.` A "too many requests" answer is retried after a pause. If chess.com can't be reached, still answers "too many requests" after the retries, or asks for a wait of more than 10 minutes, it prints a warning and analyses the games already saved. If chess.com doesn't know your username, it stops with the error and its fix, and analyses nothing. `coach analyze --no-sync` skips the download and analyses only the games already saved. `coach analyze --verbose` prints, instead of your focus, how many positions it looked at and the blunders in each game with their moves.

`coach init` looks for Stockfish first as `stockfish` on your PATH, then on macOS where Homebrew puts it (`brew install stockfish`): `/opt/homebrew/bin/stockfish` on Apple Silicon, then `/usr/local/bin/stockfish` on Intel. If your config already has an engine path that works, it is kept; if it doesn't, `coach init --force` replaces it with the one found. On macOS, when `coach analyze` can't find Stockfish it says to run `brew install stockfish`, then `coach init --force`.

`coach report` shows the one habit to work on:

```
YOUR FOCUS FOR 10 GAMES
Keep time for the end.

In your next game: have 5 minutes left at move 20.
Why: you ran very low on time in 6 of your last 20 games, and you didn't win 5
of them.
The 20 games before: 8. About the same.
So far: 3 of 10 games played. You kept to it in 2 of them.

Also watch: before you move, look at every check and capture they would have,
even from across the board.
Going well: you bring your pieces out early.
```

The numbers above are made up. For every habit but the clock it also names the idea behind the better move you miss most, such as "move an attacked piece out of danger", if you missed it at least twice. The line about the 20 games before needs 40 analysed games, and the habit must have been checked in at least 10 of each 20. `coach analyze` picks the focus and replaces it after 10 games; `coach report` only reads it, and says what to run when there is none. `coach report --details` adds, over your last 20 analysed games, how often each habit went wrong and how many of those games you didn't win, how often you blunder with little time left and on fast moves, and the clock you usually have after move 15. It also shows your results in the two openings the coach knows, the Italian as White and the Pirc as Black, with one tip for each once the same early mistake has cost you in at least 2 of those games. The Italian is 1.e4 e5 with Nf3 and Bc4 in your first 5 moves; the Pirc is 1.e4 d6. The mistakes are moving the bishop off c4 again when nothing attacked it and it could have stayed there, and playing Bg4 before Bg7 and castling are both done.

The coach also knows ten typical ideas of these two openings, such as d4 to open the centre in the Italian, or ...e5 and ...c5 to fight back in the Pirc. You missed one when it was the engine's best move in one of your first 15 moves, and what you played instead cost you something, so the coach never names a typical move that was wrong in the position. `--last` names the one that cost you most, or else the last one you played: "You played the Italian. At move 9 the typical idea was Nd5: jump into the centre and attack their queen." `coach report` names the idea you missed in most of your last 20 games, if in at least 2, and `--details` lists all that you missed and played.

`coach report --last` answers "did I keep to my focus?":

```
Your last game: 2026-01-31 12:00, rapid 10 min, you played White, you lost on time.
Not this time: you overlooked their check or capture 3 times.

In your next game: before you move, look at every check and capture they would
have, even from across the board.
It went wrong at moves 4, 5 and 28.
At move 28 you missed their bishop check. It could cost you your rook. The
better move stopped that check.

To see your worst moves on a board, run "coach report --last --board".
```

It names the game by when it ended, its time control, your colour and the result. If you kept to your focus, the rule is that of another habit that went wrong, or the coach says to keep doing the same. If you had enough time at move 20 but ran very low later, the rule is to have 20% of your starting time left at move 30, or, if you had that, to spend less time on each move after it. It says so when the game was too short to tell. With no games yet it tells you to run `coach sync`; if your last game isn't analysed yet, `coach analyze`.

`coach report --board` writes one example of your focus to `~/.chess-coach/reports/focus-example.html` and opens it: of your last 20 analysed games, the move that cost you most, with the rule, the check or capture you overlooked if that was it and what the check could cost you, and the idea behind the better move. A focus on your clock has no example, and the command says so.

`coach report --last --board` shows your three worst blunders. For each blunder it shows the board before your move, from your side, then the move you played, the better move, your winning chances before and after (in %), how the opponent punishes it (the first 4 moves of the engine's line, theirs and yours), and your clock after the move with its time bucket (time trouble, low or comfortable), or "clock unknown".

It also writes the same blunders on a board to one page, `~/.chess-coach/reports/last-game.html`, prints its path and opens it in your browser (`open` on macOS, `xdg-open` on Linux, `start` on Windows). Each blunder has two views. **What your move allowed** shows your move as a red arrow, then how the opponent punishes it (orange arrows, with your best answers in blue). **The better move** shows the engine's best move as a green arrow, then the engine's line. Step through either with the Previous and Next buttons, the left and right arrow keys, or by clicking a move; each step has a sentence saying what happens. Beside the board are the move, the better move, your winning chances before and after (also as bars) and your clock. `--no-open` writes the page without opening it, and if the browser can't be started, open the printed path yourself. The page is one file that works offline and holds no names, ratings or links.

`coach <command> --help` has the details.

## Development

- Node.js 26 (see `.nvmrc`) and pnpm (version pinned in `package.json`).
- `pnpm install`, then `pnpm check` runs the typecheck, lint and all tests.
- `pnpm coach --help` runs the CLI from source.
- Rules for the builder agents are in [`CLAUDE.md`](CLAUDE.md) and [`.claude/agents/`](.claude/agents/); the task log is [`docs/agent-log.md`](docs/agent-log.md).

## Licence

GPL-3.0-or-later (see [`LICENSE`](LICENSE)), because the chess library, `chessops`, is GPL-licensed ([ADR 001](docs/adr/001-chess-library.md)).
