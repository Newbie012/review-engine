import { describe, expect } from "vitest";
import type { AccessTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

const nothing = { organization: "", repository: "", contributor: "" };
const rule = "- A rule (#7).";
const everything = { organization: rule, repository: rule, contributor: rule };

describe("learning from a merged PR", () => {
  it("should leave no trace on the PR", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin, isMerged: true });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toMatchObject([{ mode: "learn", status: "done" }]);
    expect(driver.listComments({ pull })).toEqual([]);
    expect(driver.listStatuses({ pull })).toEqual([]);
  });

  it.for([
    { part: "organization", about: "organization" },
    { part: "repository", about: "acme/shop" },
    { part: "contributor", about: "contributors/stranger" },
  ])("should save what it learned about the $part", async ({ part, about }, { driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ author, labeledBy: driver.admin });
    driver.createLineComment({ pull, author: driver.admin, text: "Do it like this." });

    // ACT
    await driver.runWorkflow({
      trigger: "learn",
      pull,
      answer: { memory: { ...nothing, [part]: rule } },
    });

    const { memories } = await driver.readDashboardAsAdmin();
    const [commit] = driver.listCommits();

    // ASSERT
    expect(memories).toMatchObject({ [about]: { text: rule } });
    expect(Object.keys(memories)).toEqual([about]);
    expect(commit?.message).toBe("Learn from acme/shop#7");
  });

  it("should replace the rules from before", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- An old rule.\n" });
    const pull = driver.createPull({ author: driver.admin, labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({
      trigger: "learn",
      pull,
      answer: { memory: { ...nothing, repository: rule } },
    });

    const text = await driver.findMemory({ about: "acme/shop" });

    // ASSERT
    expect(text).toBe(rule);
  });

  it("should learn again when an admin changed the memory in the meantime", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- An old rule.\n" });
    const pull = driver.createPull({ author: driver.admin, labeledBy: driver.admin });
    const run = await driver.startRun({ trigger: "learn", pull });
    driver.createMemory({ about: "acme/shop", text: "- By an admin.\n" });

    // ACT
    const { conclusion } = await driver.finishRun({
      run,
      answer: { memory: { ...nothing, repository: rule } },
    });

    const text = await driver.findMemory({ about: "acme/shop" });

    // ASSERT
    expect(conclusion).toBe("success");

    expect(text).toBe("- By an admin.\n");

    expect(driver.listRuns()).toMatchObject([
      { trigger: "learn", pull: { repository: "acme/shop", number: 7 }, earlierTries: 1 },
    ]);
  });

  it("should learn from two PRs that were merged at once", async ({ driver }) => {
    // ARRANGE
    const first = driver.createPull({ number: 7, author: driver.admin, labeledBy: driver.admin });
    const second = driver.createPull({ number: 8, author: driver.admin, labeledBy: driver.admin });
    const firstRun = await driver.startRun({ trigger: "learn", pull: first });
    const secondRun = await driver.startRun({ trigger: "learn", pull: second, startedBy: "dana" });
    const firstAnswer = { memory: { ...nothing, repository: "- One (#7)." } };
    const secondAnswer = { memory: { ...nothing, repository: "- Two (#8)." } };
    const bothRules = { memory: { ...nothing, repository: "- One (#7).\n- Two (#8)." } };

    // ACT
    await driver.finishRun({ run: firstRun, answer: firstAnswer });
    await driver.finishRun({ run: secondRun, answer: secondAnswer });
    const text = await driver.findMemory({ about: "acme/shop" });
    await driver.runNextWorkflow({ answer: bothRules });
    const textAfterwards = await driver.findMemory({ about: "acme/shop" });

    // ASSERT
    expect(text).toBe("- One (#7).");
    expect(textAfterwards).toBe("- One (#7).\n- Two (#8).");
    expect(driver.listRuns()).toMatchObject([{ startedBy: "dana", status: "completed" }]);
  });

  it("should count what became of the findings once", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- An old rule.\n" });
    const pull = driver.createPull({ author: driver.admin, labeledBy: driver.admin });
    const run = await driver.startRun({ trigger: "learn", pull });
    driver.createMemory({ about: "acme/shop", text: "- By an admin.\n" });
    const outcome = { fixed: 4, declined: 1, missed: 2 };
    const answer = { memory: { ...nothing, repository: rule }, outcome };

    // ACT
    await driver.finishRun({ run, answer });
    await driver.runNextWorkflow({ answer });
    const metrics = await driver.listMetrics();
    const counted = metrics.filter((run) => run.outcome.fixed > 0);

    // ASSERT
    expect(metrics).toHaveLength(2);
    expect(counted).toMatchObject([{ outcome }]);
  });

  it("should try a fifth time", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- An old rule.\n" });
    const pull = driver.createPull({ author: driver.admin, labeledBy: driver.admin });
    const run = await driver.startRun({ trigger: "learn", pull, earlierTries: 3 });
    driver.createMemory({ about: "acme/shop", text: "- By an admin.\n" });

    // ACT
    await driver.finishRun({ run, answer: { memory: { ...nothing, repository: rule } } });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ earlierTries: 4 }]);
  });

  it("should give up after the memory changed during five tries", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- An old rule.\n" });
    const pull = driver.createPull({ author: driver.admin, labeledBy: driver.admin });
    const run = await driver.startRun({ trigger: "learn", pull, earlierTries: 4 });
    driver.createMemory({ about: "acme/shop", text: "- By an admin.\n" });

    // ACT
    const { conclusion } = await driver.finishRun({
      run,
      answer: { memory: { ...nothing, repository: rule } },
    });

    // ASSERT
    expect(conclusion).toBe("failure");
    expect(driver.listRuns()).toEqual([]);
  });

  it("should learn nothing about people when the app doesn't remember them", async ({ driver }) => {
    // ARRANGE
    driver.disablePeopleMemory();
    const author = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ author, labeledBy: driver.admin });
    driver.createLineComment({ pull, author: driver.admin, text: "Do it like this." });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull, answer: { memory: everything } });
    const { memories } = await driver.readDashboardAsAdmin();

    // ASSERT
    expect(Object.keys(memories).sort()).toEqual(["acme/shop", "organization"]);
  });

  it("should learn nothing about a bot", async ({ driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "updates[bot]", kind: "Bot" });
    const pull = driver.createPull({ author, labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({
      trigger: "learn",
      pull,
      answer: { memory: { ...nothing, contributor: rule } },
    });

    const { memories } = await driver.readDashboardAsAdmin();

    // ASSERT
    expect(memories).toEqual({});
  });

  it("should learn everything from a PR that an admin opened", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ author: admin, labeledBy: admin });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull, answer: { memory: everything } });
    const { memories } = await driver.readDashboardAsAdmin();

    // ASSERT
    expect(Object.keys(memories).sort()).toEqual([
      "acme/shop",
      `contributors/${admin.login}`,
      "organization",
    ]);
  });

  it("should learn nothing when an admin only added the label", async ({ driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ author, labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "learn", pull, answer: { memory: everything } });
    const { memories } = await driver.readDashboardAsAdmin();
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(memories).toEqual({});
    expect(metrics).toMatchObject([{ mode: "learn", status: "done" }]);
  });

  it.for<{ access: AccessTestModel; isApproved: boolean; learned: string[] }>([
    { access: "admin", isApproved: true, learned: ["acme/shop"] },
    { access: "maintain", isApproved: true, learned: ["acme/shop"] },
    { access: "write", isApproved: true, learned: [] },
    { access: "admin", isApproved: false, learned: [] },
  ])(
    "should learn $learned from a comment with $access access, approved: $isApproved",
    async ({ access, isApproved, learned }, { driver }) => {
      // ARRANGE
      const author = driver.createPerson({ login: "stranger" });
      const person = driver.createPerson({ login: "dana" });
      driver.setAccess({ person, repository: "acme/shop", access });
      const pull = driver.createPull({ author, labeledBy: driver.admin });
      driver.createLineComment({ pull, author: person, text: "Remember this everywhere." });

      if (isApproved) {
        driver.createApproval(person);
      }

      // ACT
      await driver.runWorkflow({ trigger: "learn", pull, answer: { memory: everything } });
      const { memories } = await driver.readDashboardAsAdmin();

      // ASSERT
      expect(Object.keys(memories)).toEqual(learned);
    },
  );
});
