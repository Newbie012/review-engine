import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

const first = {
  "engine/server.ts": "one",
  "engine/old.ts": "old",
  ".github/workflows/review.yml": "one",
  ".github/workflows/old.yml": "old",
};

const second = {
  "engine/server.ts": "two",
  "engine/old.ts": null,
  ".github/workflows/review.yml": "two",
  ".github/workflows/old.yml": null,
};

const own = {
  "app.json": "ours",
  "memory/organization.md": "ours",
  ".github/workflows/ours.yml": "ours",
};

describe("sync", () => {
  it("should open a PR with the newest version and keep what the home has", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.updateHome(own);
    const version = await driver.createVersion(second);

    // ACT
    const { pull } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toEqual({
      title: expect.stringContaining(`update the reviewer to ${version.slice(0, 7)}`),
      files: { ...own, "engine/server.ts": "two", ".github/workflows/review.yml": "two" },
    });
  });

  it.for(["", "n"])("should send nothing after the answer '%s'", async (answer, { driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion(second);

    // ACT
    const { pull, output } = await driver.runSync({ answer });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("engine/server.ts");
    expect(output).toContain("Nothing was sent.");
  });

  it("should skip versions and go back to an older one", async ({ driver }) => {
    // ARRANGE
    const version = await driver.createVersion(first);
    await driver.createVersion({ "engine/server.ts": "in between" });
    await driver.applyVersionToHome(await driver.createVersion({ "engine/server.ts": "newest" }));

    // ACT
    const { pull } = await driver.runSync({ version, answer: "y" });

    // ASSERT
    expect(pull?.files).toEqual(first);
  });

  it("should update the open PR when it runs again", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion(second);
    await driver.runSync({ answer: "y" });
    const version = await driver.createVersion({ "engine/server.ts": "three" });

    // ACT
    const { pull } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull?.title).toContain(version.slice(0, 7));
    expect(pull?.files).toMatchObject({ "engine/server.ts": "three" });
  });

  it("should send the right title on the run after a failed one", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion(second);
    await driver.runSync({ answer: "y" });
    const version = await driver.createVersion({ "engine/server.ts": "three" });
    await driver.disablePullEdits();
    await driver.runSync({ answer: "y" });
    await driver.enablePullEdits();

    // ACT
    const { pull } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull?.title).toContain(version.slice(0, 7));
    expect(pull?.files).toMatchObject({ "engine/server.ts": "three" });
  });

  it("should stop when the branch is still there without a PR", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createHomeBranch({ "work.ts": "ours" });
    await driver.createVersion(second);

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });
    const files = await driver.readHomeBranch();

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("It still has the branch update-reviewer");
    expect(files).toEqual({ ...first, "work.ts": "ours" });
  });

  it("should stop when someone changed the engine while the PR is open", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion({ "engine/server.ts": "two" });
    await driver.runSync({ answer: "y" });
    await driver.updateHome({ "engine/old.ts": "changed there" });
    await driver.createVersion({ "engine/server.ts": "three" });

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull?.files).toMatchObject({ "engine/server.ts": "two" });
    expect(output).toContain("someone changed it");
  });

  it("should say that the home already has the version", async ({ driver }) => {
    // ARRANGE
    const version = await driver.createVersion(first);
    await driver.applyVersionToHome(version);
    await driver.createVersion({ "metrics/1.json": "{}" });

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain(`already has version ${version.slice(0, 7)}`);
  });

  it.for([
    { name: "the engine", file: "engine/server.ts" },
    { name: "a workflow", file: ".github/workflows/review.yml" },
  ])("should stop when someone changed $name in the home", async ({ file }, { driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.updateHome({ [file]: "changed there" });
    await driver.createVersion(second);

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("someone changed it");
  });

  it("should stop when it would replace a workflow of the home", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.updateHome({ ".github/workflows/lint.yml": "ours" });
    await driver.createVersion({ ".github/workflows/lint.yml": "new" });

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("It has its own .github/workflows/lint.yml");
  });

  it.for([
    { place: "a file", file: "engine/server.ts", text: "for GLOBEX" },
    { place: "the name of a file", file: "engine/globex.ts", text: "one" },
    { place: "a file with an umlaut", file: "engine/server.ts", text: "for MÜLLER" },
    { place: "the name of a file with an umlaut", file: "engine/müller.ts", text: "one" },
  ])("should stop when $place has a blocked name", async ({ file, text }, { driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion({ [file]: text });
    await driver.writeNames(["Globex", "müller"]);

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("This version has names from");
  });

  it("should stop without a list of blocked names", async ({ driver }) => {
    // ARRANGE
    await driver.applyVersionToHome(await driver.createVersion(first));
    await driver.createVersion(second);
    await driver.writeNames([]);

    // ACT
    const { pull, output } = await driver.runSync({ answer: "y" });

    // ASSERT
    expect(pull).toBeNull();
    expect(output).toContain("Put the names that no other organization may see");
  });
});
