import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

const shop = "acme/shop";

describe("the steps that prepare a repository", () => {
  it.for([
    { name: "found in the repository", isPrepared: true },
    { name: "missing", isPrepared: false },
  ])("should be $name", async ({ isPrepared }, { driver }) => {
    // ARRANGE
    driver.createPreparation({ repository: isPrepared ? shop : "acme/api" });
    await driver.signIn({ person: driver.admin });

    // ACT
    const response = await driver.readPreparation({ repository: shop });
    const preparation = await response.json();

    // ASSERT
    expect(preparation).toEqual({ isPrepared });
  });

  it("should be found in a repository of another account", async ({ driver }) => {
    // ARRANGE
    const repository = "octocat/tools";
    driver.addAccounts(["octocat"]);
    driver.createRepository({ name: repository });
    driver.createPreparation({ repository });
    await driver.signIn({ person: driver.admin });

    // ACT
    const response = await driver.readPreparation({ repository });
    const preparation = await response.json();

    // ASSERT
    expect(preparation).toEqual({ isPrepared: true });
  });

  it.for([
    { access: "none", status: 404 },
    { access: "write", status: 403 },
    { access: "maintain", status: 200 },
  ] as const)("should be for repo managers only: $access", async (example, { driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.setAccess({ person, repository: shop, access: example.access });
    driver.createApproval(person);
    await driver.signIn({ person });

    // ACT
    const response = await driver.readPreparation({ repository: shop });

    // ASSERT
    expect(response.status).toBe(example.status);
  });

  it("should not count as missing when GitHub doesn't show the files", async ({ driver }) => {
    // ARRANGE
    driver.createPreparation({ repository: shop });
    driver.closeFiles({ repository: shop });
    await driver.signIn({ person: driver.admin });

    // ACT
    const response = await driver.readPreparation({ repository: shop });

    // ASSERT
    expect(response.ok).toBe(false);
  });
});
