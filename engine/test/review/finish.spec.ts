import { describe, expect } from "vitest";
import { app, HOME_COMMIT } from "../fakes/github.ts";
import { generateFindingTestModel } from "../glossary.ts";
import { it } from "../test-driver.ts";

const later = "2999-01-01T00:00:00Z";

describe("end of a review", () => {
  it("should write its first comment when there is nothing to fix", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const { conclusion } = await driver.runWorkflow({ trigger: "review", pull });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(conclusion).toBe("success");
    expect(comment).toMatchObject({ title: "Good to merge · 5/5", picture: "5" });
    expect(comment?.text).toContain("Nothing is left.");
    expect(comment?.text).toContain("Summary\n\nSells shoes in the shop.");
    expect(comment?.text).not.toContain("What I checked");
    expect(driver.listComments({ pull })).toHaveLength(1);
    expect(driver.listLineComments({ pull })).toEqual([]);
    expect(status).toMatchObject({ state: "success", description: "5/5" });
  });

  it("should offer the button again when the first review breaks", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    const { conclusion } = await driver.runWorkflow({ trigger: "review", pull, isBroken: true });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(conclusion).toBe("failure");
    expect(status).toMatchObject({ state: "error", description: "The review didn't finish" });
    expect(comment?.title).toBe("No score yet");
    expect(comment?.text).toContain("The last review didn't finish.");
    expect(comment?.button?.label).toBe("Review again");
  });

  it("should keep the last score when a later review breaks", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull, findings: [generateFindingTestModel()] });

    // ACT
    const { conclusion } = await driver.runWorkflow({ trigger: "review", pull, isBroken: true });
    const comment = driver.findMainComment({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(conclusion).toBe("failure");
    expect(status).toMatchObject({ state: "error", description: "The review didn't finish" });
    expect(comment?.title).toBe("Needs a fix · 3/5");
    expect(comment?.text).toContain("The last review didn't finish.");
    expect(comment?.button?.label).toBe("Review again");
  });

  it("should number the findings, and list them by how much they matter", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull, findings: [generateFindingTestModel({ line: 12 })] });
    const earlier = driver.listLineComments({ pull }).length;

    // ACT
    await driver.runWorkflow({
      trigger: "review",
      pull,
      answer: {
        findings: [
          generateFindingTestModel({ severity: "nitpick", title: "A typo", line: 12, proof: "" }),
          generateFindingTestModel({ title: "A shoe has no size" }),
          generateFindingTestModel({
            title: "No test",
            line: 40,
            proof: "",
            rule: "CONTRIBUTING.md",
          }),
        ],
      },
    });

    const onLines = driver.listLineComments({ pull }).slice(earlier);
    const outsideTheDiff = driver.listComments({ pull }).at(-1);

    // ASSERT
    const moderate = `<img align="middle" height="18" alt="Moderate" src="${app.pictures}/moderate.png">`;
    const nitpick = `<img align="middle" height="18" alt="Nitpick" src="${app.pictures}/nitpick.png">`;

    expect(onLines).toMatchObject([
      {
        path: "src/shoe.ts",
        line: 11,
        text: `${moderate}\n\n**2. A shoe has no size**\n\nIt isn't set.\n\n<details><summary><h6>See reproduction</h6></summary>\n\n\`price(shoe)\` fails\n\n</details>`,
      },
      {
        path: "src/shoe.ts",
        line: 12,
        text: `${nitpick}\n\n**4. A typo**\n\nIt isn't set.`,
      },
    ]);

    expect(outsideTheDiff?.text).toBe(
      `\`src/shoe.ts:40\`\n\n${moderate}\n\n**3. No test**\n\nIt isn't set.\n\n<sub>Asked for in \`CONTRIBUTING.md\`</sub>`,
    );
  });

  it("should lay out the main comment", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({
      trigger: "review",
      pull,
      answer: {
        note: "One bug is left.",
        checked: ["A shoe has a size", "An empty shop opens"],
        findings: [generateFindingTestModel()],
      },
    });

    const markdown = driver
      .findMainComment({ pull })
      ?.markdown.replaceAll(app.pictures, "PICTURES")
      .replaceAll(app.site, "SITE");

    // ASSERT
    expect(markdown).toMatchInlineSnapshot(`
      "## <img align="left" height="72" alt="" src="PICTURES/3.png"><a href="SITE/again/acme/shop/7"><picture><source media="(prefers-color-scheme: dark)" srcset="PICTURES/again-dark.png"><img align="right" height="26" alt="Review again" src="PICTURES/again-light.png"></picture></a>Needs a fix · 3/5

      One bug is left.<br clear="left">

      ### 📝 Summary

      Sells shoes in the shop.

      <details><summary><h3>🔍 What I checked</h3></summary>

      - A shoe has a size
      - An empty shop opens

      </details>"
    `);
  });

  it("should show a ring that stands still when the first review didn't finish", async ({
    driver,
  }) => {
    // ARRANGE
    driver.setLook("rings");
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, isBroken: true });

    const comment = driver.findMainComment({ pull });

    // ASSERT
    expect(comment).toMatchObject({ title: "No score yet", picture: "empty" });
    expect(comment?.button?.label).toBe("Review again");
    expect(driver.readRing("empty")).toEqual(["No score yet", "No score yet"]);
  });

  it.for([
    { score: 1, answer: { rejected: true } },
    { score: 2, answer: { findings: [generateFindingTestModel({ severity: "major" })] } },
    { score: 3, answer: { findings: [generateFindingTestModel({ severity: "moderate" })] } },
    { score: 4, answer: { findings: [generateFindingTestModel({ severity: "nitpick" })] } },
    { score: 5, answer: {} },
  ])(
    "should draw the words for $score/5 next to the ring",
    async ({ score, answer }, { driver }) => {
      // ARRANGE
      driver.setLook("rings");
      const pull = driver.createPull({ labeledBy: driver.admin });

      // ACT
      await driver.runWorkflow({ trigger: "review", pull, answer });
      const comment = driver.findMainComment({ pull });

      // ASSERT
      const [verdict] = comment?.title.split(" · ") ?? [];
      const words = `${verdict} · Score ${score} of 5`;
      expect(comment).toMatchObject({ title: `${verdict} · ${score}/5`, picture: String(score) });
      expect(driver.readRing(String(score))).toEqual([words, words]);
    },
  );

  it("should load the rings from its home when there is no address", async ({ driver }) => {
    // ARRANGE
    driver.removePicturesAddress();
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const markdown = driver.findMainComment({ pull })?.markdown;

    // ASSERT
    const rings = `https://github.com/${app.repository}/raw/${HOME_COMMIT}/engine/src/dashboard/public/rings`;
    expect(markdown).toContain(`src="${rings}/5-light.svg"`);
    expect(markdown).toContain(`srcset="${rings}/5-dark.svg"`);
    expect(markdown).toContain(`src="${rings}/again-light.svg"`);
  });

  it("should load the rings from the engine when its home has no copy", async ({ driver }) => {
    // ARRANGE
    driver.removePicturesAddress();
    driver.setEngineAddress("https://github.com/octocat/engine/raw/c0ffee/engine");
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const markdown = driver.findMainComment({ pull })?.markdown;

    // ASSERT
    const rings = "https://github.com/octocat/engine/raw/c0ffee/engine/src/dashboard/public/rings";
    expect(markdown).toContain(`src="${rings}/5-light.svg"`);
    expect(markdown).not.toContain(`${app.repository}/raw/`);
  });

  it("should use rings and words instead of other pictures", async ({ driver }) => {
    // ARRANGE
    driver.setLook("rings");
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({
      trigger: "review",
      pull,
      answer: { note: "One bug is left.", findings: [generateFindingTestModel({ proof: "" })] },
    });

    const markdown = driver
      .findMainComment({ pull })
      ?.markdown.replaceAll(app.pictures, "PICTURES")
      .replaceAll(app.site, "SITE");

    const [finding] = driver.listLineComments({ pull });
    const text = finding?.text.replaceAll(app.pictures, "PICTURES");

    // ASSERT
    expect(markdown).toMatchInlineSnapshot(`
      "<a href="SITE/again/acme/shop/7"><picture><source media="(prefers-color-scheme: dark)" srcset="PICTURES/again-dark.svg"><img align="right" height="32" alt="Review again" src="PICTURES/again-light.svg"></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="PICTURES/3-dark.svg"><img height="64" alt="Needs a fix · 3/5" src="PICTURES/3-light.svg"></picture>

      One bug is left.

      ### 📝 Summary

      Sells shoes in the shop."
    `);

    expect(driver.readRing("again")).toEqual(["Review again", "Review again"]);
    expect(driver.readRing("continue")).toEqual(["Continue", "Continue"]);

    expect(driver.readRing("major")).toEqual(["Major", "Major"]);
    expect(driver.readRing("moderate")).toEqual(["Moderate", "Moderate"]);
    expect(driver.readRing("nitpick")).toEqual(["Nitpick", "Nitpick"]);

    expect(text).toMatchInlineSnapshot(`
      "<picture><source media="(prefers-color-scheme: dark)" srcset="PICTURES/moderate-dark.svg"><img align="middle" height="20" alt="Moderate" src="PICTURES/moderate-light.svg"></picture>

      **1. A shoe has no price**

      It isn't set.

      <sub>Not tested</sub>"
    `);
  });

  it.for([
    { name: "a major problem", answer: { severity: "major" }, score: 2 },
    {
      name: "a major problem without a proof",
      answer: { severity: "major", proof: "" },
      score: 3,
    },
    { name: "only nitpicks", answer: { severity: "nitpick" }, score: 4 },
  ] as const)("should give $score/5 for $name", async ({ answer, score }, { driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.reviewPull({ pull, findings: [generateFindingTestModel(answer)] });
    const status = driver.findStatus({ pull });

    // ASSERT
    const state = score === 4 ? "success" : "failure";
    expect(status).toMatchObject({ state, description: `${score}/5` });
  });

  it("should give 1/5 for a wrong approach", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, answer: { rejected: true } });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(status).toMatchObject({ state: "failure", description: "1/5" });
  });

  it("should close a fixed finding and resolve only its own thread", async ({ driver }) => {
    // ARRANGE
    const other = driver.createPerson({ login: "other-reviewer[bot]", kind: "Bot" });
    const pull = driver.createPull({ labeledBy: driver.admin });
    driver.createLineComment({ pull, author: other, text: "A bug." });

    await driver.reviewPull({
      pull,
      findings: [
        generateFindingTestModel({ title: "Fixed later" }),
        generateFindingTestModel({ title: "Still open", severity: "nitpick" }),
      ],
    });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, answer: { fixed: [1] } });
    const threads = driver.listLineComments({ pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(threads).toMatchObject([
      { text: "A bug.", isResolved: false },
      { text: expect.stringContaining("**1. Fixed later**"), isResolved: true },
      { text: expect.stringContaining("**2. Still open**"), isResolved: false },
    ]);

    expect(status).toMatchObject({ state: "success", description: "4/5" });
  });

  it("should hide a fixed finding when the app can't change code", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    const pull = driver.createPull({ labeledBy: driver.admin });

    await driver.reviewPull({
      pull,
      findings: [
        generateFindingTestModel({ title: "Fixed later" }),
        generateFindingTestModel({ title: "Still open" }),
      ],
    });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull, answer: { fixed: [1] } });

    // ASSERT
    expect(driver.listLineComments({ pull })).toMatchObject([
      { isHidden: true, isResolved: false },
      { isHidden: false, isResolved: false },
    ]);
  });
});

