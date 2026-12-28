import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it } from "../test-driver.ts";

describe("button in the main comment", () => {
  it("should ask who pressed it", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const response = await driver.pressButton({ pull });

    // ASSERT
    expect(response.headers.get("location")).toContain("https://github.com/login/oauth/authorize");
    expect(driver.listRuns()).toEqual([]);
  });

  it("should add the label to a PR without it, which starts the first review", async ({
    driver,
  }) => {
    // ARRANGE
    const pull = driver.createPull();
    await driver.signIn({ person: driver.admin });

    // ACT
    await driver.pressButton({ pull });

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(driver.listRuns()).toMatchObject([{ trigger: "review" }]);
  });

  it("should review again and go back to the PR", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.signIn({ person: driver.admin });

    // ACT
    const response = await driver.pressButton({ pull });

    // ASSERT
    expect(response.headers.get("location")).toBe("https://github.com/acme/shop/pull/7");

    expect(driver.listRuns()).toMatchObject([
      {
        trigger: "again",
        pull: { repository: "acme/shop", number: 7 },
        startedBy: driver.admin.login,
      },
    ]);
  });

  it("should refuse a stranger", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    const stranger = driver.createPerson({ login: "stranger" });

    // ACT
    const signIn = await driver.signIn({ person: stranger });
    await driver.pressButton({ pull });

    // ASSERT
    expect(signIn.status).toBe(403);
    expect(driver.listRuns()).toEqual([]);
  });
});
