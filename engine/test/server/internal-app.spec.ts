import { describe, expect } from "vitest";
import { createServer } from "../../src/server/server.ts";
import { app, appInfo } from "../fakes/github.ts";
import { it, toCommitAuthor } from "../test-driver.ts";

describe("an internal app", () => {
  it("should start a review in the home, which the first app can't open", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    const pull = driver.createPull();

    // ACT
    await driver.addLabel({ pull, by: driver.admin });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([
      { trigger: "review", pull: { repository: pull.repository, number: pull.number } },
    ]);
  });

  it("should start a review in the home with polling", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    driver.usePolling({ minutesAgo: 1 });
    const pull = driver.createPull();
    await driver.addLabel({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toMatchObject([
      { trigger: "review", pull: { repository: pull.repository, number: pull.number } },
    ]);
  });

  it("should save settings in the home", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    await driver.signIn({ person: driver.admin });
    const changes = { reviewEveryPull: true };

    // ACT
    const response = await driver.saveSettings({ repository: "acme/shop", changes });

    // ASSERT
    expect(response.status).toBe(200);
    expect(driver.listCommits()).toMatchObject([{ author: toCommitAuthor(driver.admin) }]);
  });

  it("should still show the repositories of the first app", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    const pull = driver.createPull();
    await driver.signIn({ person: driver.admin });

    // ACT
    const { repositories, openPulls } = await driver.readDashboard();

    // ASSERT
    expect(repositories).toEqual(["acme/shop", "acme/api"]);
    expect(openPulls).toMatchObject([{ repository: pull.repository, number: pull.number }]);
  });

  it("should answer comments as the first app", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    const pull = driver.createPull();

    // ACT
    await driver.commentOnPull({ pull, by: driver.admin, text: `@${app.name} look` });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listComments({ pull })).toMatchObject([{ reactions: ["eyes"] }]);
  });

  it("should not start with an unknown choice of apps", () => {
    // ACT
    const start = () => createServer({ ...appInfo, apps: "splitt" });

    // ASSERT
    expect(start).toThrow('"apps" in app.json is "splitt". Write "single" or "split".');
  });
});
