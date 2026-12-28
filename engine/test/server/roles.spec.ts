import { beforeEach, describe, expect } from "vitest";
import type { AccessTestModel } from "../glossary.ts";
import { it, signInAsAdmin, type TestDriver, toCommitAuthor } from "../test-driver.ts";

const shop = "acme/shop";
const api = "acme/api";
const roles: AccessTestModel[] = ["read", "triage", "write", "maintain", "admin"];
const managers: AccessTestModel[] = ["maintain", "admin"];

type RoleExample = {
  name: string;
  role?: string;
  repositoryRoles?: Record<string, string>;
  expected: string;
};

type Visit = { driver: TestDriver; access: AccessTestModel };

describe("what an approved person can see", () => {
  it.for(roles)(
    "should be only the repositories that they can open: %s",
    async (access, { driver }) => {
      // ARRANGE
      createBothRepositories(driver);
      await signInWithAccess({ driver, access });

      // ACT
      const data = await driver.readDashboard();
      const text = JSON.stringify(data);

      // ASSERT
      expect(data.repositories).toEqual([shop]);
      expect(data.isAdmin).toBe(false);
      expect(data.roles).toEqual({ [shop]: toRoleName(access) });
      expect(data.openPulls).toMatchObject([{ repository: shop }]);
      expect(data.activeRuns).toMatchObject([{ repository: shop }]);
      expect(data.runs).toMatchObject([{ repository: shop }]);
      expect(text).not.toContain(api);
    },
  );

  it.for(roles)(
    "should have cost, settings and memory only for a manager: %s",
    async (access, { driver }) => {
      // ARRANGE
      const isManager = managers.includes(access);
      createBothRepositories(driver);
      await signInWithAccess({ driver, access });

      // ACT
      const { runs, settings, memories, prepared } = await driver.readDashboard();

      // ASSERT
      expect(runs).toMatchObject([{ usage: isManager ? { cost: 1.5 } : null }]);
      expect(settings.repositories).toEqual(isManager ? { [shop]: { maxReviews: 3 } } : {});
      expect(prepared).toEqual(isManager ? [shop] : []);

      expect(Object.keys(memories).toSorted()).toEqual(
        isManager ? [shop, "contributors/dana"] : ["contributors/dana"],
      );
    },
  );

  it("should not have who else is approved", async ({ driver }) => {
    // ARRANGE
    await signInWithAccess({ driver, access: "admin" });

    // ACT
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.approved).toBeUndefined();
  });

  it("should be the whole memory of a repository that they can edit", async ({ driver }) => {
    // ARRANGE
    const { text } = driver.createMemory({ about: shop, text: "- Be brief (acme/api#7)." });
    await signInWithAccess({ driver, access: "maintain" });

    // ACT
    const { memories } = await driver.readDashboard();

    // ASSERT
    expect(memories).toMatchObject({ [shop]: { text } });
  });

  it("should be nothing without access to a repository", async ({ driver }) => {
    // ARRANGE
    createBothRepositories(driver);
    await signInWithAccess({ driver, access: "none" });

    // ACT
    const data = await driver.readDashboard();

    // ASSERT
    expect(data).toMatchObject({
      repositories: [],
      openPulls: [],
      activeRuns: [],
      runs: [],
      prepared: [],
      settings: { repositories: {} },
    });
  });

  it("should leave out who else opened a PR or started a run", async ({ driver }) => {
    // ARRANGE
    driver.createMetrics({ run: "1-1", author: "dana", startedBy: "sam" });
    driver.createMetrics({ run: "2-1", author: "sam", startedBy: "dana" });
    await signInWithAccess({ driver, access: "admin" });

    // ACT
    const { runs } = await driver.readDashboard();
    const people = runs.map(({ author, startedBy }) => ({ author, startedBy }));

    // ASSERT
    expect(people).toEqual([{ author: "dana" }, { startedBy: "dana" }]);
  });

  it("should leave out what the reviewer learned about them elsewhere", async ({ driver }) => {
    // ARRANGE
    const about = "contributors/dana";
    const seen = "- Forgets the docs (acme/shop#7).";
    const hidden = "- Often misses a test (acme/shop#8, acme/api#7).";
    driver.createMemory({ about, text: `## Worth checking\n\n${seen}\n${hidden}` });
    await signInWithAccess({ driver, access: "read" });

    // ACT
    const { memories } = await driver.readDashboard();

    // ASSERT
    expect(memories).toMatchObject({ [about]: { text: `## Worth checking\n\n${seen}` } });
  });

  it("should be nothing when the account is gone", async ({ driver }) => {
    // ARRANGE
    const person = await signInWithAccess({ driver, access: "admin" });
    driver.deletePerson(person);

    // ACT
    const { repositories } = await driver.readDashboard();

    // ASSERT
    expect(repositories).toEqual([]);
  });

  it("should not follow from the access of someone who took their old name", async ({ driver }) => {
    // ARRANGE
    const person = await signInWithAccess({ driver, access: "read" });
    driver.renamePerson({ person, login: "dana-shoes" });
    const namesake = driver.createPerson({ login: "dana" });
    driver.setAccess({ person: namesake, repository: shop, access: "admin" });

    // ACT
    const { repositories } = await driver.readDashboard();

    // ASSERT
    expect(repositories).toEqual([]);
  });
});

