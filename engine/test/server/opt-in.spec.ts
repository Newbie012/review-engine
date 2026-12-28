import { describe, expect } from "vitest";
import { it, toCommitAuthor } from "../test-driver.ts";

describe("automatic reviews of someone's own PRs", () => {
  it("should be on and off for that person only", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.signIn({ person });
    const before = await driver.readDashboard();

    // ACT
    await driver.saveOptIn(true);
    const on = await driver.readDashboard();
    await driver.saveOptIn(false);
    const off = await driver.readDashboard();
    const admin = await driver.readDashboardAsAdmin();
    const author = toCommitAuthor(person);

    // ASSERT
    expect([before.isOptedIn, on.isOptedIn, off.isOptedIn]).toEqual([false, true, false]);
    expect(admin.isOptedIn).toBe(true);

    expect(driver.listCommits()).toMatchObject([
      { message: "Turn on automatic reviews for dana", author },
      { message: "Turn off automatic reviews for dana", author },
    ]);
  });

  it("should save the account, and nothing else about the session", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.signIn({ person });

    // ACT
    await driver.saveOptIn(true);

    // ASSERT
    expect(driver.listOptIns()).toEqual([
      { login: admin.login, id: admin.id },
      { login: "dana", id: person.id },
    ]);
  });

  it("should not be saved again when nothing changes", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createOptIn(person);
    driver.createOptIn(driver.createPerson({ login: "noam" }));
    await driver.signIn({ person });

    // ACT
    const response = await driver.saveOptIn(true);

    // ASSERT
    expect(response.status).toBe(200);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should not come back with a new approval", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createOptIn(person);
    await driver.signIn({ person: driver.admin });

    // ACT
    await driver.removeApproval(person);
    await driver.approvePerson(person);
    await driver.signIn({ person });
    const { isOptedIn } = await driver.readDashboard();

    // ASSERT
    expect(isOptedIn).toBe(false);
  });

  it("should refuse anything but on or off", async ({ driver }) => {
    // ARRANGE
    await driver.signIn({ person: driver.admin });

    // ACT
    const response = await driver.saveOptIn("maybe");

    // ASSERT
    expect(response.status).toBe(400);
    expect(driver.listCommits()).toEqual([]);
  });
});
