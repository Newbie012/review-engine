import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import type { AccessTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

const tag = `@${app.name.toUpperCase()} please look`;

type Opening = {
  access: AccessTestModel;
  isOptedIn: boolean;
  isFork: boolean;
  every: boolean;
  isReviewed: boolean;
};

const accesses: { access: AccessTestModel; isDeveloper: boolean }[] = [
  { access: "none", isDeveloper: false },
  { access: "read", isDeveloper: false },
  { access: "triage", isDeveloper: false },
  { access: "write", isDeveloper: true },
  { access: "maintain", isDeveloper: true },
  { access: "admin", isDeveloper: true },
];

const pullName = { repository: "acme/shop", number: 7 };

describe("start of a run", () => {
  it.for([
    { name: "a PR", isFork: false },
    { name: "a PR from a fork", isFork: true },
  ])("should review $name once an admin adds the label", async ({ isFork }, { driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ author, isFork });

    // ACT
    await driver.addLabel({ pull, by: driver.admin });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: pullName }]);
  });

  it("should review a push to a PR that has the label, whoever pushed", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.pushToPull({ pull, by: stranger });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: pullName }]);
  });

  it("should answer a comment that tags the reviewer", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    const comment = await driver.commentOnPull({ pull, by: admin, text: tag });

    // ASSERT
    expect(comment.reactions).toEqual(["eyes"]);

    expect(driver.listRuns()).toMatchObject([
      { trigger: "reply", pull: pullName, commentedAt: comment.createdAt, startedBy: admin.login },
    ]);
  });

  it("should answer a reply to its own finding", async ({ driver }) => {
    // ARRANGE
    const { admin, reviewer } = driver;
    const pull = driver.createPull({ labeledBy: admin });
    const finding = driver.createLineComment({ pull, author: reviewer, text: "A bug." });

    // ACT
    const reply = await driver.replyToComment({ pull, by: admin, text: "Not a bug.", to: finding });

    // ASSERT
    expect(reply.reactions).toEqual(["eyes"]);

    expect(driver.listRuns()).toMatchObject([
      { trigger: "reply", pull: pullName, commentedAt: reply.createdAt },
    ]);
  });

  it("should learn from a merged PR", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    await driver.mergePull({ pull, by: admin });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ trigger: "learn", pull: pullName }]);
  });

  it("should ignore a push to a PR without the label", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();

    // ACT
    await driver.pushToPull({ pull, by: driver.admin });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore another label on a PR that already has its own", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    await driver.addLabel({ pull, by: admin, label: "bug" });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore a push to a PR from a fork, even before its label is gone", async ({
    driver,
  }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ author, isFork: true, labeledBy: driver.admin });

    // ACT
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore a PR that is closed without a merge", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    await driver.closePull({ pull, by: admin });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore a stranger who tags the reviewer", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const comment = await driver.commentOnPull({ pull, by: stranger, text: tag });

    // ASSERT
    expect(comment.reactions).toEqual([]);
    expect(driver.listRuns()).toEqual([]);
  });

  it.for(accesses)("should answer $access access: $isDeveloper", async (example, { driver }) => {
    // ARRANGE
    const { access, isDeveloper } = example;
    const pull = driver.createPull({ labeledBy: driver.admin });
    const finding = driver.createLineComment({ pull, author: driver.reviewer, text: "A bug." });
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: "acme/shop", access });
    driver.createApproval(person);

    // ACT
    const comment = await driver.commentOnPull({ pull, by: person, text: tag });
    const reply = await driver.replyToComment({ pull, by: person, text: "No.", to: finding });
    const reactions = [...comment.reactions, ...reply.reactions];
    const triggers = driver.listRuns().map(({ trigger }) => trigger);

    // ASSERT
    expect(reactions).toEqual(isDeveloper ? ["eyes", "eyes"] : []);
    expect(triggers).toEqual(isDeveloper ? ["reply", "reply"] : []);
  });

  it("should ignore someone who can write but isn't approved", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: "acme/shop", access: "admin" });
    const labeled = driver.createPull({ labeledBy: driver.admin });
    const other = driver.createPull({ number: 8 });

    // ACT
    await driver.commentOnPull({ pull: labeled, by: person, text: tag });
    await driver.commentOnPull({ pull: other, by: person, text: tag });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
    expect(driver.listLabels({ pull: other })).toEqual([]);
  });

  it("should ignore a comment that doesn't tag it", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    await driver.commentOnPull({ pull, by: admin, text: "Looks good." });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore a reply to another reviewer", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const other = driver.createPerson({ login: "other-reviewer[bot]", kind: "Bot" });
    const pull = driver.createPull({ labeledBy: admin });
    const finding = driver.createLineComment({ pull, author: other, text: "A bug." });

    // ACT
    const reply = await driver.replyToComment({ pull, by: admin, text: "Fixed.", to: finding });

    // ASSERT
    expect(reply.reactions).toEqual([]);
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore a comment on an issue", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });

    // ACT
    await driver.commentOnIssue({ pull, by: admin, text: tag });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should ignore an event about something else", async ({ driver }) => {
    // ACT
    const response = await driver.sendWebhook({
      name: "installation",
      event: { action: "created" },
    });

    // ASSERT
    expect(response.status).toBe(200);
    expect(driver.listRuns()).toEqual([]);
  });

  it("should refuse a request that GitHub didn't sign", async ({ driver }) => {
    // ACT
    const response = await driver.sendWebhook({
      name: "pull_request",
      event: { action: "labeled" },
      signature: `sha256=${"0".repeat(64)}`,
    });

    // ASSERT
    expect(response.status).toBe(401);
    expect(driver.listRuns()).toEqual([]);
  });
});

