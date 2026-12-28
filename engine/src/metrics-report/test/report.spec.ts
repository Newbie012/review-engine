import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { RunMetrics, SentFinding } from "../../review/run-metrics.ts";
import { buildReport } from "../report.ts";

const finding: SentFinding = {
  number: 1,
  severity: "moderate",
  title: "A shoe has no price",
  path: "src/shoe.ts",
  line: 3,
  body: "It has none.",
  proof: "It fails.",
  rule: "",
  commentId: 31,
};

const review: RunMetrics = {
  repository: "acme/shop",
  number: 1,
  title: "Sell shoes",
  sha: "abc",
  mode: "review",
  status: "done",
  finishedAt: "2026-11-20T10:00:00.000Z",
  score: 3,
  findings: [finding, finding, finding, { ...finding, proof: "" }],
  resolved: [],
  outcome: { fixed: 0, declined: 0, missed: 0 },
  usage: { seconds: 120, turns: 10, cost: 1, inputTokens: 800_000, outputTokens: 10_000 },
};

describe("metrics report", () => {
  it("should go from the files in metrics/ to METRICS.md", () => {
    // ARRANGE
    const home = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-"));
    const script = fileURLToPath(new URL("../index.ts", import.meta.url));
    mkdirSync(path.join(home, "metrics/acme/shop/1"), { recursive: true });
    writeFileSync(path.join(home, "metrics/acme/shop/1/1-1.json"), JSON.stringify(review));

    // ACT
    execFileSync(process.execPath, [script], { cwd: home });
    const report = readFileSync(path.join(home, "METRICS.md"), "utf8");
    rmSync(home, { recursive: true });

    // ASSERT
    expect(report).toBe(buildReport([review]));
  });

  it("should sum up each repository, with a PR's last score", () => {
    // ARRANGE
    const runs: RunMetrics[] = [
      { ...review, finishedAt: "2026-11-20T11:00:00.000Z", score: 5, findings: [] },
      review,
      {
        ...review,
        mode: "learn",
        score: null,
        findings: [],
        finishedAt: "2026-11-21T10:00:00.000Z",
        outcome: { fixed: 3, declined: 1, missed: 2 },
      },
      {
        ...review,
        number: 2,
        mode: "rejected",
        status: "rejected",
        score: 1,
        findings: [],
        usage: null,
      },
      {
        ...review,
        repository: "acme/api",
        status: "failed",
        score: null,
        findings: [],
        usage: null,
      },
    ];

    // ACT
    const report = buildReport(runs);

    // ASSERT
    expect(report).toContain(
      "| acme/shop | 2 | 2 | 1 | 0 | 3.0 | 4 | 75% | 3 | 1 | 2 | 75% | 60% | 2.0 | $3.00 | $1.50 | 2.43M |",
    );

    expect(report).toContain(
      "| acme/api | 1 | 1 | 0 | 1 | – | 0 | – | 0 | 0 | 0 | – | – | – | $0.00 | $0.00 | 0.00M |",
    );
  });

  it("should show the months, newest first", () => {
    // ARRANGE
    const december = { ...review, number: 2, finishedAt: "2026-12-01T10:00:00.000Z" };

    // ACT
    const report = buildReport([review, december]);

    // ASSERT
    expect(report.indexOf("| 2026-12 | 1 |")).toBeGreaterThan(-1);
    expect(report.indexOf("| 2026-11 | 1 |")).toBeGreaterThan(report.indexOf("| 2026-12 | 1 |"));
  });
});
