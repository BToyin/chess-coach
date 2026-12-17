**Task:** [M?-?? Title](docs/tasks/M?-??-slug.md) · **Risk:** risk:low | risk:medium | risk:high

<!-- One paragraph: what this PR does. Spec 8.6 has the rules for evidence. -->

## Acceptance criteria → evidence

| AC | Evidence | Kind |
|---|---|---|
| AC1: Given … when … then … | `test/acceptance/<task>/<file>.test.ts` › "test name" | test |
| AC2: … | `docs/evidence/<task>/<file>.txt` | CLI transcript |
| AC3: … | `docs/evidence/<task>/<eval>.txt` (before → after) | eval |

<!-- Every AC names its evidence. "Covered by unit tests" without a named test does not count. -->

## Test output

`pnpm check` summary at `<head SHA>`: unit N passed, acceptance N passed, snapshots N passed

## Risk and known limitations

Label: risk:… because … Known limitations: … (or "none known")

## Blast radius / Rollback plan

<!-- risk:high only: what could break, and how to undo it (usually: revert the squash commit). Delete this section otherwise. -->
