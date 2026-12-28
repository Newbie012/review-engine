import { describe, expect } from "vitest";
import { it, toCommitAuthor } from "../test-driver.ts";

describe("settings", () => {
  it("should save the defaults", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Reviews before a pause", text: "3" });
    await driver.pressOnPage("Review every PR");
    await driver.pressOnPage("Save");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(driver.readPage()).toContain("Saved. It counts from the next review.");
    expect(settings.defaults).toMatchObject({ maxReviews: 3, reviewEveryPull: true });

    expect(driver.listCommits()).toMatchObject([
      { message: "Change the default settings", author: toCommitAuthor(driver.admin) },
    ]);
  });

  it("should save which files count, and a limit for tests", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });

    // ACT
    await driver.writeOnPage({ label: "Most lines of tests", text: "1500" });
    await driver.writeOnPage({ label: "Test files", text: "spec/\n\n *.check.ts " });
    await driver.writeOnPage({ label: "Files that don't count", text: "assets/" });
    await driver.pressOnPage("Save");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.repositories).toEqual({
      "acme/shop": {
        maxTestLines: 1500,
        testFiles: ["spec/", "*.check.ts"],
        uncountedFiles: ["assets/"],
      },
    });
  });

  it("should save what one repository changes, and take it back", async ({ driver }) => {
    // ARRANGE
    driver.createRepository({ name: "acme/shop.js" });
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop.js" });

    // ACT
    await driver.writeOnPage({ label: "Tone", text: "Cheerful." });
    await driver.pressOnPage("Save");
    const changed = await driver.readDashboard();
    await driver.pressOnPage("Use the default for: Tone");
    await driver.pressOnPage("Save");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(changed.settings.repositories).toEqual({ "acme/shop.js": { tone: "Cheerful." } });
    expect(settings.repositories).toEqual({});
  });

  it("should link to the steps that prepare a repository", async ({ driver }) => {
    // ARRANGE
    driver.createPreparation({ repository: "acme/shop" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });

    // ASSERT
    expect(driver.findPageLink("These steps")).toBe(
      "https://github.com/acme/reviews/blob/main/prepare/acme/shop/action.yml",
    );
  });

  it("should offer to add the steps to a repository without them", async ({ driver }) => {
    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });

    // ASSERT
    expect(driver.findPageLink("Add the steps")).toBe(
      "https://github.com/acme/reviews/new/main?filename=prepare/acme/shop/action.yml",
    );
  });

  it("should be locked for someone who isn't an admin", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);

    // ACT
    await driver.openPage({ person, path: "/settings" });

    // ASSERT
    expect(driver.listPageFields()).toEqual([
      { label: "Review every PR", value: false, isLocked: true },
      { label: "Largest PR", value: "500", isLocked: true },
      { label: "Most lines of tests", value: "", isLocked: true },
      { label: "Test files", value: expect.stringContaining("test/\ntests/"), isLocked: true },
      {
        label: "Files that don't count",
        value: expect.stringContaining("docs/\ngenerated/"),
        isLocked: true,
      },
      { label: "Reviews before a pause", value: "10", isLocked: true },
      { label: "Tone", value: "Dry.", isLocked: true },
      { label: "Review my PRs automatically", value: false, isLocked: false },
    ]);

    expect(driver.readPage()).toContain("They can do everything here.");
    expect(driver.readPage()).not.toContain("From GitHub");
  });

  it("should let people opt in for their own PRs", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.openPage({ person, path: "/settings" });

    // ACT
    await driver.pressOnPage("Review my PRs automatically");
    const field = driver.listPageFields().at(-1);

    // ASSERT
    expect(field).toMatchObject({ label: "Review my PRs automatically", value: true });
    expect(driver.listOptIns()).toContainEqual({ login: "dana", id: person.id });
  });

  it("should approve a person, and remove them again", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "some-one" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "GitHub username", text: "@some-one" });
    await driver.pressOnPage("Approve");
    const people = driver.readPageTable("People");
    const approved = await driver.listApprovals();
    await driver.pressOnPage("Remove some-one");
    const left = await driver.listApprovals();

    // ASSERT
    expect(people.at(-1)).toEqual(["some-one", "From GitHub", "Remove"]);
    expect(approved).toEqual([{ login: "some-one", id: person.id }]);
    expect(driver.readPageTable("People")).toHaveLength(2);
    expect(left).toEqual([]);
  });

  it("should choose a role for every repository, and another for one", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });
    await driver.selectOnPage({ label: "Role of dana", option: "Developer" });
    const everywhere = driver.readPageTable("People");
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });
    const before = driver.readPageTable("People");
    await driver.selectOnPage({ label: "Role of dana", option: "Repo manager" });
    const approved = await driver.listApprovals();

    // ASSERT
    expect(everywhere).toEqual([
      ["Person", "Role", ""],
      ["olivia", "Admin, from app.json", ""],
      ["dana", "Developer", "Remove"],
    ]);

    expect(before.at(-1)).toEqual(["dana", "Developer, as everywhere"]);
    expect(driver.readPageTable("People").at(-1)).toEqual(["dana", "Repo manager"]);

    expect(approved).toEqual([
      {
        login: "dana",
        id: person.id,
        role: "developer",
        repositoryRoles: { "acme/shop": "manager" },
      },
    ]);
  });

  it("should wait with other choices until a role is saved", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    driver.createApproval(driver.createPerson({ login: "sam" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.selectOnPage({ label: "Role of dana", option: "Viewer" });
    const locks = driver.listPageLocks();

    // ASSERT
    expect(locks).toEqual(["Role of dana", "Role of sam", "Remove dana", "Remove sam", "Approve"]);
  });

  it("should let an admin change an admin who was chosen here", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval({ ...person, role: "admin" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });
    const inShop = driver.readPageTable("People");
    await driver.openPage({ person: driver.admin, path: "/settings" });
    const everywhere = driver.readPageTable("People");
    await driver.selectOnPage({ label: "Role of dana", option: "From GitHub" });

    // ASSERT
    expect(inShop.at(-1)).toEqual(["dana", "Admin, in every repository"]);
    expect(everywhere.at(-1)).toEqual(["dana", "Admin", "Remove"]);
    expect(driver.readPageTable("People").at(-1)).toEqual(["dana", "From GitHub", "Remove"]);
  });

  it("should tell a viewer who can change a repository's settings", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: "acme/shop", access: "maintain" });
    driver.createApproval({ ...person, repositoryRoles: { "acme/shop": "viewer" } });

    // ACT
    await driver.openPage({ person, path: "/settings?repository=acme/shop" });

    // ASSERT
    expect(driver.readPage()).toContain("Only repo managers and admins can see and change");
  });

  it("should show the server's reason for a refusal", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "GitHub username", text: "nobody" });
    await driver.pressOnPage("Approve");

    // ASSERT
    expect(driver.readPage()).toContain("nobody isn't a person on GitHub.");
  });

  it("should have a message when the server gives no reason", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.stopServer();

    // ACT
    await driver.pressOnPage("Review my PRs automatically");

    // ASSERT
    expect(driver.readPage()).toContain("The dashboard didn't get an answer.");
  });
});
