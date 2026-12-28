import { beforeEach, describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it, signInAsAdmin, toCommitAuthor } from "../test-driver.ts";

describe("settings", () => {
  beforeEach(signInAsAdmin);

  it("should save what a repository changes, as a commit by the admin", async ({ driver }) => {
    // ARRANGE
    const changes = { reviewEveryPull: true, maxCodeLines: 800 };

    // ACT
    const response = await driver.saveSettings({ repository: "acme/shop", changes });
    const { settings } = await driver.readDashboard();
    const commits = driver.listCommits();

    // ASSERT
    expect(response.status).toBe(200);
    expect(settings.repositories).toEqual({ "acme/shop": changes });

    expect(commits).toEqual([
      {
        path: "settings.json",
        message: "Change the settings of acme/shop",
        author: toCommitAuthor(driver.admin),
      },
    ]);
  });

  it("should go back to the defaults when a repository changes nothing", async ({ driver }) => {
    // ARRANGE
    await driver.saveSettings({ repository: "acme/shop", changes: { maxReviews: 3 } });

    // ACT
    await driver.saveSettings({ repository: "acme/shop", changes: {} });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.repositories).toEqual({});
  });

  it("should save the defaults", async ({ driver }) => {
    // ARRANGE
    const changes = { maxCodeLines: 400, tone: "Plain." };

    // ACT
    await driver.saveSettings({ changes });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.defaults).toEqual({ ...driver.defaultSettings, ...changes });
  });

  it("should not commit when nothing changed", async ({ driver }) => {
    // ACT
    await driver.saveSettings({ repository: "acme/shop", changes: { maxReviews: 3 } });

    const response = await driver.saveSettings({
      repository: "acme/shop",
      changes: { maxReviews: 3 },
    });

    // ASSERT
    expect(response.status).toBe(200);
    expect(driver.listCommits()).toHaveLength(1);
  });

  it.for([
    {
      name: "a value that makes no sense",
      repository: "acme/shop",
      changes: { maxReviews: "many" },
      status: 400,
    },
    { name: "a repository without the app", repository: "acme/secret", changes: {}, status: 404 },
  ])("should refuse $name", async ({ repository, changes, status }, { driver }) => {
    // ACT
    const response = await driver.saveSettings({ repository, changes });

    // ASSERT
    expect(response.status).toBe(status);
    expect(driver.listCommits()).toEqual([]);
  });

  it.for([
    { name: "broken JSON", body: '{"maxReviews":', type: "application/json" },
    { name: "a body that isn't sent as JSON", body: '{"maxReviews":7}', type: "text/plain" },
  ])("should keep the settings after $name", async ({ body, type }, { driver }) => {
    // ARRANGE
    const changes = { maxReviews: 3 };
    driver.setSettings({ repository: "acme/shop", changes });

    // ACT
    const response = await driver.sendRequest({
      method: "PUT",
      path: "/api/repositories/acme/shop/settings",
      body,
      type,
      origin: app.site,
    });

    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(response.status).toBe(400);
    expect(settings.repositories).toEqual({ "acme/shop": changes });
  });

  it("should refuse a change from another site", async ({ driver }) => {
    // ACT
    const response = await driver.saveSettings({
      changes: { maxReviews: 3 },
      origin: "https://evil.example",
    });

    // ASSERT
    expect(response.status).toBe(403);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should refuse a change after a sign-out", async ({ driver }) => {
    // ARRANGE
    await driver.signOut();

    // ACT
    const response = await driver.saveSettings({ changes: { maxReviews: 3 } });

    // ASSERT
    expect(response.status).toBe(401);
    expect(driver.listCommits()).toEqual([]);
  });
});
