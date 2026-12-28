import { describe, expect } from "vitest";
import { generateUsageTestModel } from "../glossary.ts";
import { it, type TestDriver } from "../test-driver.ts";

const HOUR = 60 * 60 * 1000;

describe("people", () => {
  it("should show how long people wait for the first review", async ({ driver }) => {
    // ARRANGE
    const waits = [1, 2, 6];

    for (const [index, hours] of waits.entries()) {
      const pull = { number: index + 1, openedAt: toTime(20) };
      driver.createMetrics({ ...pull, run: `${index}-1`, finishedAt: toTime(20 - hours) });
      driver.createMetrics({ ...pull, run: `${index}-2`, finishedAt: toTime(1) });
    }

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPage()).toContain("Time to the first review 2.0 hours");
    expect(driver.readPage()).toContain("Half of 3 pull requests took longer.");
  });

  it("should not measure a PR whose first review was before this period", async ({ driver }) => {
    // ARRANGE
    const openedAt = toTime(24 * 20);
    driver.createMetrics({ run: "1-1", openedAt, finishedAt: toTime(24 * 19) });
    driver.createMetrics({ run: "2-1", openedAt, finishedAt: toTime(1) });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPage()).toContain("Nothing measured yet.");
  });

  it("should count a rejection as the first score", async ({ driver }) => {
    // ARRANGE
    const openedAt = toTime(73);
    const rejected = { mode: "rejected", status: "rejected", score: 1, usage: null };
    driver.createMetrics({ ...rejected, run: "1-1", openedAt, finishedAt: toTime(72) });
    driver.createMetrics({ run: "2-1", openedAt, finishedAt: toTime(1) });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPage()).toContain("Time to the first review 1.0 hours");
  });

  it("should not talk about half of a single PR", async ({ driver }) => {
    // ARRANGE
    driver.createMetrics({ openedAt: toTime(3), finishedAt: toTime(1) });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPage()).toContain("Time to the first review 2.0 hours");
    expect(driver.readPage()).not.toContain("Half of");
  });

  it("should count only the chosen repository and period", async ({ driver }) => {
    // ARRANGE
    const failed = { status: "failed", failedStep: "send" } as const;
    const pull = { ...failed, author: "dana", trigger: "review" };
    const recent = { ...pull, openedAt: toTime(3), finishedAt: toTime(1) };
    const old = { ...pull, openedAt: toTime(24 * 20), finishedAt: toTime(24 * 19) };
    driver.createMetrics({ ...recent, repository: "acme/shop", number: 1, run: "1-1" });
    driver.createMetrics({ ...recent, repository: "acme/api", number: 2, run: "2-1" });
    driver.createMetrics({ ...old, repository: "acme/shop", number: 3, run: "3-1" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people?repository=acme/shop&days=7" });

    // ASSERT
    expect(driver.readPage()).toContain("What started a run A label or a push 1 Runs");
    expect(driver.readPage()).toContain("Runs that failed While sending the result 1 Everyone");

    expect(driver.readPageTable("People").slice(1)).toEqual([
      ["dana", "1", "1", "0", "$1.50", "0"],
    ]);
  });

  it("should count what started runs, and what failed", async ({ driver }) => {
    // ARRANGE
    const finishedAt = toTime(1);
    const failed = { status: "failed", score: null, finishedAt };
    driver.createMetrics({ run: "1-1", trigger: "review", finishedAt });
    driver.createMetrics({ run: "2-1", trigger: "review", ...failed, failedStep: "send" });
    driver.createMetrics({ run: "3-1", trigger: "again", ...failed, failedStep: "review" });
    driver.createMetrics({ run: "4-1", ...failed });
    driver.createMetrics({ run: "5-1", ...failed });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPage()).toContain(
      "What started a run A label or a push 2 The button 1 Unknown 2",
    );

    expect(driver.readPage()).toContain(
      "Runs that failed While sending the result 1 During the review 1 Unknown 2",
    );
  });

  it("should show an admin everyone, but not bots", async ({ driver }) => {
    // ARRANGE
    createRuns(driver);

    // ACT
    await driver.openPage({ person: driver.admin, path: "/people" });

    // ASSERT
    expect(driver.readPageTable("People")).toEqual([
      ["Person", "PRs", "Reviews", "Findings", "Cost", "Runs started"],
      ["dana", "1", "2", "0", "$3.00", "0"],
      ["sam", "1", "1", "0", "$1.50", "1"],
    ]);
  });

  it("should show anyone else only themselves", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "sam" });
    driver.createApproval(person);
    driver.setAccess({ person, repository: "acme/shop", access: "write" });
    createRuns(driver);

    // ACT
    await driver.openPage({ person, path: "/people" });

    // ASSERT
    expect(driver.readPageTable("People").slice(1)).toEqual([["sam", "1", "1", "0", "–", "1"]]);
    expect(driver.readPage()).not.toContain("dana");
  });

  it("should not show a part of the cost as all of it", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "sam" });
    driver.createApproval(person);
    driver.setAccess({ person, repository: "acme/shop", access: "admin" });
    driver.setAccess({ person, repository: "acme/api", access: "write" });
    const shared = { finishedAt: toTime(1), author: "sam" };
    driver.createMetrics({ ...shared, repository: "acme/shop", number: 1, run: "1-1" });
    driver.createMetrics({ ...shared, repository: "acme/api", number: 2, run: "2-1" });

    // ACT
    await driver.openPage({ person, path: "/people" });

    // ASSERT
    expect(driver.readPageTable("People").slice(1)).toEqual([["sam", "2", "2", "0", "–", "0"]]);
  });
});

function createRuns(driver: TestDriver) {
  const shared = { finishedAt: toTime(1), usage: generateUsageTestModel({ cost: 1.5 }) };
  const bot = driver.reviewer.login;
  driver.createMetrics({ ...shared, run: "1-1", number: 1, author: "dana", startedBy: bot });
  driver.createMetrics({ ...shared, run: "2-1", number: 1, author: "dana", startedBy: "sam" });
  driver.createMetrics({ ...shared, run: "3-1", number: 2, author: "sam", startedBy: bot });
}

function toTime(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * HOUR).toISOString();
}
