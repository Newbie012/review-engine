import { beforeEach, describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it, signInAsAdmin } from "../test-driver.ts";

describe("dashboard data", () => {
  beforeEach(signInAsAdmin);

  it("should know which PRs are open", async ({ driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "stranger" });
    driver.createPull({ number: 7, author });
    driver.createPull({ number: 9, author, sha: "def", isFork: true });

    // ACT
    const { openPulls } = await driver.readDashboard();

    // ASSERT
    const open = {
      repository: "acme/shop",
      number: 7,
      title: "Sell shoes",
      author: "stranger",
      sha: "abc",
      isDraft: false,
      isFork: false,
      openedAt: "2026-12-26T09:00:00Z",
    };

    expect(openPulls).toEqual([open, { ...open, number: 9, sha: "def", isFork: true }]);
  });

  it("should have everything that the pages show", async ({ driver }) => {
    // ARRANGE
    const { run: _, ...metrics } = driver.createMetrics({ run: "31-2" });
    driver.createMemory({ about: "acme/shop", text: "- Shoes come in pairs.\n" });

    // ACT
    const data = await driver.readDashboard();

    // ASSERT
    expect(data).toMatchObject({
      repositories: ["acme/shop", "acme/api"],
      runs: [
        { ...metrics, address: `https://github.com/${app.repository}/actions/runs/31/attempts/2` },
      ],
      memories: { "acme/shop": { text: "- Shoes come in pairs.\n" } },
      settings: { defaults: driver.defaultSettings, repositories: {} },
    });
  });

  it("should say which PRs it reviews right now", async ({ driver }) => {
    // ARRANGE
    const pull = { repository: "acme/shop", number: 8 };
    driver.createRun({ pull, address: "https://run/8" });
    driver.createRun({ pull: { ...pull, number: 9 }, status: "completed" });

    // ACT
    const { activeRuns } = await driver.readDashboard();

    // ASSERT
    expect(activeRuns).toEqual([{ trigger: "review", ...pull, address: "https://run/8" }]);
  });

  it("should name a PR once, with the run that the others wait for", async ({ driver }) => {
    // ARRANGE
    const pull = { repository: "acme/shop", number: 8 };
    driver.createRun({ pull, address: "https://run/1" });
    driver.createRun({ pull, trigger: "reply", status: "pending", address: "https://run/2" });

    // ACT
    const { activeRuns } = await driver.readDashboard();

    // ASSERT
    expect(activeRuns).toEqual([{ trigger: "review", ...pull, address: "https://run/1" }]);
  });

  it.for([
    { name: "finding the home", route: "/installation" },
    { name: "creating a token", route: "/access_tokens" },
  ])("should still open after visits that broke off while $name", async ({ route }, { driver }) => {
    // ARRANGE
    await driver.leaveWhileGitHubIsStuck({ count: 10, route });

    // ACT
    const { login } = await driver.readDashboard();

    // ASSERT
    expect(login).toBe(driver.admin.login);
  });

  it("should try again when GitHub doesn't know a new token yet", async ({ driver }) => {
    // ARRANGE
    driver.refuseNextToken();

    // ACT
    const { login } = await driver.readDashboard();

    // ASSERT
    expect(login).toBe(driver.admin.login);
  });
});
