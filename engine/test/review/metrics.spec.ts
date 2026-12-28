import { describe, expect } from "vitest";
import { generateFindingTestModel, generateUsageTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

const nothing = { fixed: 0, declined: 0, missed: 0 };

const shared = {
  repository: "acme/shop",
  number: 7,
  title: "Sell shoes",
  sha: "abc",
  engine: "5ca1ab1e",
  startedBy: "dana",
  startedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:]+Z$/),
  finishedAt: expect.any(String),
  openedAt: "2026-12-26T09:00:00Z",
  author: "stranger",
  failedStep: null,
  address: expect.stringContaining("/actions/runs/"),
};

describe("metrics of a run", () => {
  it("should have the findings of a review, and where each one is", async ({ driver }) => {
    // ARRANGE
    const onLine = generateFindingTestModel();
    const outsideTheDiff = generateFindingTestModel({ title: "No test", line: 40, proof: "" });
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({
      trigger: "review",
      pull,
      startedBy: "dana",
      answer: { findings: [onLine, outsideTheDiff], fixed: [4] },
    });

    const metrics = await driver.listMetrics();
    const [comment] = driver.listLineComments({ pull });

    // ASSERT
    expect(metrics).toEqual([
      {
        ...shared,
        trigger: "review",
        mode: "review",
        status: "done",
        score: 3,
        findings: [
          { ...onLine, number: 1, commentId: comment?.id },
          { ...outsideTheDiff, number: 2, commentId: null },
        ],
        resolved: [4],
        outcome: nothing,
        usage: generateUsageTestModel(),
      },
    ]);
  });

  it("should have what became of the findings after the merge", async ({ driver }) => {
    // ARRANGE
    const outcome = { fixed: 4, declined: 1, missed: 2 };
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull, startedBy: "dana", answer: { outcome } });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toEqual([
      {
        ...shared,
        trigger: "learn",
        mode: "learn",
        status: "done",
        score: null,
        findings: [],
        resolved: [],
        outcome,
        usage: generateUsageTestModel(),
      },
    ]);
  });

  it("should say that a PR was too big", async ({ driver }) => {
    // ARRANGE
    const files = [{ filename: "src/shoe.ts", additions: 501, deletions: 0, status: "modified" }];
    const pull = driver.createPull({ labeledBy: driver.admin, files });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, startedBy: "dana" });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toEqual([
      {
        ...shared,
        trigger: "review",
        mode: "rejected",
        status: "rejected",
        score: 1,
        findings: [],
        resolved: [],
        outcome: nothing,
        usage: null,
      },
    ]);
  });

  it("should say that a review didn't finish", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, startedBy: "dana", isBroken: true });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toEqual([
      {
        ...shared,
        trigger: "review",
        mode: "review",
        status: "failed",
        failedStep: "review",
        score: null,
        findings: [],
        resolved: [],
        outcome: nothing,
        usage: null,
      },
    ]);
  });

  it("should say that the answer couldn't be saved", async ({ driver }) => {
    // ARRANGE
    const memory = { organization: "a".repeat(12_001), repository: "", contributor: "" };
    const pull = driver.createPull({ labeledBy: driver.admin, author: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull, answer: { memory } });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toMatchObject([{ status: "failed", failedStep: "send" }]);
  });

  it("should have no author when a bot opened the PR", async ({ driver }) => {
    // ARRANGE
    const bot = driver.createPerson({ login: "renovate[bot]", kind: "Bot" });
    const pull = driver.createPull({ labeledBy: driver.admin, author: bot });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toMatchObject([{ author: null }]);
  });
});