describe("label that the reviewer adds itself", () => {
  it.for([
    { name: "tags it", text: tag },
    { name: "tags it without its hyphen", text: tag.replaceAll("-", "") },
  ])("should start a review when a comment $name", async ({ text }, { driver }) => {
    // ARRANGE
    const pull = driver.createPull();

    // ACT
    const comment = await driver.commentOnPull({ pull, by: driver.admin, text });

    // ASSERT
    expect(comment.reactions).toEqual(["eyes"]);
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: pullName }]);
  });

  it.for(accesses)(
    "should come from a tag with $access access: $isDeveloper",
    async (example, { driver }) => {
      // ARRANGE
      const { access, isDeveloper } = example;
      const pull = driver.createPull({ isFork: true });
      const person = driver.createPerson({ login: "dana" });
      driver.setAccess({ person, repository: "acme/shop", access });
      driver.createApproval(person);

      // ACT
      await driver.commentOnPull({ pull, by: person, text: tag });

      // ASSERT
      expect(driver.listLabels({ pull })).toEqual(isDeveloper ? [app.name] : []);
    },
  );

  it("should not come from a tag by a stranger", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull();

    // ACT
    await driver.commentOnPull({ pull, by: stranger, text: tag });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
  });

  it.for([
    { name: "a tag of a longer name", text: `@${app.name}-2 hi` },
    { name: "a comment without a tag", text: "Looks good." },
  ])("should not come from $name", async ({ text }, { driver }) => {
    // ARRANGE
    const pull = driver.createPull();

    // ACT
    await driver.commentOnPull({ pull, by: driver.admin, text });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
  });

  it("should start a review when someone who opted in opens a PR", async ({ driver }) => {
    // ACT
    const pull = await driver.openPull({ author: driver.admin });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: pullName }]);
  });

  it("should start a review when their draft is ready", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = await driver.openPull({ author: admin, isDraft: true });

    // ACT
    await driver.markPullReady({ pull, by: admin });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: pullName }]);
  });

  it.for([false, true])("should not come with a draft, every PR: %s", async (every, { driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { reviewEveryPull: every } });

    // ACT
    const pull = await driver.openPull({ author: driver.admin, isDraft: true });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
  });

  it.for<Opening>([
    { access: "write", isOptedIn: true, isFork: false, every: false, isReviewed: true },
    { access: "write", isOptedIn: true, isFork: true, every: false, isReviewed: true },
    { access: "write", isOptedIn: false, isFork: false, every: false, isReviewed: false },
    { access: "read", isOptedIn: true, isFork: true, every: false, isReviewed: false },
    { access: "write", isOptedIn: false, isFork: false, every: true, isReviewed: true },
    { access: "write", isOptedIn: false, isFork: true, every: true, isReviewed: true },
    { access: "read", isOptedIn: false, isFork: true, every: true, isReviewed: false },
  ])(
    "should come: $isReviewed, $access, opted in: $isOptedIn, fork: $isFork, every: $every",
    async (example, { driver }) => {
      // ARRANGE
      const { access, isOptedIn, isFork, every, isReviewed } = example;
      const author = driver.createPerson({ login: "dana" });
      driver.setAccess({ person: author, repository: "acme/shop", access });
      driver.setSettings({ repository: "acme/shop", changes: { reviewEveryPull: every } });
      driver.createApproval(author);

      if (isOptedIn) {
        driver.createOptIn(author);
      }

      // ACT
      const pull = await driver.openPull({ author, isFork });

      // ASSERT
      expect(driver.listLabels({ pull })).toEqual(isReviewed ? [app.name] : []);
    },
  );

  it("should come with the PR of a bot when a repository reviews every PR", async ({ driver }) => {
    // ARRANGE
    const bot = driver.createPerson({ login: "updates[bot]", kind: "Bot" });
    driver.setSettings({ repository: "acme/shop", changes: { reviewEveryPull: true } });

    // ACT
    const pull = await driver.openPull({ author: bot });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
  });

  it("should not come from a fork of someone without an approval", async ({ driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    driver.setAccess({ person: author, repository: "acme/shop", access: "write" });
    driver.createOptIn(author);
    driver.setSettings({ repository: "acme/shop", changes: { reviewEveryPull: true } });

    // ACT
    const pull = await driver.openPull({ author, isFork: true });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
  });
});