describe("a role that an admin chose", () => {
  beforeEach(signInAsAdmin);

  it("should be saved for every repository and for one, as commits", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    await driver.approvePerson(person);

    // ACT
    await driver.saveRole({ person, repository: null, role: "developer" });
    await driver.saveRole({ person, repository: shop, role: "manager" });
    const approved = await driver.listApprovals();
    const commits = driver.listCommits().slice(1);

    // ASSERT
    expect(approved).toEqual([
      { login: "dana", id: person.id, role: "developer", repositoryRoles: { [shop]: "manager" } },
    ]);

    expect(commits).toMatchObject([
      { message: "Make dana a developer", author: toCommitAuthor(driver.admin) },
      { message: "Make dana a manager in acme/shop", author: toCommitAuthor(driver.admin) },
    ]);
  });

  it("should leave other people and other repositories as they are", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    const { login, id } = driver.createPerson({ login: "sam" });
    driver.createApproval({ ...person, repositoryRoles: { [api]: "viewer" } });
    driver.createApproval({ login, id, role: "viewer" });

    // ACT
    await driver.saveRole({ person, repository: shop, role: "manager" });
    await driver.saveRole({ person, repository: null, role: "admin" });
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved).toEqual([
      {
        login: "dana",
        id: person.id,
        role: "admin",
        repositoryRoles: { [api]: "viewer", [shop]: "manager" },
      },
      { login, id, role: "viewer" },
    ]);
  });

  it("should leave nothing behind when it's taken back", async ({ driver }) => {
    // ARRANGE
    const { login, id, kind } = driver.createPerson({ login: "dana" });
    const person = { login, id, kind };
    driver.createApproval({ login, id, role: "viewer", repositoryRoles: { [shop]: "manager" } });

    // ACT
    await driver.saveRole({ person, repository: null, role: null });
    await driver.saveRole({ person, repository: shop, role: null });
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved).toEqual([{ login, id }]);
  });

  it("should stay when the person is approved again", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval({ ...person, role: "viewer" });

    // ACT
    await driver.approvePerson(person);
    const approved = await driver.listApprovals();

    // ASSERT
    expect(approved).toEqual([{ login: "dana", id: person.id, role: "viewer" }]);
  });

  it.for([
    { name: "a role that doesn't exist", repository: null, role: "owner", status: 400 },
    { name: "an admin of one repository", repository: shop, role: "admin", status: 400 },
    {
      name: "a repository without the app",
      repository: "acme/x",
      role: "viewer",
      status: 404,
    },
  ])("should not be $name", async ({ repository, role, status }, { driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);

    // ACT
    const response = await driver.saveRole({ person, repository, role });

    // ASSERT
    expect(response.status).toBe(status);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should need an approval", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });

    // ACT
    const response = await driver.saveRole({ person, repository: null, role: "viewer" });

    // ASSERT
    expect(response.status).toBe(404);
    expect(driver.listCommits()).toEqual([]);
  });
});

