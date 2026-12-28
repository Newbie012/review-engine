import { describe, expect } from "vitest";
import { it, toCommitAuthor } from "../test-driver.ts";

const text = `# What the reviewer learned

One rule per line.

## Decided

- Shoes come in pairs (#7).
- A \`size\` is a number. An old shoe can have a text such as "42.5" (#7, #12).

## Worth checking

- A sale that ends today.
`;

describe("memory", () => {
  it("should be in sections of rules, each with its PRs", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/memory?repository=acme/shop" });
    const tabs = driver.listPageTabs();
    const decided = driver.listPageItems();
    await driver.pressOnPage("Worth checking");
    const worthChecking = driver.listPageItems();

    // ASSERT
    expect(tabs).toEqual(["Decided 2", "Worth checking 1"]);

    expect(decided).toEqual([
      "Shoes come in pairs #7",
      'A size is a number An old shoe can have a text such as "42.5". #7 #12',
    ]);

    expect(worthChecking).toEqual(["A sale that ends today"]);
  });

  it("should have rules without a section, and PRs of several repositories", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({
      about: "organization",
      text: "- Be kind (acme/shop#7, acme/api#9).\n",
    });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/memory" });

    // ASSERT
    expect(driver.listPageTabs()).toEqual(["Rules 1"]);
    expect(driver.listPageItems()).toEqual(["Be kind shop#7 api#9"]);
  });

  it("should not say that it learns about people when that is off", async ({ driver }) => {
    // ARRANGE
    driver.disablePeopleMemory();
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.setAccess({ person, repository: "acme/shop", access: "write" });
    driver.createMemory({ about: "contributors/dana", text: "\n" });

    // ACT
    await driver.openPage({ person, path: "/memory" });

    // ASSERT
    expect(driver.readPage()).toContain("There is nothing here that you can read.");
  });

  it("should still show what it remembers about people when that is off", async ({ driver }) => {
    // ARRANGE
    driver.disablePeopleMemory();
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.setAccess({ person, repository: "acme/shop", access: "write" });
    driver.createMemory({ about: "contributors/dana", text: "- Forgets the size.\n" });

    // ACT
    await driver.openPage({ person, path: "/memory" });

    // ASSERT
    expect(driver.listPageItems()).toEqual(["Forgets the size"]);
  });

  it.for(["organization", "contributors/some-one", "acme/shop.js"])(
    "should save a change to %s",
    async (about, { driver }) => {
      // ARRANGE
      driver.createRepository({ name: "acme/shop.js" });
      driver.createMemory({ about, text: "- An old rule.\n" });
      await driver.openPage({ person: driver.admin, path: `/memory?memory=${about}` });

      // ACT
      await driver.pressOnPage("Edit");
      await driver.writeOnPage({ label: "Rules", text: "- A new rule." });
      await driver.pressOnPage("Save");

      // ASSERT
      expect(driver.listPageItems()).toEqual(["A new rule"]);

      expect(driver.listCommits()).toMatchObject([
        { path: `memory/${about}.md`, author: toCommitAuthor(driver.admin) },
      ]);
    },
  );

  it("should keep the text when someone else changed it in the meantime", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "organization", text: "- An old rule.\n" });
    await driver.openPage({ person: driver.admin, path: "/memory" });
    await driver.pressOnPage("Edit");
    driver.createMemory({ about: "organization", text: "- By someone else.\n" });

    // ACT
    await driver.writeOnPage({ label: "Rules", text: "- A new rule." });
    await driver.pressOnPage("Save");

    // ASSERT
    expect(driver.readPage()).toContain("It changed while you were editing.");
    expect(driver.readPage()).toContain("- A new rule.");
    expect(driver.listCommits()).toEqual([]);
  });

  it("should only be readable for someone who can't change it", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createMemory({ about: "contributors/dana", text: "- Forgets the price.\n" });

    // ACT
    await driver.openPage({ person, path: "/memory" });

    // ASSERT
    expect(driver.listPageItems()).toEqual(["Forgets the price"]);
    await expect(driver.pressOnPage("Edit")).rejects.toThrow('There is no "Edit" to press.');
  });
});
