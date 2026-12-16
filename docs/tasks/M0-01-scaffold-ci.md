# M0-01: Scaffold + CI

| Field | Value |
|---|---|
| Milestone | M0 (order 2) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: creates the CI workflow, adds dependencies (spec 8.7) |
| Depends on | M0-02 (language decision) |
| Owned paths | `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `biome.json`, `vitest.config.ts`, `.nvmrc`, `.gitignore`, `src/cli/`, `.github/workflows/ci.yml` |

This file assumes M0-02 chooses TypeScript. If it chooses Python, the Planner rewrites this task before it starts.

## Goal

A project that builds, lints and tests, with the single CI workflow from spec 8.8 (only the `check` job for now) and every CLI command present as a stub.

## Acceptance criteria

- **AC1 Toolchain.** Given a fresh clone, when `pnpm install && pnpm check` runs, then it typechecks (TypeScript `strict`, ESM), lints with biome, runs vitest, and exits 0.
- **AC2 Node version.** The Node.js version is pinned to the current LTS, checked on nodejs.org on the day (recorded in the PR body), in `.nvmrc` and `package.json` `engines`.
- **AC3 CLI stubs.** When `pnpm coach --help` runs, then it lists `init`, `sync`, `analyze`, `report`, `drill`, `stats`, `today`, `puzzles` and `doctor`. Each command, when run, prints which task implements it (for example "Not built yet: M1-02") and exits with code 2.
- **AC4 Shared dependencies.** The runtime dependencies both M1 lanes need are installed now, so lanes never edit `package.json` (spec 8.4): the chess library chosen in M0-02, `commander`, `zod`, `better-sqlite3`, `picocolors`. The Anthropic SDK is **not** added (M4-01).
- **AC5 CI.** `.github/workflows/ci.yml` runs on pull requests and pushes to `master`, with one job named `check` that runs `pnpm check` using the package manager's built-in cache. Nothing else (spec 8.8).
- **AC6 Spikes excluded.** `spikes/` is excluded from typecheck, lint and tests.
- **AC7 Ignore rules.** `.gitignore` adds `node_modules/`, `dist/` and `coverage/`, and keeps the existing `data/`, `*.db` and `.env` rules.

## Evidence expected

- `pnpm check` output and `pnpm coach --help` output (command and output in the PR body).
- A link to the green `check` run on the PR.

## Out of scope

- The `evidence` and `risk` jobs (M0-07) and the Stockfish integration job (only when M1 needs it).
- Any command logic.

## Rollback

Revert the squash commit. Nothing depends on it yet.