describe("what a chosen role changes", () => {
  it.for([
    { name: "raise what GitHub gives", role: "manager", expected: "manager" },
    { name: "lower what GitHub gives", role: "viewer", expected: "viewer" },
    {
      name: "give way to the one for the repository",
      role: "manager",
      repositoryRoles: { [shop]: "viewer" },
      expected: "viewer",
    },
    {
      name: "not count in another repository",
      repositoryRoles: { [api]: "manager" },
      expected: "developer",
    },
  ] as RoleExample[])("should $name", async ({ expected, role, repositoryRoles }, { driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: shop, access: "write" });

    driver.createApproval({
      ...person,
      ...(role !== undefined && { role }),
      ...(repositoryRoles !== undefined && { repositoryRoles }),
    });

    await driver.signIn({ person });

    // ACT
    const { roles } = await driver.readDashboard();
    const response = await driver.saveSettings({ repository: shop, changes: { maxReviews: 5 } });

    // ASSERT
    expect(roles).toEqual({ [shop]: expected });
    expect(response.status).toBe(expected === "manager" ? 200 : 403);
  });

  it("should never open a repository that is closed on GitHub", async ({ driver }) => {
    // ARRANGE
    createBothRepositories(driver);
    const person = driver.createPerson({ login: "dana" });
    const repositoryRoles = { [api]: "manager" };
    driver.createApproval({ ...person, role: "manager", repositoryRoles });
    await driver.signIn({ person });

    // ACT
    const data = await driver.readDashboard();
    const response = await driver.saveSettings({ repository: api, changes: { maxReviews: 5 } });

    // ASSERT
    expect(data).toMatchObject({ repositories: [], runs: [], openPulls: [] });
    expect(response.status).toBe(404);
  });

  it("should make someone an admin everywhere, until it's taken back", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval({ ...person, role: "admin" });
    await driver.signIn({ person });

    // ACT
    const { isAdmin, admins, repositories } = await driver.readDashboard();
    const change = await driver.saveRole({ person, repository: null, role: "viewer" });
    const refused = await driver.saveRole({ person, repository: null, role: "admin" });

    // ASSERT
    expect(isAdmin).toBe(true);
    expect(admins).toEqual([driver.admin.login, "dana"]);
    expect(repositories).toEqual([shop, api]);
    expect([change.status, refused.status]).toEqual([200, 403]);
  });
});

describe("what an admin can see", () => {
  it("should be everything, also of a repository that the app has left", async ({ driver }) => {
    // ARRANGE
    createBothRepositories(driver);
    driver.createMetrics({ repository: "acme/closed" });
    await driver.signIn({ person: driver.admin });

    // ACT
    const { repositories, runs, memories, settings, isAdmin } = await driver.readDashboard();
    const seen = runs.map(({ repository, usage }) => [repository, usage?.cost]);

    // ASSERT
    expect(repositories).toEqual([shop, api]);
    expect(isAdmin).toBe(true);
    expect(settings.repositories).toEqual({ [shop]: { maxReviews: 3 }, [api]: { maxReviews: 4 } });

    expect(seen.toSorted()).toEqual([
      [api, 1.5],
      ["acme/closed", 1.5],
      [shop, 1.5],
    ]);

    expect(Object.keys(memories).toSorted()).toEqual([
      api,
      shop,
      "contributors/dana",
      "contributors/sam",
      "organization",
    ]);
  });
});

