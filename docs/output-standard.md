# Output standard: writing for the owner

Everything an agent writes for a person to read follows this page: PR bodies, reviews and review comments, test reports, escalations and daily summaries. The owner reviews agent work in one 25-minute session a day (spec 8.5), so the first lines must be enough to decide, and the rest is there for whoever wants it.

Role formats, with a good and a bad example of each, are in `.claude/agents/<role>.md`. Project terms are in [`docs/glossary.md`](glossary.md).

## The rules

1. **Lead with the point.** Start with the outcome or the decision needed. Background comes after.
2. **Plain words, short sentences.** Aim for 20 words or fewer a sentence. Say "the test fails when the clock is missing", not "clock-absence handling exhibits a regression".
3. **No unexplained acronyms.** Spell out a term on first use, like "principal variation (PV)", or avoid it. Terms in the glossary may be used as they are, but a summary written for the owner still prefers plain words.
4. **Hard length limits.**

   | Output | Limit |
   |---|---|
   | PR `## Summary` (What changed, Why, What could go wrong, How to check it works) | 100 words |
   | PR "What you need to decide" line (`risk:high` only) | 40 words, not counted in the 100 |
   | Review comment | One verdict line, then one or two sentences |
   | Review summary (the top of a review) | Verdict and at most three reasons |
   | Test report | What was tested in one sentence; at most five steps |
   | Escalation to the owner | One paragraph (spec 8.5) |

5. **Details go below, or fold away.** Anything longer goes under the summary, or in a collapsed section:

   ```
   <details><summary>Details</summary>

   The longer reasoning.

   </details>
   ```

6. **One issue per comment, sorted by importance.** Blocking first.
7. **Show every assumed default to the owner.** When you assume a default for anything the spec or task file leaves open, list it where the owner will read it: in the PR's "What you need to decide" or Summary, in the review, or in the reply. Say what you assumed, what happens if the owner doesn't answer, and when the answer is needed. Record it in spec section 15 too. A default only in the spec, or only in a folded Details section, doesn't count. (Owner's request, 2026-12-22.)

## Rewrite for a human (the last step, every time)

Before posting, check your own output against this list and fix it:

- [ ] The summary or verdict is at the top and within its word limit.
- [ ] Every acronym not in the glossary is spelled out on first use.
- [ ] No sentence needs a second read. Split any that does.
- [ ] Longer reasoning is below the summary or in a `Details` block.
- [ ] Nothing is said twice.

The `evidence` CI job (spec 8.8) checks the PR summary: it fails if a heading is missing or the summary is too long, and it warns about acronyms that are neither in the glossary nor spelled out. Reviews and test reports aren't checked by CI, so the Reviewer and the owner hold them to this page.

## Keeping it current

When the owner finds something confusing in agent output more than once, the Planner adds a rule here or a term to the glossary, and records the complaint in `docs/agent-log.md`.
