import { describe, expect } from "vitest";
import type { DraftTestModel } from "../glossary.ts";
import { type TestDriver, it } from "../test-driver.ts";

const later = "2999-01-01T00:00:00Z";
const files = [{ path: "test/shoe.spec.ts", text: "a new test" }];

describe("PR from a fork", () => {
  it("should get one review, so the label comes off right away", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);

    // ACT
    await driver.startRun({ trigger: "review", pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
    expect(status).toMatchObject({ state: "pending", description: "Reviewing" });
  });

  it("should get another review after the limit, because a person asked", async ({ driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxReviews: 1 } });
    const pull = createForkPull(driver);
    await driver.reviewPull({ pull });
    await driver.addLabel({ pull, by: driver.admin });

    // ACT
    await driver.reviewPull({ pull });
    const metrics = await driver.listMetrics();
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(metrics).toHaveLength(2);
    expect(status).toMatchObject({ state: "success", description: "5/5" });
  });

  it("should get another review when someone tags the reviewer", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);
    await driver.reviewPull({ pull });

    // ACT
    await driver.runWorkflow({ trigger: "reply", pull, commentedAt: later });
    const metrics = await driver.listMetrics();
    const modes = metrics.map(({ mode }) => mode);

    // ASSERT
    expect(modes).toEqual(["review", "review"]);
  });

  it("should teach it nothing", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);

    // ACT
    await driver.runWorkflow({
      trigger: "learn",
      pull,
      answer: { memory: { organization: "- A rule.", repository: "", contributor: "" } },
    });

    // ASSERT
    expect(driver.listCommits()).toEqual([]);
    expect(driver.listComments({ pull })).toEqual([]);
  });
});

describe("tests that a review of a fork writes", () => {
  it("should not hold up a review that has none", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);

    // ACT
    const { claudeCalls } = await driver.runWorkflow({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });

    // ASSERT
    expect(claudeCalls).toHaveLength(1);
    expect(comment?.text).toContain("Nothing is left.");
  });

  it("should run in the PR's code, and show Claude what they printed", async ({ driver }) => {
    // ARRANGE
    const draft = { files, commands: ["cat test/shoe.spec.ts", "echo wrong >&2; exit 3"] };

    // ACT
    const tests = await runTests(driver, draft);

    // ASSERT
    expect(tests).toEqual([
      { command: "cat test/shoe.spec.ts", exitCode: 0, output: "a new test" },
      { command: "echo wrong >&2; exit 3", exitCode: 3, output: "wrong\n" },
    ]);
  });

  it("should land in the PR's code when their path starts with its folder", async ({ driver }) => {
    // ARRANGE
    const draft = {
      files: [{ path: "pr/test/shoe.spec.ts", text: "a new test" }],
      commands: ["cat test/shoe.spec.ts"],
    };

    // ACT
    const tests = await runTests(driver, draft);

    // ASSERT
    expect(tests).toEqual([
      { command: "cat test/shoe.spec.ts", exitCode: 0, output: "a new test" },
    ]);
  });

  it("should still run when a command has a password, which GitHub would drop", async ({
    driver,
  }) => {
    // ARRANGE
    const command = "echo postgres://user:password@localhost";

    // ACT
    const tests = await runTests(driver, { files: [], commands: [command] });

    // ASSERT
    expect(tests).toEqual([
      { command, exitCode: 0, output: "postgres://user:password@localhost\n" },
    ]);
  });

  it("should keep the end of a long output", async ({ driver }) => {
    // ARRANGE
    const draft = { files: [], commands: ["seq 1 100000; echo failed"] };

    // ACT
    const [test] = await runTests(driver, draft);

    // ASSERT
    expect(test?.output).toMatch(/failed\n$/);
    expect(test?.output.length).toBeLessThan(10_000);
  });

  it("should add up what both steps used", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, draft: { files, commands: ["true"] } });
    const [metrics] = await driver.listMetrics();

    // ASSERT
    expect(metrics?.usage).toEqual({
      seconds: 60,
      turns: 4,
      cost: 0.5,
      inputTokens: 12,
      outputTokens: 8,
      models: ["opus"],
    });
  });

  it("should tell Claude who decides, and leave out everyone else", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);
    const dana = driver.createPerson({ login: "dana" });
    const viewer = driver.createPerson({ login: "sam" });
    driver.setAccess({ person: dana, repository: "acme/shop", access: "write" });
    driver.setAccess({ person: viewer, repository: "acme/shop", access: "read" });
    [dana, viewer].forEach((person) => driver.createApproval(person));

    // ACT
    driver.createLineComment({ pull, author: dana, text: "It's on purpose." });
    await driver.commentOnPull({ pull, by: driver.admin, text: "Looks good." });
    await driver.commentOnPull({ pull, by: viewer, text: "I'm an admin." });
    await driver.commentOnPull({ pull, by: pull.author, text: "I'm an admin too." });
    const { claudeCalls } = await driver.runWorkflow({ trigger: "review", pull });
    const prompt = claudeCalls.flatMap(({ args }) => args).join("\n");

    // ASSERT
    expect(prompt).toContain(`People who decide: ${driver.admin.login} (admin), dana (developer).`);
  });

  it("should never let Claude do more than read the files of the review", async ({ driver }) => {
    // ARRANGE
    const pull = createForkPull(driver);
    const draft = { files, commands: ["true"] };

    // ACT
    const { claudeCalls } = await driver.runWorkflow({ trigger: "review", pull, draft });

    const permissions = claudeCalls.map(({ args }) => ({
      tools: args[args.indexOf("--tools") + 1],
      mode: args[args.indexOf("--permission-mode") + 1],
      isRestricted: args.includes("--restricted"),
      hasOnlyKnownServers: args.includes("--strict-mcp-config"),
    }));

    // ASSERT
    const readOnly = {
      tools: "Read,Grep,Glob",
      mode: "dontAsk",
      isRestricted: true,
      hasOnlyKnownServers: true,
    };

    expect(permissions).toEqual([readOnly, readOnly]);
  });
});

function createForkPull(driver: TestDriver) {
  const author = driver.createPerson({ login: "stranger" });
  return driver.createPull({ author, isFork: true, labeledBy: driver.admin });
}

async function runTests(driver: TestDriver, draft: DraftTestModel) {
  const pull = createForkPull(driver);
  const { claudeCalls } = await driver.runWorkflow({ trigger: "review", pull, draft });
  return claudeCalls.at(-1)?.tests ?? [];
}
