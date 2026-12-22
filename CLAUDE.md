# Chess Coach: rules for builder agents

Read this first, then `docs/SPEC.md` (the spec wins over everything else here) and your task file in `docs/tasks/`. Your role is defined in `.claude/agents/<role>.md`.

**If something you need isn't settled in the spec or your task file, don't guess.** Add it to spec section 15 (Open questions) in your PR, or stop and ask the owner.

## Commands

| Command | What it does |
|---|---|
| `pnpm install` | Install dependencies (Node 26, see `.nvmrc`; pnpm version is pinned in `package.json`) |
| `pnpm check` | Typecheck, lint (Biome), all tests including evidence snapshots. Must pass before you open a PR |
| `pnpm evidence <task>` | Run `docs/evidence/<task>/commands.txt` against the fixture database and write the transcripts (spec 8.6) |
| `pnpm coach <command>` | Run the CLI from source |
| `pnpm exec biome check --write .` | Fix formatting and import order |

## How a task runs (spec 8.3)

- **One task, one branch, one PR, one fresh session.** Branch name: `task/M<x>-<nn>-<slug>`. Squash merge. The branch is deleted when the PR merges.
- **Owned paths.** Change only the paths your task file lists (plus unit tests and `docs/evidence/<task>/` for Implementers). Anything else raises the risk floor to high (8.7). Need a change elsewhere? Stop and say so in the PR.
- **Contracts are frozen within a milestone:** `src/core/` and `src/db/migrations/`. Need a change? Stop and ask the Planner.
- **Tester-written tests are never edited by the Implementer.** If one is wrong, comment on the PR.
- **Keep PRs under about 400 lines of non-test code.**

## Definition of done (spec 8.3)

1. Every acceptance criterion has evidence in the PR's evidence pack (template: `.github/pull_request_template.md`, rules: spec 8.6).
2. `pnpm check` passes.
3. The risk label is set.
4. New behaviour is documented in the README or the CLI help.
5. No `TODO` without a task reference, e.g. `TODO(M2-03)`.

## Writing for the owner (`docs/output-standard.md`)

- Everything a person reads (PR bodies, reviews, test reports, escalations) follows `docs/output-standard.md`: the point first, plain words, short sentences, hard length limits.
- Spell out any acronym not in `docs/glossary.md` on first use, or avoid it.
- Every PR starts with a `## Summary` of at most 100 words: What changed, Why, What could go wrong, How to check it works; on `risk:high`, also What you need to decide. The `evidence` CI job checks it.
- Before posting, rewrite for a human: check your output against the standard's list and shorten it.
- **Every default you assume is shown to the owner** where they will read it (PR summary or decision line, review, or reply), with what happens if they don't answer. Recording it only in spec 15 is not enough (output standard rule 7).

## Evidence (spec 8.6)

- Backend logic is proved by named tests or eval output, never by a transcript alone. "Covered by unit tests" doesn't count: name the test.
- Transcripts are generated, never typed: list the commands in `docs/evidence/<task>/commands.txt`, run `pnpm evidence <task>`, commit the output. A snapshot test re-runs them in `pnpm check`.
- Commands must be deterministic (no clock times, durations or network) and run against the fixture database only.

## Risk labels (spec 8.7)

Exactly one of `risk:low`, `risk:medium`, `risk:high` per PR. You may confirm or raise the task's proposed label, never lower it. Path rules set a floor. High includes: the spec, task files, `src/core/`, migrations, `CLAUDE.md`, `.claude/`, `.github/`, `scripts/`, dependencies and the lockfile, anything outside owned paths, and SQL with `DROP`, `DELETE` or `TRUNCATE`. `risk:high` PRs need the owner's approval and a blast radius and rollback section. The owner approves by adding the `owner-approved` label. **Agents never add or remove `owner-approved`** (ADR 002). The `risk` CI job checks all of this.

## Privacy (spec 4): the repository is public

- Never commit the owner's chess.com username, opponents' names, game links or ratings. The username lives only in `~/.chess-coach/config.json`.
- Real games go through `test/tools/anonymise.ts` before they are committed. Players are `Me` and `Opponent`.
- Evidence comes from fixture data only, never from the owner's real account.
- LLM requests carry FEN, moves and computed facts only.
- `test/privacy/` enforces this in CI.

## Code conventions

- TypeScript run directly by Node (no build step). Import with `.ts` extensions. Strict compiler settings; see `tsconfig.json`.
- No terminal output outside `src/cli/`; other modules return data (spec 4).
- Errors are the typed errors in `src/core/errors.ts`, each with a fix the owner can act on.
- Times are epoch milliseconds, dates `YYYY-MM-DD`. Thresholds come from `src/core/constants.ts`, never inline numbers.
- Tests: `test/unit/<module>/`, `test/acceptance/<task>/`; fixtures in `test/fixtures/`, loaded with `test/helpers/load-fixtures.ts`.
- Check any external fact that may have changed (versions, APIs, model IDs) against its official source, and say where you checked.
