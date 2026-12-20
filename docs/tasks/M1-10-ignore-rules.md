# M1-10: Stop ignoring src/data/

| Field | Value |
|---|---|
| Milestone | M1 (process fix, before M1-02) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: a task file (spec 8.7) |
| Depends on | – |
| Owned paths | `.gitignore`, `docs/tasks/M1-10-ignore-rules.md` |

## Goal

The `.gitignore` rule `data/`, meant for a local data folder at the repository root (spec 15, question 5), also matches `src/data/`, the chess.com and ingest code of lane A (spec 3.3). Git then hides new files there and Biome, which reads the ignore file, skips linting them. M1-01 had to force-add its files. Found in PR 18.

## Acceptance criteria

- **AC1 Root only.** Given a file under `src/data/`, then git doesn't ignore it and Biome lints it; given a file under the root `data/` folder, git still ignores it.

## Evidence expected

- `git check-ignore -v` output for both paths in the PR body.

## Out of scope

- `biome.json`: its `!data` pattern only matches the root folder in Biome 2; the skip came from `useIgnoreFile`.

## Rollback

Revert the squash commit.
