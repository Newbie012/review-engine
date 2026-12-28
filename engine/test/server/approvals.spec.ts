import { beforeEach, describe, expect } from "vitest";
import { it, signInAsAdmin, toCommitAuthor } from "../test-driver.ts";

describe("approvals", () => {
  beforeEach(signInAsAdmin);

  it("should save who is approved, as a commit by the admin", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createPerson({ login: "dana" });

    // ACT
    const response = await driver.approvePerson({ login });
    const approved = await driver.listApprovals();
    const commits = driver.listCommits();

    // ASSERT
    expect(response.status).toBe(201);
    expect(approved).toEqual([{ login, id }]);

    expect(commits).toMatchObject([
      { message: "Approve dana", author: toCommitAuthor(driver.admin) },
    ]);
  });

  it("should approve a person once, also under a new name", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "old-name" });
    await driver.approvePerson(person);
    const renamed = driver.renamePerson({ person, login: "dana" });

    // ACT
    await driver.approvePerson(renamed);
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved).toEqual([{ login: "dana", id: person.id }]);
  });

  it("should remove only that account, also when someone else took its name", async ({
    driver,
  }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    await driver.approvePerson(person);
    driver.renamePerson({ person, login: "dana-shoes" });
    const namesake = driver.createPerson({ login: "dana" });
    await driver.approvePerson(namesake);

    // ACT
    await driver.removeApproval(person);
    const approved = await driver.listApprovals();
    const commit = driver.listCommits().at(-1);

    // ASSERT
    expect(approved).toEqual([{ login: "dana", id: namesake.id }]);

    expect(commit).toMatchObject({
      message: "Remove the approval of dana",
      author: toCommitAuthor(driver.admin),
    });
  });

  it("should say so when nobody has the approval to remove", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });

    // ACT
    const response = await driver.removeApproval(person);

    // ASSERT
    expect(response.status).toBe(404);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should stay when other settings change", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createPerson({ login: "dana" });
    await driver.approvePerson({ login });

    // ACT
    await driver.saveSettings({ changes: { maxReviews: 3 } });
    await driver.saveSettings({ repository: "acme/shop", changes: { maxReviews: 4 } });
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved).toEqual([{ login, id }]);
  });

  it("should refuse a name that nobody has", async ({ driver }) => {
    // ACT
    const response = await driver.approvePerson({ login: "nobody" });

    // ASSERT
    expect(response.status).toBe(400);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should refuse something that can't be a name", async ({ driver }) => {
    // ACT
    const response = await driver.approvePerson({ login: "../dana" });
    const answer = await response.json();

    // ASSERT
    expect(response.status).toBe(400);
    expect(answer).toEqual({ message: "This isn't a GitHub username." });
    expect(driver.listCommits()).toEqual([]);
  });

  it("should refuse an organization", async ({ driver }) => {
    // ARRANGE
    const organization = driver.createPerson({ login: "acme", kind: "Organization" });

    // ACT
    const response = await driver.approvePerson(organization);

    // ASSERT
    expect(response.status).toBe(400);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should let the person in", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    await driver.approvePerson(person);
    await driver.signOut();

    // ACT
    const signIn = await driver.signIn({ person });
    const { login } = await driver.readDashboard();

    // ASSERT
    expect(signIn.status).toBe(302);
    expect(login).toBe("dana");
  });

  it("should keep the person out from their next click when it's removed", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.removeApproval(person);
    await driver.setEarlierSession(person);

    // ACT
    const visit = await driver.sendRequest({ path: "/api/dashboard" });
    const signIn = await driver.signIn({ person });

    // ASSERT
    expect(visit.status).toBe(401);
    expect(signIn.status).toBe(403);
  });

  it("should not let in someone else who took the name", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.renamePerson({ person, login: "dana-shoes" });
    const namesake = driver.createPerson({ login: "dana" });

    // ACT
    const signIn = await driver.signIn({ person: namesake });

    // ASSERT
    expect(signIn.status).toBe(403);
  });
});
