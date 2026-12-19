import { describe, expect, it } from "vitest";
import {
  APPROVED_CONTEXT,
  clip,
  decide,
  type ReviewEvent,
  SIGNOFF_CONTEXT,
} from "../../../scripts/reviewer-status.ts";

const HEAD = "a".repeat(40);
const OTHER = "b".repeat(40);
const VERDICT = `<!-- reviewer-verdict: approved sha=${HEAD} -->`;

function event(body: string, extra: { review?: object; pr?: object; action?: string } = {}) {
  return {
    action: extra.action ?? "submitted",
    review: {
      state: "commented",
      body,
      commit_id: HEAD,
      user: { login: "Owner", type: "User" },
      ...extra.review,
    },
    pull_request: {
      number: 7,
      head: { sha: HEAD, repo: { full_name: "Owner/repo" } },
      ...extra.pr,
    },
    repository: { full_name: "Owner/repo", owner: { login: "Owner" } },
  } as ReviewEvent;
}

describe("decide", () => {
  it("sets reviewer/approved for an owner review with the verdict marker on the head", () => {
    const d = decide(event(`## Reviewer\n\nVerdict: approved.\n\n${VERDICT}\n`));
    expect(d).toEqual({
      act: true,
      sha: HEAD,
      statuses: [{ context: APPROVED_CONTEXT, description: expect.any(String) }],
    });
  });

  it("accepts an APPROVED review state too", () => {
    expect(decide(event(VERDICT, { review: { state: "APPROVED" } })).act).toBe(true);
  });

  it.each([
    ["no marker", event("Verdict: approved.")],
    ["a marker quoted inside a line", event(`See ${VERDICT} above`)],
    ["a marker for another commit", event(VERDICT.replace(HEAD, OTHER))],
    ["a short sha", event(`<!-- reviewer-verdict: approved sha=${HEAD.slice(0, 7)} -->`)],
    ["changes requested", event(VERDICT, { review: { state: "changes_requested" } })],
    ["another user", event(VERDICT, { review: { user: { login: "Someone", type: "User" } } })],
    ["a bot", event(VERDICT, { review: { user: { login: "Owner", type: "Bot" } } })],
    ["a review on an older commit", event(VERDICT, { review: { commit_id: OTHER } })],
    ["a fork", event(VERDICT, { pr: { head: { sha: HEAD, repo: { full_name: "Fork/repo" } } } })],
    ["a deleted fork", event(VERDICT, { pr: { head: { sha: HEAD, repo: null } } })],
    ["an edited review", event(VERDICT, { action: "edited" })],
    ["an empty body", event("", { review: { body: null } })],
  ])("sets nothing for %s", (_name, e) => {
    expect(decide(e).act).toBe(false);
  });

  it("adds reviewer/risk-signoff with the text under its heading", () => {
    const body = [
      "## Risk sign-off",
      "",
      "Could break the cache key; the determinism test shows identical rows.",
      "",
      `<!-- reviewer-risk-signoff: sha=${HEAD} -->`,
      VERDICT,
    ].join("\n");
    const d = decide(event(body));
    expect(d.act && d.statuses).toEqual([
      { context: APPROVED_CONTEXT, description: expect.any(String) },
      {
        context: SIGNOFF_CONTEXT,
        description: "Could break the cache key; the determinism test shows identical rows.",
      },
    ]);
  });

  it("sets nothing when the sign-off marker names another commit", () => {
    const body = `## Risk sign-off\n\nText.\n\n<!-- reviewer-risk-signoff: sha=${OTHER} -->\n${VERDICT}`;
    expect(decide(event(body)).act).toBe(false);
  });

  it("sets nothing when the sign-off has no text", () => {
    const body = `## Risk sign-off\n\n<!-- reviewer-risk-signoff: sha=${HEAD} -->\n${VERDICT}`;
    expect(decide(event(body)).act).toBe(false);
  });

  it("a sign-off without the verdict sets nothing", () => {
    const body = `## Risk sign-off\n\nText.\n\n<!-- reviewer-risk-signoff: sha=${HEAD} -->`;
    expect(decide(event(body)).act).toBe(false);
  });
});

describe("clip", () => {
  it("keeps short text and cuts long text to 140 characters", () => {
    expect(clip("  a\n b ")).toBe("a b");
    expect(clip("x".repeat(200))).toHaveLength(140);
  });
});
