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
      "https://github.com/acme/shop/blob/HEAD/.github/prepare-review/action.yml",
    );
  });

  it("should say where to put the steps in a repository without them", async ({ driver }) => {
    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });

    // ASSERT
    expect(driver.readPage()).toContain("Put the steps in .github/prepare-review/action.yml");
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
    expect(driver.readPage()).not.toContain("Based on GitHub");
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
    await driver.writeOnPage({ label: "Add a person", text: "@some-one" });
    await driver.chooseOnPage("Add some-one from GitHub");
    const people = driver.readPageTable("People");
    const approved = await driver.listApprovals();
    await driver.pressOnPage("Remove some-one");
    const left = await driver.listApprovals();

    // ASSERT
    expect(people.at(-1)).toEqual(["some-one", "", "Based on GitHub", ""]);
    expect(approved).toEqual([{ login: "some-one", id: person.id }]);
    expect(driver.readPageTable("People")).toHaveLength(2);
    expect(left).toEqual([]);
  });

  it("should find people by their name or username, and add the one that's chosen", async ({
    driver,
  }) => {
    // ARRANGE
    const dana = driver.createPerson({ login: "dkatz", name: "Dana Katz" });
    const names = ["adana", "dana", "noam"];
    const others = names.map((login) => driver.createPerson({ login }));
    driver.createRepository({ name: "acme/docs" });

    for (const person of [dana, ...others]) {
      driver.setAccess({ person, repository: "acme/shop", access: "write" });
      driver.setAccess({ person, repository: "acme/docs", access: "read" });
    }

    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a person", text: "@DKA" });
    const found = driver.listPageOptions();
    await driver.chooseOnPage("dkatz Dana Katz");
    const people = driver.readPageTable("People");
    await driver.writeOnPage({ label: "Add a person", text: "dana" });
    const left = driver.listPageOptions();

    // ASSERT
    expect(found).toEqual(["dkatz Dana Katz", "Add DKA from GitHub"]);
    expect(left).toEqual(["dana", "adana"]);
    expect(people.at(-1)).toEqual(["dkatz Dana Katz", "", "Based on GitHub", ""]);
    expect(driver.listOptIns()).toContainEqual({ login: "dkatz", id: dana.id });
  });

  it("should list the people to add by their username", async ({ driver }) => {
    // ARRANGE
    for (const login of ["sam", "dana", "noam"]) {
      const person = driver.createPerson({ login });
      driver.setAccess({ person, repository: "acme/shop", access: "read" });
    }

    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Add a person");

    // ASSERT
    expect(driver.listPageOptions()).toEqual(["dana", "noam", "sam"]);
  });

  it("should only add someone with Enter after the arrow keys chose them", async ({ driver }) => {
    // ARRANGE
    const people = ["sam", "samuel"].map((login) => driver.createPerson({ login }));

    for (const person of people) {
      driver.setAccess({ person, repository: "acme/shop", access: "write" });
    }

    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a person", text: "sam" });
    await driver.typeOnPage("{Enter}");
    await driver.typeOnPage("u{Enter}");
    await driver.typeOnPage("{ArrowDown}e{Enter}");
    const before = await driver.listApprovals();
    await driver.typeOnPage("l{ArrowDown}{Enter}");

    // ASSERT
    expect(before).toEqual([]);
    expect(await driver.listApprovals()).toEqual([{ login: "samuel", id: people[1]?.id }]);
  });

  it("should add someone from outside the repositories with the arrow keys", async ({ driver }) => {
    // ARRANGE
    const sam = driver.createPerson({ login: "sam" });
    const samuel = driver.createPerson({ login: "samuel" });
    const noam = driver.createPerson({ login: "noam" });
    driver.setAccess({ person: samuel, repository: "acme/shop", access: "write" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a person", text: "sam" });
    await driver.typeOnPage("{ArrowDown}{ArrowDown}{Enter}");
    await driver.writeOnPage({ label: "Add a person", text: "noam" });
    await driver.typeOnPage("{ArrowDown}{Enter}");
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved.map(({ id }) => id)).toEqual([sam.id, noam.id]);
  });

  it("should turn automatic reviews of someone else on and off", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Automatic reviews for dana");
    const on = driver.listOptIns();
    await driver.pressOnPage("Automatic reviews for dana");

    // ASSERT
    expect(on).toContainEqual({ login: "dana", id: person.id });
    expect(driver.listOptIns()).not.toContainEqual({ login: "dana", id: person.id });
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
      ["Person", "Automatic reviews", "Role", ""],
      ["olivia", "", "Admin, from app.json", ""],
      ["dana", "", "Developer", ""],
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
    expect(locks).toEqual([
      "Add a person",
      "Role of dana",
      "Role of sam",
      "Automatic reviews for olivia",
      "Automatic reviews for dana",
      "Automatic reviews for sam",
      "Remove dana",
      "Remove sam",
    ]);
  });

  it("should show a new role at once, and that it's still being saved", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    driver.createApproval(driver.createPerson({ login: "sam" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.selectOnPage({ label: "Role of dana", option: "Viewer" });

    // ASSERT
    expect(driver.readPageTable("People").slice(2)).toEqual([
      ["dana", "", "Viewer Saving…", ""],
      ["sam", "", "Based on GitHub", ""],
    ]);
  });

  it("should turn automatic reviews on at once, and say that it's saving", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.pressOnPage("Automatic reviews for dana");

    // ASSERT
    expect(driver.readPageTable("People").at(-1)).toEqual([
      "dana",
      "Saving…",
      "Based on GitHub",
      "",
    ]);
    expect(driver.isSwitchedOn("Automatic reviews for dana")).toBe(true);
  });

  it("should say that it's saving while it removes a person", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.pressOnPage("Remove dana");

    // ASSERT
    expect(driver.readPageTable("People").at(-1)).toEqual([
      "dana",
      "",
      "Based on GitHub",
      "Saving…",
    ]);
  });

  it("should say that it's saving while it adds a person, also one who's listed", async ({
    driver,
  }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.writeOnPage({ label: "Add a person", text: "dana" });
    await driver.chooseOnPage("Add dana from GitHub");

    // ASSERT
    expect(driver.listPageStatuses()).toEqual(["Saving…"]);
    expect(driver.readPageTable("People").at(-1)).toEqual(["dana", "", "Based on GitHub", ""]);
  });

  it("should say that it's loading the names", async ({ driver }) => {
    // ARRANGE
    driver.blockCandidates();

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.listPageStatuses()).toEqual(["Loading…"]);
  });

  it("should turn on the reviews of someone's own PRs at once", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.openPage({ person, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.pressOnPage("Review my PRs automatically");

    // ASSERT
    expect(driver.listPageStatuses()).toEqual(["Saving…"]);
    expect(driver.isSwitchedOn("Review my PRs automatically")).toBe(true);
  });

  it("should show a new role for one repository at once", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    await driver.openPage({ person: driver.admin, path: "/settings?repository=acme/shop" });
    driver.blockServer();

    // ACT
    await driver.selectOnPage({ label: "Role of dana", option: "Repo manager" });

    // ASSERT
    expect(driver.readPageTable("People").at(-1)).toEqual(["dana", "Repo manager Saving…"]);
  });

  it("should say what each role can do", async ({ driver }) => {
    // ARRANGE
    driver.createApproval(driver.createPerson({ login: "dana" }));
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Role of dana");

    // ASSERT
    expect(driver.listPageOptions()).toEqual([
      "Based on GitHub Read access makes them a viewer, write a developer, and maintain or admin a repo manager.",
      "Viewer Sees reviews, findings and open PRs.",
      "Developer Also starts reviews and talks to the reviewer.",
      "Repo manager Also sees costs, and changes the repository's settings and memory.",
      "Admin Does everything in every repository, and adds people.",
    ]);
  });

  it("should leave the automatic reviews of another admin from app.json to them", async ({
    driver,
  }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval({ ...person, role: "admin" });

    // ACT
    await driver.openPage({ person, path: "/settings" });

    // ASSERT
    expect(driver.listPageLocks()).toEqual(["Automatic reviews for olivia"]);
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
    await driver.selectOnPage({ label: "Role of dana", option: "Based on GitHub" });

    // ASSERT
    expect(inShop.at(-1)).toEqual(["dana", "Admin, in every repository"]);
    expect(everywhere.at(-1)).toEqual(["dana", "", "Admin", ""]);
    expect(driver.readPageTable("People").at(-1)).toEqual(["dana", "", "Based on GitHub", ""]);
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
    await driver.writeOnPage({ label: "Add a person", text: "nobody" });
    await driver.chooseOnPage("Add nobody from GitHub");

    // ASSERT
    expect(driver.readPage()).toContain("nobody isn't a person on GitHub.");
  });

  it("should have a message when the server gives no reason", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.stopServer();

    // ACT
    await driver.pressOnPage("Automatic reviews for olivia");

    // ASSERT
    expect(driver.readPage()).toContain("The dashboard didn't get an answer.");
  });
});
