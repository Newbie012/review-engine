import { describe, expect, it } from "vitest";
import type { RunMetrics, SentFinding } from "../../review/run-metrics.ts";
import { listFindings } from "../findings.ts";

const noPrice: SentFinding = {
  number: 1,
  severity: "major",
  title: "A shoe has no price",
  path: "src/shoe.ts",
  line: 3,
  body: "It has none.",
  proof: "It fails.",
  rule: "",
  commentId: 31,
};

const noTest: SentFinding = { ...noPrice, number: 2, severity: "nitpick", title: "No test" };

const review: RunMetrics = {
  repository: "acme/shop",
  number: 7,
  title: "Sell shoes",
  sha: "abc",
  mode: "review",
  status: "done",
  finishedAt: "2026-11-20T10:00:00.000Z",
  score: 2,
  findings: [noPrice, noTest],
  resolved: [],
  outcome: { fixed: 0, declined: 0, missed: 0 },
  usage: null,
};

const next: RunMetrics = {
  ...review,
  finishedAt: "2026-11-20T11:00:00.000Z",
  findings: [],
  resolved: [1],
};

describe("findings of all runs", () => {
  it("should know when a finding was resolved", () => {
    // ACT
    const findings = listFindings([next, review]);

    // ASSERT
    expect(findings).toMatchObject([
      { title: "A shoe has no price", foundAt: review.finishedAt, resolvedAt: next.finishedAt },
      { title: "No test", foundAt: review.finishedAt, resolvedAt: null },
    ]);
  });

  it("should not resolve a finding of another PR that has the same number", () => {
    // ACT
    const findings = listFindings([review, { ...next, number: 8 }]);
    const resolved = findings.map(({ resolvedAt }) => resolvedAt);

    // ASSERT
    expect(resolved).toEqual([null, null]);
  });

  it("should list the newest first", () => {
    // ARRANGE
    const later = { ...next, findings: [{ ...noTest, number: 3, title: "A typo" }] };

    // ACT
    const findings = listFindings([review, later]);
    const titles = findings.map(({ title }) => title);

    // ASSERT
    expect(titles).toEqual(["A typo", "A shoe has no price", "No test"]);
  });
});
