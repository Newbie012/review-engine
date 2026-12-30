import { beforeEach, describe, expect } from "vitest";
import { createServer } from "../../src/server/server.ts";
import { appInfo } from "../fakes/github.ts";
import type {
  GuestsTestModel,
  PersonTestModel,
  PullTestModel,
  RateTestModel,
} from "../glossary.ts";
import { it, signInAsAdmin, type TestDriver, toDay } from "../test-driver.ts";

const repository = "acme/shop";
const once: RateTestModel = { count: 1, unit: "hour" };

type LimitExample = {
  name: string;
  limits: Partial<GuestsTestModel>;
  saved: { number: number; isByOther?: boolean };
  isStarted: boolean;
};

const cannotReview: { name: string; pull: Partial<PullTestModel> }[] = [
  { name: "a draft", pull: { isDraft: true } },
  { name: "a PR that isn't from a fork", pull: { isFork: false } },
  { name: "a PR into another branch", pull: { into: "old" } },
];

describe("PR of a guest", () => {
  beforeEach<{ driver: TestDriver }>(({ driver }) => driver.turnOnGuests());

  it("should get a review once it opens", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toMatchObject([
      { trigger: "review", pull: { repository, number: 7 }, startedBy: "gina" },
    ]);

    expect(driver.listLabels({ pull: { repository, number: 7 } })).toEqual([]);

    expect(driver.listLog()).toEqual([
      { person: "gina", repository, number: 7, kind: "guest", outcome: "started" },
    ]);
  });

  it("should get a review once it's ready", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true, isDraft: true });

    // ACT
    await driver.markPullReady({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should get a review when a maintainer marks it as ready", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true, isDraft: true });

    // ACT
    await driver.markPullReady({ pull, by: driver.createPerson({ login: "maintainer" }) });

    // ASSERT
    expect(driver.listRuns()).toMatchObject([{ trigger: "review", startedBy: "gina" }]);
  });

  it.for(cannotReview)("should get none for $name", async ({ pull }, { driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });

    // ACT
    await openPull(driver, author, pull);

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get none from someone who isn't on the list", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });

    // ACT
    await openPull(driver, driver.createPerson({ login: "stranger" }), {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get none from someone who took the name of a guest", async ({ driver }) => {
    // ARRANGE
    const person = driver.createGuest({ login: "gina" });
    driver.renamePerson({ person, login: "gina-shoes" });

    // ACT
    await openPull(driver, driver.createPerson({ login: "gina" }), {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get none from someone with an approval, who has their own rules", async ({
    driver,
  }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    driver.createApproval(author);

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get one review for several pushes in a row", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = await openPull(driver, author, {});

    // ACT
    await driver.pushToPull({ pull, by: author });
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should get a review for a later push", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true });
    driver.createGuestReviews([{ repository, number: 7, guest: author.id, minutesAgo: 3 }]);

    // ACT
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should get none for a push by someone else", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true });

    // ACT
    await driver.pushToPull({ pull, by: driver.createPerson({ login: "stranger" }) });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get none for a push to a PR with the label", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true, labeledBy: driver.admin });

    // ACT
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it.for([
    { accounts: ["octocat"], runs: 1 },
    { accounts: ["someone-else"], runs: 0 },
  ])("should start $runs runs for octocat with $accounts", async (example, { driver }) => {
    // ARRANGE
    driver.addAccounts(example.accounts);
    driver.createRepository({ name: "octocat/tools" });
    const author = driver.createGuest({ login: "gina" });

    // ACT
    await openPull(driver, author, { repository: "octocat/tools" });

    // ASSERT
    expect(driver.listRuns()).toHaveLength(example.runs);
  });

  it("should get none when the guest adds the label", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true });

    // ACT
    await driver.addLabel({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should get none when the guest tags the reviewer or presses the button", async ({
    driver,
  }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const pull = driver.createPull({ author, isFork: true });
    await driver.setEarlierSession(author);

    // ACT
    await driver.commentOnPull({ pull, by: author, text: "@review-owl have a look" });
    const { status } = await driver.pressButton({ pull });

    // ASSERT
    expect(status).toBe(302);
    expect(driver.listRuns()).toEqual([]);
  });

  it.for<LimitExample>([
    { name: "this PR", limits: { perPull: 1 }, saved: { number: 7 }, isStarted: false },
    { name: "another PR", limits: { perPull: 1 }, saved: { number: 8 }, isStarted: true },
    { name: "this guest", limits: { perGuest: once }, saved: { number: 8 }, isStarted: false },
    {
      name: "another guest",
      limits: { perGuest: once },
      saved: { number: 8, isByOther: true },
      isStarted: true,
    },
    {
      name: "all guests",
      limits: { together: once },
      saved: { number: 8, isByOther: true },
      isStarted: false,
    },
  ])("should count the limit of $name", async ({ limits, saved, isStarted }, { driver }) => {
    // ARRANGE
    driver.setGuests(limits);
    const author = driver.createGuest({ login: "gina" });
    const other = driver.createGuest({ login: "otto" });
    const guest = saved.isByOther ? other.id : author.id;
    driver.createGuestReviews([{ repository, number: saved.number, guest, minutesAgo: 59 }]);

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toHaveLength(isStarted ? 1 : 0);
    expect(driver.listLog()).toMatchObject([{ outcome: isStarted ? "started" : "limited" }]);
  });

  it.for([
    { most: 3, name: "of one PR", saved: { number: 7, minutesAgo: 61 }, isSameGuest: true },
    { most: 5, name: "for one guest", saved: { number: 8, minutesAgo: 1439 }, isSameGuest: true },
    {
      most: 10,
      name: "for all guests",
      saved: { number: 8, minutesAgo: 1439 },
      isSameGuest: false,
    },
  ])(
    "should start at most $most reviews $name at first",
    async ({ most, saved, isSameGuest }, { driver }) => {
      // ARRANGE
      const author = driver.createGuest({ login: "gina" });
      const guest = isSameGuest ? author.id : driver.createGuest({ login: "otto" }).id;
      const reviews = Array.from({ length: most }, () => ({ repository, guest, ...saved }));

      // ACT
      driver.createGuestReviews(reviews.slice(1));
      const pull = await openPull(driver, author, {});
      const before = driver.listRuns().length;
      driver.createGuestReviews(reviews);
      await driver.pushToPull({ pull, by: author });

      // ASSERT
      expect(before).toBe(1);
      expect(driver.listRuns()).toHaveLength(1);
      expect(driver.listLog()).toMatchObject([{ outcome: "started" }, { outcome: "limited" }]);
    },
  );

  it.for([
    { unit: "hour" as const, hours: 1 },
    { unit: "day" as const, hours: 24 },
    { unit: "week" as const, hours: 7 * 24 },
    { unit: "month" as const, hours: 30 * 24 },
  ])("should count again after a $unit", async ({ unit, hours }, { driver }) => {
    // ARRANGE
    driver.setGuests({ perGuest: { count: 1, unit } });
    const author = driver.createGuest({ login: "gina" });
    const review = { repository, number: 8, guest: author.id };

    // ACT
    driver.createGuestReviews([{ ...review, minutesAgo: hours * 60 - 1 }]);
    const pull = await openPull(driver, author, {});
    const before = driver.listRuns().length;
    driver.createGuestReviews([{ ...review, minutesAgo: hours * 60 + 1 }]);
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(before).toBe(0);
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should forget a review after 90 days", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });

    driver.createGuestReviews(
      [89, 91].map((days) => {
        return { repository, number: days, guest: author.id, minutesAgo: days * 24 * 60 };
      }),
    );

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(JSON.parse(driver.readHomeFile("guest-reviews.json") ?? "")).toMatchObject([
      { number: 89 },
      { number: 7 },
    ]);
  });

  it("should count for the same PR also after the unit", async ({ driver }) => {
    // ARRANGE
    driver.setGuests({ perPull: 1 });
    const author = driver.createGuest({ login: "gina" });
    driver.createGuestReviews([
      { repository, number: 7, guest: author.id, minutesAgo: 60 * 24 * 60 },
    ]);

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it.for([
    { name: "more", limit: { count: 2, unit: "hour" as const }, runs: 1 },
    { name: "less", limit: { count: 1, unit: "week" as const }, runs: 0 },
  ])("should let one guest have $name than the others", async ({ limit, runs }, { driver }) => {
    // ARRANGE
    driver.setGuests({ perGuest: { count: limit.unit === "hour" ? 1 : 9, unit: "hour" } });
    const author = driver.createGuest({ login: "gina", limit });
    driver.createGuestReviews([{ repository, number: 8, guest: author.id, minutesAgo: 59 }]);

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toHaveLength(runs);
  });

  it("should keep to the limit of all guests also with a higher one of their own", async ({
    driver,
  }) => {
    // ARRANGE
    driver.setGuests({ together: once });
    const author = driver.createGuest({ login: "gina", limit: { count: 9, unit: "hour" } });
    driver.createGuestReviews([{ repository, number: 8, guest: author.id, minutesAgo: 59 }]);

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it.for([
    { perGuest: { count: 5, unit: "year" } },
    { perGuest: { unit: "day" } },
    { perGuest: 5 },
    { together: { count: 1001, unit: "month" } },
    { perPull: { count: 3, unit: "day" } },
    { perPull: "three" },
  ])("should start nothing with %j as a limit", async (limits, { driver }) => {
    // ARRANGE
    driver.setGuests(limits as Partial<GuestsTestModel>);

    // ACT
    await openPull(driver, driver.createGuest({ login: "gina" }), {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should allow up to 1000 reviews", async ({ driver }) => {
    // ARRANGE
    driver.setGuests({ perPull: 1000, together: { count: 1000, unit: "month" } });

    // ACT
    await openPull(driver, driver.createGuest({ login: "gina" }), {});

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it.for([
    { lastDay: toDay({ daysFromNow: 1 }), runs: 1 },
    { lastDay: toDay({ daysFromNow: 0 }), runs: 1 },
    { lastDay: toDay({ daysFromNow: -1 }), runs: 0 },
    { lastDay: "soon", runs: 0 },
  ])("should start $runs runs when the last day is $lastDay", async (example, { driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina", lastDay: example.lastDay });

    // ACT
    await openPull(driver, author, {});

    // ASSERT
    expect(driver.listRuns()).toHaveLength(example.runs);
  });

  it("should keep to the limit when many open at the same moment", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    const numbers = Array.from({ length: 20 }, (_, index) => index + 1);

    // ACT
    await Promise.allSettled(numbers.map((number) => openPull(driver, author, { number })));

    // ASSERT
    expect(driver.listRuns()).toHaveLength(5);
    expect(JSON.parse(driver.readHomeFile("guest-reviews.json") ?? "")).toHaveLength(5);
  });

  it("should not count a review that couldn't start", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });
    driver.setStartBroken(true);

    // ACT
    await openPull(driver, author, {}).catch(() => {});

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
    expect(JSON.parse(driver.readHomeFile("guest-reviews.json") ?? "")).toEqual([]);
  });

  it("should get one review with polling, also after a restart", async ({ driver }) => {
    // ARRANGE
    driver.usePolling({ minutesAgo: 1 });
    const author = driver.createGuest({ login: "gina" });
    await openPull(driver, author, {});
    await driver.pollEvents();

    // ACT
    await driver.restartServer();
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });
});

describe("without guests in app.json", () => {
  it("should ignore a list that is still in the settings", async ({ driver }) => {
    // ARRANGE
    const author = driver.createGuest({ login: "gina" });

    // ACT
    const pull = await openPull(driver, author, {});
    await driver.pushToPull({ pull, by: author });

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
    expect(driver.listLog()).toEqual([]);
    expect(driver.readHomeFile("guest-reviews.json")).toBeUndefined();
  });

  it("should not send a list that is still in the settings", async ({ driver }) => {
    // ARRANGE
    await signInAsAdmin({ driver });
    driver.createGuest({ login: "gina" });

    // ACT
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings).not.toHaveProperty("guests");
  });

  it.for(["guest", ["guest"], ["guests", "more"]])(
    "should refuse to start with %j as features",
    (features) => {
      // ACT
      const start = () => createServer({ ...appInfo, features: features as string[] });

      // ASSERT
      expect(start).toThrow('"features" in app.json is');
    },
  );
});

function openPull(driver: TestDriver, author: PersonTestModel, pull: Partial<PullTestModel>) {
  return driver.openPull({ author, isFork: true, ...pull });
}
