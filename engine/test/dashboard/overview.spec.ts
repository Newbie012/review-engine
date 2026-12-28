import { describe, expect } from "vitest";
import { generateSentFindingTestModel } from "../glossary.ts";
import { it, type TestDriver } from "../test-driver.ts";

type Time = { daysAgo: number; hours: number };

const path = "/?repository=acme/shop";

describe("overview", () => {
  it("should count this period only, and compare it with the one before", async ({ driver }) => {
    // ARRANGE
    createReviews(driver);

    // ACT
    await driver.openPage({ person: driver.admin, path });
    const tabs = driver.listPageTabs();
    const findings = driver.readPage();
    await driver.pressOnPage("Resolved");
    const resolved = driver.readPage();
    await driver.pressOnPage("Reviews");
    const reviews = driver.readPage();
    await driver.pressOnPage("Time per review");
    const time = driver.readPage();
    await driver.pressOnPage("Cost");
    const cost = driver.readPage();

    // ASSERT
    expect(tabs).toEqual(
      expect.arrayContaining([
        "Findings 2",
        "Resolved 50%",
        "Reviews 2",
        "Time per review 2.0 min",
        "Cost $2.00",
      ]),
    );

    expect(findings).toContain("50% reproduced, 0% compared to the 7 days before");
    expect(resolved).toContain("1 of 2 findings");
    expect(reviews).toContain("of 1 pull request, +100% compared to the 7 days before");
    expect(time).toContain("longest 2.0 min, 0% compared to the 7 days before");
    expect(cost).toContain("$2.00 each PR, +100% compared to the 7 days before");
  });

  it("should put each review on its day, by how it ended", async ({ driver }) => {
    // ARRANGE
    createReviews(driver);

    // ACT
    await driver.openPage({ person: driver.admin, path });
    await driver.pressOnPage("Reviews");
    const [names, ...rows] = driver.readPageTable("Reviews");

    // ASSERT
    expect(names).toEqual(["From", "Good to merge", "Needs a fix", "Don't merge", "Didn't finish"]);

    expect(rows.slice(-2)).toEqual([
      [toDay(1), "0", "0", "1", "0"],
      [toDay(0), "1", "0", "0", "0"],
    ]);
  });

  it("should split each figure by day, over all PRs", async ({ driver }) => {
    // ARRANGE
    const usage = { seconds: 60, turns: 10, cost: 3, inputTokens: 900, outputTokens: 70 };
    createReviews(driver);

    driver.createMetrics({
      number: 8,
      finishedAt: toNoon(1),
      score: 4,
      findings: [1, 2].map((number) => generateSentFindingTestModel({ number })),
      resolved: [],
      usage,
    });

    // ACT
    await driver.openPage({ person: driver.admin, path });
    const findings = driver.readPageTable("Findings").at(-2);
    await driver.pressOnPage("Resolved");
    const resolved = driver.readPageTable("Resolved").at(-2);
    await driver.pressOnPage("Reviews");
    const reviews = driver.readPageTable("Reviews").at(-2);
    await driver.pressOnPage("Time per review");
    const time = driver.readPageTable("Time per review").at(-2);
    await driver.pressOnPage("Cost");
    const cost = driver.readPageTable("Cost").at(-2);

    // ASSERT
    expect(findings).toEqual([toDay(1), "1", "2", "1"]);
    expect(resolved).toEqual([toDay(1), "1", "3"]);
    expect(reviews).toEqual([toDay(1), "1", "0", "1", "0"]);
    expect(time).toEqual([toDay(1), "1.5 min"]);
    expect(cost).toEqual([toDay(1), "$4.00"]);
    expect(driver.readPage()).toContain("$2.50 each PR");
  });

  it("should compare with nothing when there was nothing before", async ({ driver }) => {
    // ARRANGE
    driver.createMetrics({ finishedAt: toNoon(0) });

    // ACT
    await driver.openPage({ person: driver.admin, path });
    await driver.pressOnPage("Reviews");

    // ASSERT
    expect(driver.readPage()).toContain("of 1 pull request");
    expect(driver.readPage()).not.toContain("compared");
  });

  it("should have figures before the first review", async ({ driver }) => {
    // ACT
    await driver.openPage({ person: driver.admin, path });
    const tabs = driver.listPageTabs();

    // ASSERT
    expect(tabs).toEqual(
      expect.arrayContaining([
        "Findings 0",
        "Resolved –",
        "Reviews 0",
        "Time per review –",
        "Cost $0.00",
      ]),
    );
  });

  it("should hide the cost from someone who doesn't manage the repository", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    driver.setAccess({ person, repository: "acme/shop", access: "write" });
    createReviews(driver);

    // ACT
    await driver.openPage({ person, path });

    // ASSERT
    expect(driver.listPageTabs()).toContain("Reviews 2");
    expect(driver.readPage()).not.toContain("Cost");
    expect(driver.readPage()).not.toContain("$");
  });

  it.for([
    { days: 7, parts: 7, first: 6, last: 0 },
    { days: 30, parts: 30, first: 29, last: 0 },
    { days: 90, parts: 13, first: 89, last: 5 },
  ])("should split $days days into $parts parts that end today", async (example, { driver }) => {
    // ARRANGE
    const { days, parts, first, last } = example;

    // ACT
    await driver.openPage({ person: driver.admin, path: `${path}&days=${days}` });
    const [, ...rows] = driver.readPageTable("Findings");
    const names = rows.map(([name]) => name);

    // ASSERT
    expect(names).toHaveLength(parts);
    expect(names[0]).toBe(toDay(first));
    expect(names.at(-1)).toBe(toDay(last));
  });

  it("should count midnight only for the day that it starts", async ({ driver }) => {
    // ARRANGE
    const finishedAt = toDate({ daysAgo: 0, hours: 0 }).toISOString();
    driver.createMetrics({ finishedAt, score: 5 });

    // ACT
    await driver.openPage({ person: driver.admin, path });
    await driver.pressOnPage("Reviews");
    const rows = driver.readPageTable("Reviews").slice(-2);

    // ASSERT
    expect(rows).toEqual([
      [toDay(1), "0", "0", "0", "0"],
      [toDay(0), "1", "0", "0", "0"],
    ]);
  });

  it("should end the last week today", async ({ driver }) => {
    // ACT
    await driver.openPage({ person: driver.admin, path: `${path}&days=90` });
    await driver.openPageHint(toDay(5));

    // ASSERT
    expect(driver.readPage()).toContain(`${toDay(5)} – ${toDay(0)} Nothing`);
  });

  it.for([{ days: 7 }, { days: 30 }, { days: 90 }])(
    "should compare $days days with just as many before",
    async ({ days }, { driver }) => {
      // ARRANGE
      [0, 2 * days - 1, 2 * days].forEach((daysAgo) => {
        const finishedAt = toDate({ daysAgo, hours: 0 }).toISOString();
        driver.createMetrics({ run: `${daysAgo}-1`, finishedAt });
      });

      // ACT
      await driver.openPage({ person: driver.admin, path: `${path}&days=${days}` });
      await driver.pressOnPage("Reviews");

      // ASSERT
      expect(driver.readPage()).toContain(
        `of 1 pull request, 0% compared to the ${days} days before`,
      );
    },
  );
});

function createReviews(driver: TestDriver) {
  const usage = { seconds: 120, turns: 10, cost: 1, inputTokens: 900, outputTokens: 70 };

  const findings = [
    generateSentFindingTestModel({ number: 1, severity: "major" }),
    generateSentFindingTestModel({ number: 2, severity: "nitpick", proof: "" }),
  ];

  const found = { score: 2, findings, resolved: [], usage };
  const fixed = { score: 5, findings: [], resolved: [1], usage };

  driver.createMetrics({ run: "1-1", finishedAt: toNoon(9), ...found });
  driver.createMetrics({ run: "2-1", finishedAt: toNoon(1), ...found });
  driver.createMetrics({ run: "3-1", finishedAt: toNoon(0), ...fixed });
}

function toNoon(daysAgo: number): string {
  return toDate({ daysAgo, hours: 12 }).toISOString();
}

function toDay(daysAgo: number): string {
  const date = toDate({ daysAgo, hours: 0 });
  return date.toLocaleDateString("en", { month: "short", day: "numeric" });
}

function toDate({ daysAgo, hours }: Time): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hours);
}
