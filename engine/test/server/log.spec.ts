import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

const tag = "@review-owl have a look";

describe("log", () => {
  it("should have who signed in, and who was refused", async ({ driver }) => {
    // ACT
    await driver.signIn({ person: driver.admin });
    await driver.signIn({ person: driver.createPerson({ login: "stranger" }) });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { person: driver.admin.login, request: "GET /signed-in", status: 302, outcome: "done" },
      { person: "stranger", request: "GET /signed-in", status: 403, outcome: "refused" },
    ]);
  });

  it("should have changes and refused changes, but no visits", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.setEarlierSession(person);

    // ACT
    await driver.readDashboard();
    await driver.saveOptIn(true);
    await driver.saveSettings({ changes: { maxReviews: 3 } });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { person: "dana", request: "PUT /api/me", status: 200, outcome: "done" },
      { person: "dana", request: "PUT /api/settings", status: 403, outcome: "refused" },
    ]);
  });

  it("should have someone who lost the approval and comes back", async ({ driver }) => {
    // ARRANGE
    await driver.setEarlierSession(driver.createPerson({ login: "dana" }));

    // ACT
    await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { person: "dana", request: "GET /api/dashboard", status: 401, outcome: "refused" },
    ]);
  });

  it.for(["/tarball/HEAD", "/review.yml/runs", "/app/installations"])(
    "should have someone who lost the approval, also when GitHub refuses %s",
    async (path, { driver }) => {
      // ARRANGE
      driver.forbidOnGitHub(path);
      await driver.setEarlierSession(driver.createPerson({ login: "dana" }));

      // ACT
      await driver.sendRequest({ path: "/api/dashboard" });

      // ASSERT
      expect(driver.listLog()).toEqual([
        { person: "dana", request: "GET /api/dashboard", status: 401, outcome: "refused" },
      ]);
    },
  );

  it("should have a visit that failed", async ({ driver }) => {
    // ARRANGE
    driver.forbidOnGitHub("/tarball/HEAD");
    await driver.setEarlierSession(driver.admin);

    // ACT
    await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(driver.listLog()).toEqual([
      {
        person: driver.admin.login,
        request: "GET /api/dashboard",
        status: 500,
        outcome: "failed",
      },
    ]);
  });

  it("should have who pressed the button", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.setEarlierSession(driver.admin);

    // ACT
    await driver.pressButton({ pull });

    // ASSERT
    expect(driver.listLog()).toEqual([
      {
        person: driver.admin.login,
        request: "GET /again/acme/shop/7",
        status: 302,
        outcome: "done",
      },
    ]);
  });

  it("should tell a refused press of the button from one that worked", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.setEarlierSession(driver.createPerson({ login: "dana" }));

    // ACT
    await driver.pressButton({ pull });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { person: "dana", request: "GET /again/acme/shop/7", status: 302, outcome: "refused" },
    ]);
  });

  it("should tell a press that broke from one that was refused", async ({ driver }) => {
    // ARRANGE
    await driver.setEarlierSession(driver.admin);

    // ACT
    await driver.pressButton({ pull: { repository: "acme/shop", number: 404 } });

    // ASSERT
    expect(driver.listLog()).toEqual([
      {
        person: driver.admin.login,
        request: "GET /again/acme/shop/404",
        status: 500,
        outcome: "failed",
      },
    ]);
  });

  it("should have who asked for a review in a comment, and who was refused", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    const stranger = driver.createPerson({ login: "stranger" });
    const line = { repository: "acme/shop", number: 7, kind: "reply" };

    // ACT
    await driver.commentOnPull({ pull, by: driver.admin, text: tag });
    await driver.commentOnPull({ pull, by: stranger, text: tag });
    await driver.commentOnPull({ pull, by: stranger, text: "Nice." });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { ...line, person: driver.admin.login, outcome: "started" },
      { ...line, person: "stranger", outcome: "refused" },
    ]);
  });

  it("should have who added the label", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    const person = driver.createPerson({ login: "dana" });

    // ACT
    await driver.addLabel({ pull, by: person });

    // ASSERT
    expect(driver.listLog()).toEqual([
      { person: "dana", repository: "acme/shop", number: 7, kind: "review", outcome: "started" },
    ]);
  });

  it("should not have a PR that opens and doesn't start by itself", async ({ driver }) => {
    // ACT
    await driver.openPull({ author: driver.createPerson({ login: "stranger" }) });

    // ASSERT
    expect(driver.listLog()).toEqual([]);
  });
});
