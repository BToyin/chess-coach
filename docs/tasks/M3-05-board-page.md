# M3-05: The coach's move on the board

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **high**: the owner opens the page before approving, as in M1-13 |
| Depends on | M3-04 |
| Owned paths | `src/report/`, `src/cli/commands/report.ts`, `README.md`, `test/unit/report/`, `docs/evidence/` |

## Goal

On the board page the principle comes first, then the coach's move with an arrow. The computer's choice is a small note.

## Acceptance criteria

- **AC1 Theme first.** Given `coach report --last --board` or `coach report --board`, then each example shows the principle, then the coach's move with its arrow, then the move played and how the opponent punished it.
- **AC2 The computer's choice.** Given it differs from the coach's move, then one small note names it: "The computer's choice was a4. You don't need to find that." Given it is the same, then no note.
- **AC3 Only what is stored.** Then no engine runs. The line after the coach's move is shown only when it is the engine's best move, because only that line is stored.
- **AC4 Before M3.** Given a game without `sound_moves` rows, then the page is as it was.
- **AC5 In the terminal.** Then the Unicode boards of `--last --board` follow the same order.

## Evidence expected

- The generated page for the sample game, screenshots for the owner, regenerated transcripts, and named tests per AC.

## Out of scope

- Any other change to the page's look, and playing moves on it (the drill).

## Rollback

Revert the squash commit.
