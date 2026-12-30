import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { type AccessTestModel, generateFindingTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

const tooBig = [
  { filename: "src/shoe.ts", additions: 400, deletions: 101, status: "modified" },
  { filename: "test/shoe.spec.ts", additions: 900, deletions: 0, status: "added" },
];

const mostlyDeleted = [
  { filename: "src/shoe.ts", additions: 400, deletions: 100, status: "modified" },
  { filename: "src/boot.ts", additions: 0, deletions: 900, status: "removed" },
];

describe("start of a review", () => {
  it("should show on the PR that it is reviewing", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.startRun({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(comment).toMatchObject({ title: "Reviewing", picture: "reading", button: null });
    expect(comment?.text).toContain("This takes a few minutes.");

    expect(status).toEqual({
      sha: "abc",
      name: app.name,
      state: "pending",
      description: "Reviewing",
    });
  });

  it("should ask for write access to the code", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs).toMatchObject({ "code-access": "write" });
  });

  it("should only read the code with two apps", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs).toMatchObject({ "code-access": "read" });
  });

  it("should not say that it is reviewing with an unknown choice of apps", async ({ driver }) => {
    // ARRANGE
    driver.writeApps("splitt");
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const { isStarted } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(isStarted).toBe(false);
    expect(driver.findStatus({ pull })).toBeUndefined();
  });

  it("should draw the words of a running review next to the ring", async ({ driver }) => {
    // ARRANGE
    driver.setLook("rings");
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.startRun({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });

    // ASSERT
    const words = "Reviewing · This takes a few minutes";
    expect(comment).toMatchObject({ title: words, picture: "reading", button: null });
    expect(driver.readRing("reading")).toEqual([words, words]);
  });

  it("should keep the last score and summary while it reviews a push", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull, findings: [generateFindingTestModel()] });

    // ACT
    await driver.startRun({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });

    // ASSERT
    expect(comment?.title).toBe("Reviewing");
    expect(comment?.text).toContain("The last score was 3/5.");
    expect(comment?.text).toContain("Sells shoes in the shop.");
    expect(driver.listComments({ pull })).toHaveLength(1);
  });

  it("should review a PR that the reviewer labeled, because someone tagged it", async ({
    driver,
  }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.reviewer });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(status).toMatchObject({ state: "success", description: "5/5" });
  });

  it.for<{ access: AccessTestModel; isApproved: boolean; mode: string }>([
    { access: "write", isApproved: true, mode: "review" },
    { access: "admin", isApproved: true, mode: "review" },
    { access: "triage", isApproved: true, mode: "skip" },
    { access: "admin", isApproved: false, mode: "skip" },
  ])("should $mode with $access access, approved: $isApproved", async (example, { driver }) => {
    // ARRANGE
    const { access, isApproved, mode } = example;
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: "acme/shop", access });
    const pull = driver.createPull({ labeledBy: person });

    if (isApproved) {
      driver.createApproval(person);
    }

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe(mode);
  });

  it.for([
    { access: "write", role: "viewer", mode: "skip" },
    { access: "read", role: "developer", mode: "review" },
    { access: "none", role: "manager", mode: "skip" },
  ] as const)(
    "should $mode when an admin made someone with $access access a $role",
    async ({ access, role, mode }, { driver }) => {
      // ARRANGE
      const person = driver.createPerson({ login: "dana" });
      driver.setAccess({ person, repository: "acme/shop", access });
      driver.createApproval({ ...person, repositoryRoles: { "acme/shop": role } });
      const pull = driver.createPull({ labeledBy: person });

      // ACT
      const { outputs } = await driver.startRun({ trigger: "review", pull });

      // ASSERT
      expect(outputs.mode).toBe(mode);
    },
  );

  it("should skip a PR when whoever labeled it has no account anymore", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: "acme/shop", access: "admin" });
    driver.createApproval(person);
    const pull = driver.createPull({ labeledBy: person });
    driver.deletePerson(person);

    // ACT
    const { outputs, isStarted } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(isStarted).toBe(true);
    expect(outputs.mode).toBe("skip");
  });

  it("should leave a PR alone that a stranger labeled", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ labeledBy: stranger });

    // ACT
    const { conclusion } = await driver.runWorkflow({ trigger: "review", pull });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(conclusion).toBe("success");
    expect(driver.listComments({ pull })).toEqual([]);
    expect(driver.listStatuses({ pull })).toEqual([]);
    expect(metrics).toEqual([]);
  });

  it("should reject a PR with too much code, without counting its tests", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin, files: tooBig });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(comment?.title).toBe("Needs a rethink · 1/5");
    expect(comment?.text).toContain("This PR is too big to review. It changes 501 lines of code");

    expect(status).toMatchObject({
      state: "failure",
      description: "1/5: too big (501 lines of code)",
    });
  });

  it.for([
    {
      name: "tests over their own limit",
      changes: { maxTestLines: 800 },
      note: "It changes 900 lines of tests, and the limit is 800.",
    },
    {
      name: "tests that the repository counts as code",
      changes: { testFiles: [] },
      note: "It changes 1401 lines of code, and the limit is 500.",
    },
  ])("should reject $name", async ({ changes, note }, { driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin, files: tooBig });
    const maxCodeLines = "testFiles" in changes ? 500 : 1000;
    driver.setSettings({ repository: pull.repository, changes: { maxCodeLines, ...changes } });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });

    // ASSERT
    expect(comment?.title).toBe("Needs a rethink · 1/5");
    expect(comment?.text).toContain(note);
  });

  it.for([
    "src/",
    "src",
    "/src",
    "src/shop",
    "/src/shop/",
    "src/*",
    "src/**",
    "src/**/*.ts",
    "shoe.ts",
    "sho?.ts",
    "*.[jt]s",
    "[!a-r]hoe.ts",
  ])(
    "should not count the files in %s when the settings leave it out",
    async (pattern, { driver }) => {
      // ARRANGE
      const file = { filename: "src/shop/shoe.ts", additions: 501, deletions: 0, status: "added" };
      const pull = driver.createPull({ labeledBy: driver.admin, files: [file] });
      const changes = { uncountedFiles: [pattern] };
      driver.setSettings({ repository: pull.repository, changes });

      // ACT
      const { outputs } = await driver.startRun({ trigger: "review", pull });

      // ASSERT
      expect(outputs.mode).toBe("review");
    },
  );

  it("should count code with lock in its name", async ({ driver }) => {
    // ARRANGE
    const filename = "src/door-lock.service.ts";
    const file = { filename, additions: 501, deletions: 0, status: "added" };
    const pull = driver.createPull({ labeledBy: driver.admin, files: [file] });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe("rejected");
  });

  it("should not count deleted and uncounted files as tests", async ({ driver }) => {
    // ARRANGE
    const files = [
      { filename: "test/shoe.ts", additions: 100, deletions: 0, status: "added" },
      { filename: "test/boot.ts", additions: 0, deletions: 900, status: "removed" },
      { filename: "test/__snapshots__/shoe.ts", additions: 900, deletions: 0, status: "added" },
    ];

    const pull = driver.createPull({ labeledBy: driver.admin, files });
    driver.setSettings({ repository: pull.repository, changes: { maxTestLines: 100 } });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe("review");
  });

  it.for(["-linguist-generated", "linguist-generated=false"])(
    "should count a generated file again after a later line with %s",
    async (mark, { driver }) => {
      // ARRANGE
      const pull = driver.createPull({ labeledBy: driver.admin, files: tooBig });
      const text = `*.[jt]s linguist-generated\nsrc/** ${mark}\n`;
      driver.addFile({ repository: pull.repository, path: ".gitattributes", text });

      // ACT
      const { outputs } = await driver.startRun({ trigger: "review", pull });

      // ASSERT
      expect(outputs.mode).toBe("rejected");
    },
  );

  it("should not count the files that the repository marks as generated", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin, files: tooBig });

    driver.addFile({
      repository: pull.repository,
      path: ".gitattributes",
      text: "* text=auto\nsrc/*.[jt]s linguist-generated=true\n",
    });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe("review");
  });

  it.for([
    "shop",
    "/shoe.ts",
    "src/sho",
    "test/",
    "[!s]hoe.ts",
    "src[!a]shoe.ts",
    "[z-a]hoe.ts",
    "\\*.ts",
  ])("should count a file that %s doesn't name", async (pattern, { driver }) => {
    // ARRANGE
    const files = [{ filename: "src/shoe.ts", additions: 501, deletions: 0, status: "added" }];
    const pull = driver.createPull({ labeledBy: driver.admin, files });
    const changes = { uncountedFiles: [pattern] };
    driver.setSettings({ repository: pull.repository, changes });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe("rejected");
  });

  it.for(["test/shoe.ts", "src/__tests__/shoe.ts", "docs/shoe.ts", "src/generated/shoe.ts"])(
    "should not count %s as code at first",
    async (filename, { driver }) => {
      // ARRANGE
      const files = [{ filename, additions: 900, deletions: 0, status: "added" }];
      const pull = driver.createPull({ labeledBy: driver.admin, files });

      // ACT
      const { outputs } = await driver.startRun({ trigger: "review", pull });

      // ASSERT
      expect(outputs.mode).toBe("review");
    },
  );

  it("should not count the files that a PR deletes", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin, files: mostlyDeleted });

    // ACT
    const { outputs } = await driver.startRun({ trigger: "review", pull });

    // ASSERT
    expect(outputs.mode).toBe("review");
  });

  it("should review a PR first when it gets a comment before that", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "reply", pull });
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toMatchObject([{ mode: "review", status: "done" }]);
  });

  it("should answer a comment on a PR that is too big for another review", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull });
    pull.files = tooBig;

    // ACT
    await driver.runWorkflow({
      trigger: "reply",
      pull,
      commentedAt: "2999-01-01T00:00:00Z",
      answer: { answer: "It runs on 17." },
    });

    const comment = driver.listComments({ pull }).at(-1);

    // ASSERT
    expect(comment?.text).toBe("It runs on 17.");
  });
});

