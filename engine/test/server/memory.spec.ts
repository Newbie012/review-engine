import { beforeEach, describe, expect } from "vitest";
import { it, signInAsAdmin, toCommitAuthor } from "../test-driver.ts";

describe("memory in the dashboard", () => {
  beforeEach(signInAsAdmin);

  it("should save what an admin writes about a repository", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- Shoes come in pairs.\n" });
    const { memories } = await driver.readDashboard();

    // ACT
    await driver.saveMemory({
      about: "acme/shop",
      text: "- Shoes come in pairs.\n- “Größe” is the size.",
      version: memories["acme/shop"]?.sha,
    });

    const text = await driver.findMemory({ about: "acme/shop" });

    // ASSERT
    expect(text).toBe("- Shoes come in pairs.\n- “Größe” is the size.\n");

    expect(driver.listCommits()).toEqual([
      {
        path: "memory/acme/shop.md",
        message: "Edit the memory of acme/shop",
        author: toCommitAuthor(driver.admin),
      },
    ]);
  });

  it("should not overwrite what the reviewer learned in the meantime", async ({ driver }) => {
    // ARRANGE
    driver.createMemory({ about: "acme/shop", text: "- Old.\n" });
    const { memories } = await driver.readDashboard();
    driver.createMemory({ about: "acme/shop", text: "- Old.\n- New.\n" });

    // ACT
    const response = await driver.saveMemory({
      about: "acme/shop",
      text: "- Mine.",
      version: memories["acme/shop"]?.sha,
    });

    const text = await driver.findMemory({ about: "acme/shop" });

    // ASSERT
    expect(response.status).toBe(409);
    expect(text).toBe("- Old.\n- New.\n");
  });

  it("should refuse a contributor whose name points to another file", async ({ driver }) => {
    // ACT
    const about = "contributors/..%2F..%2Fprepare";
    const response = await driver.saveMemory({ about, text: "- Be brief." });

    // ASSERT
    expect(response.status).toBe(400);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should keep a rule about someone that names an archived repository", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.createRepository({ name: "acme/old", isArchived: true });
    driver.setAccess({ person, repository: "acme/old", access: "write" });
    const text = "- Test empty lists (acme/old#6).\n";
    driver.createMemory({ about: "contributors/dana", text });

    // ACT
    await driver.signIn({ person });
    const { memories, repositories } = await driver.readDashboard();

    // ASSERT
    expect(memories["contributors/dana"]?.text).toBe(text);
    expect(repositories).toEqual([]);
  });

  it.for(["organization", "contributors/stranger"])(
    "should save the first rules for %s",
    async (about, { driver }) => {
      // ACT
      await driver.saveMemory({ about, text: "- Be kind." });
      const text = await driver.findMemory({ about });

      // ASSERT
      expect(text).toBe("- Be kind.\n");
    },
  );
});
