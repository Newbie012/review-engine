import { describe, expect } from "vitest";
import { it, type TestDriver } from "../test-driver.ts";

describe("the last dashboard", () => {
  it("should be there while the new one loads", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    driver.createPull({ title: "Add a cart" });
    await driver.openPage({ person: admin, path: "/pulls" });
    driver.blockDashboard();

    // ACT
    await driver.openPage({ person: admin, path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toContain("Add a cart");
    expect(driver.listPageStatuses()).toEqual(["Updating…"]);
  });

  it("should make room for the new one", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    driver.createPull({ title: "Add a cart" });
    await driver.openPage({ person: admin, path: "/pulls" });
    driver.createPull({ title: "Add a wish list" });

    // ACT
    await driver.openPage({ person: admin, path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toContain("Add a wish list");
    expect(driver.listPageStatuses()).toEqual([]);
  });

  it("should not replace the new one when the browser is slow to read it", async ({ driver }) => {
    // ARRANGE
    await openPulls(driver);
    driver.createPull({ title: "Add a wish list" });
    driver.holdLastDashboard();
    await driver.openPage({ person: driver.admin, path: "/pulls" });

    // ACT
    await driver.releaseLastDashboard();

    // ASSERT
    expect(driver.readPage()).toContain("Add a wish list");
    expect(driver.listPageStatuses()).toEqual([]);
  });

  it.for(["/settings", "/memory"])(
    "should not be on %s, where people change things",
    async (path, { driver }) => {
      // ARRANGE
      const { admin } = driver;
      driver.createMemory({ text: "- Money is in cents." });
      await driver.openPage({ person: admin, path });
      driver.blockDashboard();

      // ACT
      await driver.openPage({ person: admin, path });

      // ASSERT
      expect(driver.readPage()).toContain("Loading…");
      expect(driver.listPageFields()).toEqual([]);
      expect(driver.readPage()).not.toContain("Money is in cents.");
    },
  );

  it("should not be there after someone signed out", async ({ driver }) => {
    // ARRANGE
    await openPulls(driver);
    await driver.signOut();
    driver.blockDashboard();

    // ACT
    await driver.openPage({ path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toBe("Loading…");
  });

  it("should not be there for another person", async ({ driver }) => {
    // ARRANGE
    await openPulls(driver);
    const person = driver.createPerson({ login: "dana" });
    driver.blockDashboard();

    // ACT
    await driver.openPage({ person, path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toBe("Loading…");
  });

  it("should not be there after an update of the dashboard", async ({ driver }) => {
    // ARRANGE
    await openPulls(driver);
    driver.updateDashboard();
    driver.blockDashboard();

    // ACT
    await driver.openPage({ person: driver.admin, path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toBe("Loading…");
  });

  it("should be gone once someone can't come in anymore", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.openPage({ person, path: "/" });
    await driver.setEarlierSession(driver.admin);
    await driver.removeApproval(person);
    await driver.openPage({ person, path: "/" });
    driver.blockDashboard();

    // ACT
    await driver.openPage({ person, path: "/" });

    // ASSERT
    expect(driver.readPage()).toBe("Loading…");
  });

  it("should not stay when the new one doesn't come", async ({ driver }) => {
    // ARRANGE
    await openPulls(driver);
    driver.breakDashboard();
    await driver.openPage({ person: driver.admin, path: "/pulls" });

    // ACT
    await driver.waitForPage("Try again");

    // ASSERT
    expect(driver.readPage()).toBe(
      "The dashboard didn't get an answer. Try again in a moment. Try again",
    );
  });
});

async function openPulls(driver: TestDriver) {
  driver.createPull({ title: "Add a cart" });
  await driver.openPage({ person: driver.admin, path: "/pulls" });
}
