import { beforeEach, describe, expect } from "vitest";
import type { PullTestModel } from "../glossary.ts";
import { it, type TestDriver, toDay } from "../test-driver.ts";

const changes: { name: string; change: Partial<PullTestModel> }[] = [
  { name: "was closed", change: { isClosed: true } },
  { name: "became a draft", change: { isDraft: true } },
  { name: "goes into another branch", change: { into: "old" } },
];

describe("run for a guest", () => {
  beforeEach<{ driver: TestDriver }>(({ driver }) => driver.turnOnGuests());

  it("should review the PR in the way of every fork", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs).toMatchObject({ mode: "review", "is-fork": "true", people: "nobody yet" });
  });

  it("should review a commit once", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);
    await driver.runWorkflow({ trigger: "review", pull, startedBy: "gina" });

    // ACT
    const again = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });
    pull.sha = "def";
    const newer = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(again.outputs.mode).toBe("skip");
    expect(newer.outputs.mode).toBe("review");
  });

  it("should review the same commit when an admin runs it again", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);
    const run = { trigger: "review", pull, startedBy: "gina" };
    await driver.runWorkflow({ ...run, isBroken: true });

    // ACT
    const { outputs } = await driver.startRun({ ...run, attempt: 2 });

    // ASSERT
    expect(outputs.mode).toBe("review");
  });

  it("should review the newest commit after it waited for more pushes", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);
    driver.changePullDuringRun({ pull, change: { sha: "def" } });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs).toMatchObject({ mode: "review", "head-sha": "def" });
  });

  it("should review a PR that is ready again after the wait", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true, isDraft: true });
    driver.changePullDuringRun({ pull, change: { isDraft: false } });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("review");
  });

  it.for(changes)("should skip a PR that $name in the meantime", async ({ change }, { driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);
    driver.changePullDuringRun({ pull, change });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("skip");
  });

  it("should skip someone who isn't on the list anymore", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);
    driver.setGuests({ people: [] });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("skip");
  });

  it("should skip someone whose last day is over", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina", lastDay: toDay({ daysFromNow: -1 }) });
    const pull = driver.createPull({ author, isFork: true });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("skip");
  });

  it("should follow the rules of the label when the PR has it", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const byAdmin = driver.createPull({ author, isFork: true, labeledBy: driver.admin });
    const byGuest = driver.createPull({ number: 8, author, isFork: true, labeledBy: author });
    const run = { trigger: "review", startedBy: "gina" };

    // ACT
    const ofAdmin = await driver.startRun({ ...run, pull: byAdmin });
    const ofGuest = await driver.startRun({ ...run, pull: byGuest });

    // ASSERT
    expect(ofAdmin.outputs.mode).toBe("review");
    expect(ofGuest.outputs.mode).toBe("skip");
    expect(driver.listLabels({ pull: byAdmin })).toEqual([]);
  });

  it("should skip a run that someone else started without a label", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "stranger" });

    // ASSERT
    expect(outputs.mode).toBe("skip");
  });

  it("should reject a PR that is too big", async ({ driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxCodeLines: 1 } });
    const pull = createGuestPull(driver);

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("rejected");
  });
});

describe("run without guests in app.json", () => {
  it("should skip the PR", async ({ driver }) => {
    // ARRANGE
    const pull = createGuestPull(driver);

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull, startedBy: "gina" });

    // ASSERT
    expect(outputs.mode).toBe("skip");
  });
});

function createGuestPull(driver: TestDriver): PullTestModel {
  const author = driver.createGuest({ login: "gina" });
  return driver.createPull({ author, isFork: true });
}
