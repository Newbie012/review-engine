import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

describe("sign-in page", () => {
  it("should be there for someone who is signed out", async ({ driver }) => {
    // ACT
    await driver.openPage({ path: "/pulls" });

    // ASSERT
    expect(driver.readPage()).toBe("review-owl Sign in with GitHub");
    expect(driver.readPageTitle()).toBe("review-owl");
  });

  it("should show the logo when the app has rings", async ({ driver }) => {
    // ARRANGE
    driver.setLook("rings");

    // ACT
    await driver.openPage({ path: "/" });

    // ASSERT
    expect(driver.listPagePictures()).toEqual(["/rings/logo-light.svg"]);
    expect(driver.listPageIcons()).toEqual(["/rings/logo-light.svg", "/rings/logo-dark.svg"]);
  });

  it.for(["rings", undefined])(
    "should show the organization's own logo with the look %s",
    async (look, { driver }) => {
      // ARRANGE
      const logo = "data:image/svg+xml,%3Csvg/%3E";
      driver.setLogo({ logo, look });

      // ACT
      await driver.openPage({ path: "/" });

      // ASSERT
      expect(driver.listPagePictures()).toEqual([logo]);
      expect(driver.listPageIcons()).toEqual([logo]);
    },
  );

  it("should tell someone who was signed out while the page was open", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    await driver.openPage({ person, path: "/settings" });
    await driver.signOut();

    // ACT
    await driver.pressOnPage("Review my PRs automatically");

    // ASSERT
    expect(driver.readPage()).toContain("You are signed out. Sign in again in another tab.");
  });

  it("should not be there for someone without a repository", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);

    // ACT
    await driver.openPage({ person, path: "/" });

    // ASSERT
    expect(driver.readPage()).toContain("You can't open any repository that review-owl reviews.");
  });
});