describe("pause", () => {
  it("should come after too many reviews, and count the pushes it leaves out", async ({
    driver,
  }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxReviews: 2 } });
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull });
    await driver.reviewPull({ pull, findings: [generateFindingTestModel()] });
    await driver.runWorkflow({ trigger: "review", pull });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(status).toMatchObject({ state: "pending", description: "Paused after 2 reviews" });
    expect(comment?.title).toBe("Needs a fix · 3/5");

    expect(comment?.text).toContain(
      "I stopped after 2 reviews. The last 2 pushes aren't reviewed.",
    );

    expect(comment?.button).toEqual({
      label: "Continue",
      address: `${app.site}/again/acme/shop/7`,
    });
  });

  it("should end for as many reviews again once someone presses the button", async ({ driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxReviews: 2 } });
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull });
    await driver.reviewPull({ pull });
    await driver.runWorkflow({ trigger: "review", pull });

    // ACT
    await driver.runWorkflow({ trigger: "again", pull });
    await driver.runWorkflow({ trigger: "review", pull });
    const afterTwoMore = driver.findStatus({ pull });
    await driver.runWorkflow({ trigger: "review", pull });
    const afterThree = driver.findStatus({ pull });

    // ASSERT
    expect(afterTwoMore).toMatchObject({ state: "success", description: "5/5" });
    expect(afterThree).toMatchObject({ state: "pending", description: "Paused after 4 reviews" });
  });

  it("should go on after an answer", async ({ driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxReviews: 1 } });
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull });
    await driver.runWorkflow({ trigger: "review", pull });

    // ACT
    await driver.runWorkflow({
      trigger: "reply",
      pull,
      commentedAt: "2999-01-01T00:00:00Z",
      answer: { answer: "Yes." },
    });

    const status = driver.findStatus({ pull });

    // ASSERT
    expect(status).toMatchObject({ state: "pending", description: "Paused after 1 reviews" });
  });
});
