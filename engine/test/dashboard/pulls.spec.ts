import { describe, expect } from "vitest";
import { generateSentFindingTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

describe("pull requests", () => {
  it.for([
    { name: "a reviewed PR", pull: {}, isReviewed: true, state: "Good to merge" },
    {
      name: "a PR with a later push",
      pull: { sha: "def" },
      isReviewed: true,
      state: "New commits since the review",
    },
    { name: "a PR without a review", pull: {}, isReviewed: false, state: "Not reviewed" },
    { name: "a draft", pull: { isDraft: true }, isReviewed: false, state: "Draft, not reviewed" },
    {
      name: "a PR from a fork",
      pull: { isFork: true },
      isReviewed: false,
      state: "From a fork, reviewed when you ask",
    },
  ])("should say how it stands with $name", async ({ pull, isReviewed, state }, { driver }) => {
    // ARRANGE
    driver.createPull({ title: "Sell shoes", ...pull });

    if (isReviewed) {
      driver.createMetrics({ sha: "abc", score: 5 });
    }

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });
    const items = driver.listPageItems();

    // ASSERT
    expect(items).toEqual([expect.stringContaining(`Sell shoes shop#7 ${state} stranger`)]);
  });

  it("should name the owner only of repositories that share a name", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: "octocat/shop" });
    driver.createPull({ repository: "acme/api", number: 1, title: "Sort" });
    driver.createPull({ repository: "acme/shop", number: 7, title: "Sell" });
    driver.createPull({ repository: "octocat/shop", number: 7, title: "Buy" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });
    const items = driver.listPageItems().toSorted();

    // ASSERT
    expect(items).toEqual([
      expect.stringContaining("Sell acme/shop#7"),
      expect.stringContaining("Sort api#1"),
      expect.stringContaining("Buy octocat/shop#7"),
    ]);
  });

  it("should not offer an archived repository, and keep its reviews", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createRepository({ name: "acme/old", isArchived: true });
    driver.setAccess({ person, repository: "acme/old", access: "read" });
    driver.setAccess({ person, repository: "acme/shop", access: "read" });
    driver.createPull({ repository: "acme/old", number: 5 });
    driver.createMetrics({ repository: "acme/old", number: 6 });

    // ACT
    await driver.openPage({ person, path: "/pulls" });
    const open = driver.listPageItems();
    await driver.pressOnPage("Closed");
    const closed = driver.listPageItems();
    await driver.pressOnPage("Repository");

    // ASSERT
    expect(open).toEqual([]);
    expect(closed).toEqual([expect.stringContaining("old#6")]);
    expect(driver.listPageOptions()).toEqual(["All repositories", "shop"]);
  });

  it("should show the old reviews to someone with only an archived repository", async ({
    driver,
  }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createRepository({ name: "acme/old", isArchived: true });
    driver.setAccess({ person, repository: "acme/old", access: "maintain" });
    driver.createMetrics({ repository: "acme/old", number: 6 });

    // ACT
    await driver.openPage({ person, path: "/" });
    const overview = driver.readPage();
    await driver.openPage({ person, path: "/pulls" });
    await driver.pressOnPage("Closed");

    // ASSERT
    expect(overview).not.toContain("You can't open any repository");
    expect(driver.listPageItems()).toEqual([expect.stringContaining("old#6")]);
  });

  it("should say that a review is running", async ({ driver }) => {
    // ARRANGE
    driver.createRun({ pull: driver.createPull() });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });

    // ASSERT
    expect(driver.listPageItems()).toEqual([expect.stringContaining("Reviewing now")]);
  });

  it("should name the worst finding that is still open", async ({ driver }) => {
    // ARRANGE
    driver.createPull({ title: "Sell shoes" });

    driver.createMetrics({
      run: "1-1",
      finishedAt: "2026-12-26T10:00:00.000Z",
      score: 2,
      resolved: [],
      findings: [
        generateSentFindingTestModel({ number: 1, severity: "major", title: "No price" }),
        generateSentFindingTestModel({ number: 2, severity: "nitpick", title: "A typo" }),
        generateSentFindingTestModel({ number: 3, severity: "moderate", title: "An endless sale" }),
      ],
    });

    driver.createMetrics({
      run: "2-1",
      finishedAt: "2026-12-26T11:00:00.000Z",
      score: 3,
      resolved: [1],
    });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });

    // ASSERT
    expect(driver.listPageItems()).toEqual([
      expect.stringContaining("Sell shoes An endless sale shop#7"),
    ]);
  });

  it("should start with running reviews, and end with what is ready", async ({ driver }) => {
    // ARRANGE
    [5, 6, 7, 8, 9].forEach((number) => driver.createPull({ number }));
    driver.createRun({ pull: { repository: "acme/shop", number: 5 } });
    driver.createMetrics({ number: 6, score: 4, finishedAt: "2026-12-26T10:00:00.000Z" });
    driver.createMetrics({ number: 7, score: 5, finishedAt: "2026-12-26T11:00:00.000Z" });
    driver.createMetrics({ number: 8, score: 2 });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });
    const names = driver.listPageItems().map((item) => item.split(" ")[0]);

    // ASSERT
    expect(names).toEqual(["shop#5", "shop#8", "shop#9", "shop#7", "shop#6"]);
  });

  it("should keep closed PRs apart", async ({ driver }) => {
    // ARRANGE
    driver.createPull({ number: 7 });
    driver.createMetrics({ number: 6, title: "Sell hats", score: 2 });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });
    const open = driver.listPageItems();
    await driver.pressOnPage("Closed");
    const closed = driver.listPageItems();

    // ASSERT
    expect(open).toEqual([expect.stringContaining("shop#7")]);
    expect(closed).toEqual([expect.stringContaining("shop#6 Sell hats")]);
  });

  it("should be in the search, with closed ones last", async ({ driver }) => {
    // ARRANGE
    driver.createPull({ number: 7, title: "Sell shoes" });
    driver.createMetrics({ number: 6, title: "Sell hats", score: 2 });
    await driver.openPage({ person: driver.admin, path: "/" });

    // ACT
    const results = await driver.searchOnPage("sell");

    // ASSERT
    expect(results).toEqual(["Sell shoes shop#7", "Sell hats shop#6"]);
  });
});
