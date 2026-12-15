# Chess Coach

A personal chess coaching agent with one job: **help me stop blundering.**

My chess.com rating is about 836. At this level many games are decided by hanging a piece or missing a simple threat, so the coach focuses on that before openings or strategy.

> **Status:** planning. Nothing is built yet. The detailed MVP spec for the builder agents is in [`docs/SPEC.md`](docs/SPEC.md).

## What it will do

1. **Fetch** my finished games from chess.com through its public API.
2. **Analyse** every move I made with a chess engine (Stockfish).
3. **Detect blunders**: moves that sharply reduce my chance of winning or drawing.
4. **Find patterns** across games, not just single mistakes.
5. **Set a daily drill**: a short set of positions aimed at my most frequent pattern.
6. **Explain** each blunder in plain English: what went wrong and the habit that would have prevented it.

If there are no games yet, or too few to show a pattern, it says so and gives a general board-safety drill.

## Blunder patterns to look for

| Pattern | Example |
|---|---|
| Hanging piece | I move a piece to a square where it can be taken for free |
| Missed threat | My opponent attacks something and I don't respond |
| Missed tactic against me | I allow a fork, pin or skewer |
| Missed free material | My opponent hangs a piece and I don't take it |
| Missed mate | I miss a mate, or allow one |

Each blunder is also tagged with the game phase, the piece involved and the time left on my clock, to show *when* I blunder.

## The daily drill

- About 5 positions, 5 to 10 minutes.
- Taken mainly from my own games: "you were here, find a safe move".
- One theme per day, chosen from my most common recent blunder.
- Positions I get wrong come back later.
- A one-line reminder to use during real games, such as "What does their last move attack?"

## How I'll use it

It is a command-line tool on my own computer. Once a day I run `coach today`: it fetches my new games, analyses them and starts the drill. `coach report` and `coach stats` show my worst blunders, my patterns and my progress.

## How I'll know it works

- Fewer blunders per game over a rolling 20 games.
- Better accuracy on repeated drill positions.
- Rating is tracked but is not the main measure, because it is noisy.

## Out of scope (for now)

- Any help during a live game. The coach only reads finished games.
- Opening repertoire and endgame theory.
- Playing against me.
- A mobile version. This is planned for the next version, and the first version is structured so it can be added without a rewrite.

## Learning goals

This is also a sandbox for multi-agent setups, autonomous coding and agentic workflows. It will be built by specialised coding agents, starting with a small team:

| Agent | Job |
|---|---|
| Planner | Turns each milestone into small tasks with acceptance criteria, and owns the shared types and database layout |
| Implementer | Builds one task at a time; up to two run in parallel on tasks that touch different folders |
| Tester | Writes tests from the acceptance criteria without seeing the code, only on tasks where the chess logic is easy to get subtly wrong |
| Reviewer | Reviews every change before I merge it |

I started with six roles and cut them to four to avoid over-engineering. A new role gets added only when the task log shows a problem that keeps happening.

## Approach

- TypeScript on Node.js, with `chessops` for the chess rules and a local Stockfish for analysis. I first planned Python; I switched because I review TypeScript best, and I review every change the agents make.
- SQLite for games, blunders and drill history
- A command-line interface first
- Code and the engine decide everything that has a right answer. An LLM only writes the plain-English explanations, and the coach works without it.

## First milestone

Fetch my games and print the three worst blunders from the most recent one.
