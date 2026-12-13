# Chess Coach

A personal chess coaching agent with one job: **help me stop blundering.**

My chess.com rating is about 836. At this level many games are decided by hanging a piece or missing a simple threat, so the coach focuses on that before openings or strategy.

> **Status:** planning. Nothing is built yet.

## What it will do

1. **Fetch** my finished games from chess.com through its public API.
2. **Analyse** every move I made with a chess engine (Stockfish).
3. **Detect blunders**: moves that sharply reduce my chance of winning or drawing.
4. **Find patterns** across games, not just single mistakes.
5. **Set a daily drill**: a short set of positions aimed at my most frequent pattern.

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

## How I'll know it works

- Fewer blunders per game over a rolling 20 games.
- Better accuracy on repeated drill positions.
- Rating is tracked but is not the main measure, because it is noisy.

## Out of scope (for now)

- Any help during a live game. The coach only reads finished games.
- Opening repertoire and endgame theory.
- Playing against me.

## Learning goals

This is also a sandbox for multi-agent setups, autonomous coding and agentic workflows. The plan is to build it with specialised coding agents, each with a narrow job:

| Agent | Job |
|---|---|
| Planner | Turns a goal into small tasks with acceptance criteria |
| Data | Builds game fetching and storage |
| Analysis | Builds engine evaluation and blunder detection |
| Drill | Builds drill selection and presentation |
| Tester | Writes tests from the acceptance criteria |
| Reviewer | Reviews changes before they are merged |

The roles are a starting proposal and will change as I learn what works.

## Proposed approach

- Python, with `python-chess` and a local Stockfish
- SQLite for games, blunders and drill history
- A command-line interface first

## First milestone

Fetch my games and print the three worst blunders from the most recent one.
