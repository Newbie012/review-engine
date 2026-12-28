import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it } from "../test-driver.ts";

const repository = "octocat/tools";

describe("repositories of another account", () => {
  it.for([
    { name: "in the list", accounts: ["Octocat"], isReviewed: true },
    { name: "missing from the list", accounts: ["someone-else"], isReviewed: false },
  ])("should start a review when the account is $name", async (example, { driver }) => {
    // ARRANGE
    driver.addAccounts(example.accounts);
    driver.createRepository({ name: repository });
    const pull = driver.createPull({ repository });

    // ACT
    await driver.addLabel({ pull, by: driver.admin });
    const reviewed = driver.listRuns().map(({ pull }) => pull.repository);

    // ASSERT
    expect(reviewed).toEqual(example.isReviewed ? [repository] : []);
  });

  it("should be ignored without a list, also when an admin tags the reviewer", async ({
    driver,
  }) => {
    // ARRANGE
    driver.createRepository({ name: repository });
    const pull = driver.createPull({ repository });

    // ACT
    await driver.commentOnPull({ pull, by: driver.admin, text: `@${app.name} look` });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
    expect(driver.listComments({ pull })).toMatchObject([{ reactions: [] }]);
  });

  it("should review a new PR of someone who opted in", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });

    // ACT
    const pull = await driver.openPull({ repository, author: driver.admin });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", pull: { repository } }]);
  });

  it("should be in the dashboard next to the others", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });
    driver.createRepository({ name: "stranger/tools" });
    driver.createPull({ repository, number: 4 });
    driver.createPull({ number: 7 });
    driver.createPreparation({ repository });
    await driver.signIn({ person: driver.admin });

    // ACT
    const { repositories, openPulls, prepared } = await driver.readDashboard();

    // ASSERT
    expect(repositories).toEqual(["acme/shop", "acme/api", repository]);
    expect(prepared).toEqual([repository]);

    expect(openPulls).toMatchObject([
      { repository: "acme/shop", number: 7 },
      { repository, number: 4 },
    ]);
  });

  it("should leave the dashboard when their account suspends the app", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });
    driver.disableAccount("octocat");
    await driver.signIn({ person: driver.admin });

    // ACT
    const { repositories } = await driver.readDashboard();

    // ASSERT
    expect(repositories).toEqual(["acme/shop", "acme/api"]);
  });

  it("should follow a person's access there", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.setAccess({ person, repository, access: "maintain" });
    await driver.signIn({ person });

    // ACT
    const { roles } = await driver.readDashboard();

    // ASSERT
    expect(roles).toEqual({ [repository]: "manager" });
  });

  it("should review again with the button", async ({ driver }) => {
    // ARRANGE
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });
    const pull = driver.createPull({ repository, labeledBy: driver.admin });
    await driver.signIn({ person: driver.admin });

    // ACT
    await driver.pressButton({ pull });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ trigger: "again", pull: { repository } }]);
  });
});