describe("answers to comments", () => {
  it("should be in the thread and in the conversation", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });
    await driver.reviewPull({ pull, findings: [generateFindingTestModel()] });
    const [finding] = driver.listLineComments({ pull });

    const question = driver.createLineComment({
      pull,
      author: admin,
      text: "Why?",
      repliesTo: finding?.id ?? null,
    });

    // ACT
    await driver.runWorkflow({
      trigger: "reply",
      pull,
      commentedAt: later,
      answer: { replies: [{ commentId: question.id, body: "Right." }], answer: "It runs on 17." },
    });

    const reply = driver.listLineComments({ pull }).at(-1);
    const comment = driver.listComments({ pull }).at(-1);
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(reply).toMatchObject({ text: "Right.", repliesTo: finding?.id });
    expect(comment?.text).toBe("It runs on 17.");
    expect(status).toMatchObject({ state: "failure", description: "3/5" });
  });

  it("should not count as a review", async ({ driver }) => {
    // ARRANGE
    driver.setSettings({ repository: "acme/shop", changes: { maxReviews: 2 } });
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.reviewPull({ pull });
    await driver.runWorkflow({ trigger: "reply", pull, commentedAt: later });

    // ACT
    await driver.runWorkflow({ trigger: "review", pull });
    const status = driver.findStatus({ pull });

    // ASSERT
    expect(status).toMatchObject({ state: "success", description: "5/5" });
  });

  it("should be a thumbs-up when a comment needs no words", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;
    const pull = driver.createPull({ labeledBy: admin });
    const comment = driver.createLineComment({ pull, author: admin, text: "Thanks." });

    // ACT
    await driver.runWorkflow({
      trigger: "review",
      pull,
      answer: { replies: [{ commentId: comment.id, body: "" }] },
    });

    // ASSERT
    expect(comment.reactions).toEqual(["+1"]);
    expect(driver.listLineComments({ pull })).toEqual([comment]);
  });

  it.for([
    {
      name: "not repeat one for a comment that the last review already read",
      commentedAt: "2020-01-01T00:00:00Z",
      modes: ["review"],
    },
    {
      name: "come for a comment that was written later",
      commentedAt: later,
      modes: ["review", "reply"],
    },
  ])("should $name", async ({ commentedAt, modes }, { driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    await driver.runWorkflow({ trigger: "review", pull });

    // ACT
    await driver.runWorkflow({ trigger: "reply", pull, commentedAt });
    const metrics = await driver.listMetrics();
    const savedModes = metrics.map(({ mode }) => mode);

    // ASSERT
    expect(savedModes).toEqual(modes);
  });

  it("should come for a comment that was written while a review started", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    const run = await driver.startRun({ trigger: "review", pull });
    const commentedAt = new Date().toISOString().replace(/\.\d+/, "");
    await driver.finishRun({ run });

    // ACT
    await driver.runWorkflow({ trigger: "reply", pull, commentedAt });
    const metrics = await driver.listMetrics();
    const savedModes = metrics.map(({ mode }) => mode);

    // ASSERT
    expect(savedModes).toEqual(["review", "reply"]);
  });
});
