**Task:** [M?-?? Title](docs/tasks/M?-??-slug.md) · **Risk:** risk:low | risk:medium | risk:high

## Summary

<!-- For a non-specialist, at most 100 words in all (docs/output-standard.md). Plain words; spell out any acronym not in docs/glossary.md. -->

**What changed:** Two or three sentences.

**Why:** One or two sentences.

**What could go wrong:** The risk, in plain words.

**How to check it works:** The test, transcript or command that shows it.

**What you need to decide:** risk:high only, at most 40 words: what the owner must look at, and what they can safely skip. Delete this line otherwise.

---

Details for those who want them:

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