describe("what an approved person can change", () => {
  it.for(roles)(
    "should be settings and memory only for a manager: %s",
    async (access, { driver }) => {
      // ARRANGE
      const isManager = managers.includes(access);
      await signInWithAccess({ driver, access });

      // ACT
      const settings = await driver.saveSettings({ repository: shop, changes: { maxReviews: 5 } });
      const memory = await driver.saveMemory({ about: shop, text: "- Be brief." });
      const commits = driver.listCommits();

      // ASSERT
      expect([settings.status, memory.status]).toEqual(isManager ? [200, 200] : [403, 403]);
      expect(commits).toHaveLength(isManager ? 2 : 0);
    },
  );

  it.for(roles)("should never be what everyone shares: %s", async (access, { driver }) => {
    // ARRANGE
    const person = await signInWithAccess({ driver, access });

    // ACT
    const responses = [
      await driver.saveSettings({ changes: { maxReviews: 5 } }),
      await driver.saveMemory({ about: "organization", text: "- Be brief." }),
      await driver.saveMemory({ about: "contributors/dana", text: "- Be kind." }),
      await driver.approvePerson(person),
      await driver.removeApproval(person),
      await driver.saveRole({ person, repository: null, role: "admin" }),
      await driver.saveRole({ person, repository: shop, role: "manager" }),
    ];

    const statuses = responses.map(({ status }) => status);

    // ASSERT
    expect(statuses).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should look the same for a closed repository and one without the app", async ({ driver }) => {
    // ARRANGE
    await signInWithAccess({ driver, access: "admin" });

    // ACT
    const closed = await driver.saveSettings({ repository: api, changes: { maxReviews: 5 } });
    const missing = await driver.saveSettings({ repository: "acme/x", changes: { maxReviews: 5 } });
    const closedText = await closed.text();
    const missingText = await missing.text();

    // ASSERT
    expect([closed.status, missing.status]).toEqual([404, 404]);
    expect(closedText).toBe(missingText);
    expect(driver.listCommits()).toEqual([]);
  });
});

describe("the button in the main comment", () => {
  it.for(roles)(
    "should start a review for a developer or a manager: %s",
    async (access, { driver }) => {
      // ARRANGE
      const isAllowed = access !== "read" && access !== "triage";
      const pull = driver.createPull({ labeledBy: driver.admin });
      await signInWithAccess({ driver, access });

      // ACT
      const response = await driver.pressButton({ pull });
      const text = await response.text();

      // ASSERT
      expect(response.status).toBe(isAllowed ? 302 : 403);
      expect(text).toBe(isAllowed ? "" : "Your role doesn't let you start reviews.");
      expect(driver.listRuns()).toHaveLength(isAllowed ? 1 : 0);
    },
  );

  it("should do nothing in a repository that the person can't open", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ repository: api, labeledBy: driver.admin });
    await signInWithAccess({ driver, access: "admin" });

    // ACT
    const response = await driver.pressButton({ pull });

    // ASSERT
    expect(response.status).toBe(404);
    expect(driver.listRuns()).toEqual([]);
  });
});

function toRoleName(access: AccessTestModel) {
  switch (access) {
    case "maintain":
    case "admin":
      return "manager";
    case "write":
      return "developer";
    default:
      return "viewer";
  }
}

async function signInWithAccess({ driver, access }: Visit) {
  const person = driver.createPerson({ login: "dana" });
  driver.setAccess({ person, repository: shop, access });
  driver.createApproval(person);
  await driver.signIn({ person });
  return person;
}

function createBothRepositories(driver: TestDriver) {
  for (const [index, repository] of [shop, api].entries()) {
    driver.createPull({ repository });
    driver.createRun({ pull: { repository, number: 7 } });
    driver.createMetrics({ repository });
    driver.createMemory({ about: repository });
    driver.createPreparation({ repository });
    driver.setSettings({ repository, changes: { maxReviews: 3 + index } });
  }

  for (const about of ["organization", "contributors/dana", "contributors/sam"]) {
    driver.createMemory({ about });
  }
}
