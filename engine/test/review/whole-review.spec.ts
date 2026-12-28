import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { generateFindingTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

describe("life of a PR", () => {
  it("should go from an opened PR to a review, an answer and a lesson", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;

    // ACT
    const pull = await driver.openPull({ author: admin });
    await driver.runNextWorkflow({ answer: { findings: [generateFindingTestModel()] } });
    const [finding] = driver.listLineComments({ pull });
    const reviewed = driver.findStatus({ pull });

    await driver.replyToComment({ pull, by: admin, text: "It's on purpose.", to: finding });
    await driver.runNextWorkflow({ answer: { fixed: [1], note: "Nothing is left." } });
    const answered = driver.findStatus({ pull });

    await driver.mergePull({ pull, by: admin });

    await driver.runNextWorkflow({
      answer: {
        memory: { organization: "", repository: "- Shoes can be free (#7).", contributor: "" },
      },
    });

    const learned = await driver.findMemory({ about: pull.repository });
    const metrics = await driver.listMetrics();
    const modes = metrics.map(({ mode }) => mode);

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([app.name]);
    expect(reviewed).toMatchObject({ state: "failure", description: "3/5" });
    expect(answered).toMatchObject({ state: "success", description: "5/5" });
    expect(learned).toBe("- Shoes can be free (#7).");
    expect(modes).toEqual(["review", "reply", "learn"]);
  });

  it("should be the same when a developer labels it and presses the button", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const developer = driver.createPerson({ login: "dana" });
    const pull = driver.createPull({ labeledBy: developer });
    driver.setAccess({ person: developer, repository: pull.repository, access: "write" });
    driver.createApproval(developer);
    await driver.signIn({ person: developer });

    // ACT
    await driver.pressButton({ pull });
    await driver.runNextWorkflow({});
    await driver.commentOnPull({ pull, by: admin, text: `@${app.name} why?` });
    await driver.runNextWorkflow({ answer: { answer: "Because." } });
    await driver.mergePull({ pull, by: admin });
    await driver.runNextWorkflow({});
    const metrics = await driver.listMetrics();
    const modes = metrics.map(({ mode }) => mode);

    // ASSERT
    expect(modes).toEqual(["review", "reply", "learn"]);
  });

  it("should start when an admin tags the reviewer, whoever added the label", async ({
    driver,
  }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ labeledBy: stranger });

    // ACT
    await driver.commentOnPull({ pull, by: driver.admin, text: `@${app.name} have a look` });
    await driver.runNextWorkflow({});

    // ASSERT
    expect(driver.findStatus({ pull })).toMatchObject({ state: "success", description: "5/5" });
  });

  it("should learn nothing from a PR that a stranger labeled", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });
    const pull = driver.createPull({ labeledBy: stranger });

    // ACT
    await driver.mergePull({ pull, by: stranger });
    await driver.runNextWorkflow({});
    const metrics = await driver.listMetrics();

    // ASSERT
    expect(metrics).toEqual([]);
  });
});
