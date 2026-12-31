import { beforeEach, describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it, signInAsAdmin, type TestDriver, toCommitAuthor, toDay } from "../test-driver.ts";

const limits = {
  perPull: 2,
  perGuest: { count: 4, unit: "week" },
  together: { count: 20, unit: "month" },
};

const first = {
  perPull: 3,
  perGuest: { count: 5, unit: "day" },
  together: { count: 10, unit: "day" },
};

describe("guests in the settings", () => {
  beforeEach<{ driver: TestDriver }>(({ driver }) => driver.turnOnGuests());
  beforeEach(signInAsAdmin);

  it.for([{}, { lastDay: "2099-01-31" }])(
    "should add a guest with %j",
    async (terms, { driver }) => {
      // ARRANGE
      const { login, id } = driver.createPerson({ login: "gina" });

      // ACT
      const response = await driver.addGuest({ login, ...terms });
      const { settings } = await driver.readDashboard();

      // ASSERT
      expect(response.status).toBe(201);
      expect(settings.guests).toEqual({ ...first, people: [{ login, id, ...terms }] });

      expect(driver.listCommits()).toMatchObject([
        { message: "Add gina as a guest", author: toCommitAuthor(driver.admin) },
      ]);
    },
  );

  it("should not add a guest twice", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createGuest({ login: "gina", lastDay: "2099-01-31" });

    // ACT
    const response = await driver.addGuest({ login, lastDay: toDay({ daysFromNow: 90 }) });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("gina is a guest already.");
    expect(settings.guests?.people).toEqual([{ login, id, lastDay: "2099-01-31" }]);
  });

  it("should have a guest once when admins add them at the same time", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createPerson({ login: "gina" });
    const pauses = Array.from({ length: 20 }, (_, index) => index);

    // ACT
    await Promise.all(
      pauses.map(async (pause) => {
        await new Promise((resolve) => setTimeout(resolve, pause));
        await driver.addGuest({ login });
      }),
    );

    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login, id }]);
  });

  it("should change the last day and the limit of one guest", async ({ driver }) => {
    // ARRANGE
    const gina = driver.createGuest({ login: "gina", lastDay: "2026-01-31" });
    const otto = driver.createGuest({ login: "otto", lastDay: "2026-01-31" });
    const terms = { lastDay: "2027-03-31", limit: limits.perGuest };

    // ACT
    const changed = await driver.changeGuest(gina, terms);
    await driver.changeGuest(otto, {});
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(changed.status).toBe(200);

    expect(settings.guests?.people).toEqual([
      { login: "gina", id: gina.id, ...terms },
      { login: "otto", id: otto.id },
    ]);
  });

  it("should not change someone who isn't a guest", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "gina" });

    // ACT
    const { status } = await driver.changeGuest(person, {});

    // ASSERT
    expect(status).toBe(404);
  });

  it.for(["2027-02-30", "31.03.2027", ""])(
    "should refuse %j as the last day",
    async (lastDay, { driver }) => {
      // ARRANGE
      const guest = driver.createGuest({ login: "gina" });

      // ACT
      const added = await driver.addGuest({ login: "gina", lastDay });
      const changed = await driver.changeGuest(guest, { lastDay });

      // ASSERT
      expect([added.status, changed.status]).toEqual([400, 400]);
      expect(driver.listCommits()).toEqual([]);
    },
  );

  it("should refuse a limit without a unit", async ({ driver }) => {
    // ARRANGE
    const guest = driver.createGuest({ login: "gina" });

    // ACT
    const { status } = await driver.changeGuest(guest, { limit: { count: 5 } });

    // ASSERT
    expect(status).toBe(400);
  });

  it("should suggest people with commits, but not bots", async ({ driver }) => {
    // ARRANGE
    const gina = driver.createPerson({ login: "gina" });
    const otto = driver.createPerson({ login: "otto" });
    driver.createRepository({ name: "acme/old", isArchived: true });
    driver.addCommits({ person: otto, count: 4 });
    driver.addCommits({ person: gina, count: 3 });
    driver.addCommits({ person: gina, repository: "acme/api", count: 2 });
    driver.addCommits({
      person: driver.createPerson({ login: "sam" }),
      repository: "acme/old",
      count: 9,
    });
    driver.addCommits({
      person: driver.createPerson({ login: "renovate[bot]", kind: "Bot" }),
      count: 9,
    });

    // ACT
    const response = await driver.readGuestCandidates();

    // ASSERT
    expect(await response.json()).toEqual([
      { login: "gina", id: gina.id, commits: 5 },
      { login: "otto", id: otto.id, commits: 4 },
    ]);
  });

  it("should suggest the first 100 of a repository", async ({ driver }) => {
    // ARRANGE
    for (let count = 101; count > 0; count -= 1) {
      driver.addCommits({ person: driver.createPerson({ login: `person-${count}` }), count });
    }

    // ACT
    const response = await driver.readGuestCandidates();

    // ASSERT
    expect(await response.json()).toHaveLength(100);
  });

  it("should remove a guest", async ({ driver }) => {
    // ARRANGE
    const gina = driver.createGuest({ login: "gina" });
    const otto = driver.createGuest({ login: "otto" });

    // ACT
    const removed = await driver.removeGuest(gina);
    const again = await driver.removeGuest(gina);
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect([removed.status, again.status]).toEqual([200, 404]);
    expect(settings.guests?.people).toEqual([{ login: "otto", id: otto.id }]);
  });

  it("should save the limits and keep the people", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createGuest({ login: "gina" });

    // ACT
    await driver.saveGuestLimits(limits);
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests).toEqual({ ...limits, people: [{ login, id }] });
  });

  it.for([
    {},
    { ...limits, perPull: 0 },
    { ...limits, perGuest: { count: 1001, unit: "day" } },
    { ...limits, perGuest: { count: 1.5, unit: "day" } },
    { ...limits, together: { count: 1, unit: "year" } },
    { ...limits, together: 5 },
  ])("should refuse %j as limits", async (wrong, { driver }) => {
    // ACT
    const { status } = await driver.saveGuestLimits(wrong);

    // ASSERT
    expect(status).toBe(400);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should not have someone who has an approval", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    const guest = driver.createGuest({ login: "gina" });

    // ACT
    const refused = await Promise.all([driver.addGuest(person), driver.addGuest(driver.admin)]);
    await driver.approvePerson(guest);
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(refused.map(({ status }) => status)).toEqual([400, 400]);
    expect(settings.guests?.people).toEqual([]);
  });

  it("should be there only for admins", async ({ driver }) => {
    // ARRANGE
    const person = driver.createPerson({ login: "dana" });
    driver.createApproval(person);
    const guest = driver.createGuest({ login: "gina" });
    await driver.setEarlierSession(person);

    // ACT
    const { settings } = await driver.readDashboard();

    const answers = await Promise.all([
      driver.addGuest(guest),
      driver.changeGuest(guest, {}),
      driver.removeGuest(guest),
      driver.saveGuestLimits(limits),
      driver.readGuestCandidates(),
    ]);

    // ASSERT
    expect(settings).not.toHaveProperty("guests");
    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403]);
  });
});

describe("settings without guests in app.json", () => {
  beforeEach(signInAsAdmin);

  it("should answer like for an address that doesn't exist", async ({ driver }) => {
    // ARRANGE
    const guest = driver.createGuest({ login: "gina" });

    const missing = await driver.sendRequest({
      method: "POST",
      path: "/api/nothing",
      body: {},
      origin: app.site,
    });

    const nothing = [missing.status, await missing.text()];

    // ACT
    const answers = await Promise.all([
      driver.addGuest(guest),
      driver.addGuest({ login: "not a login" }),
      driver.changeGuest(guest, {}),
      driver.removeGuest(guest),
      driver.saveGuestLimits({}),
      driver.readGuestCandidates(),
    ]);

    const texts = await Promise.all(
      answers.map(async (answer) => [answer.status, await answer.text()]),
    );

    // ASSERT
    expect(texts).toEqual(Array(6).fill(nothing));
    expect(driver.listCommits()).toEqual([]);
  });

  it("should keep a list that is still there when someone gets an approval", async ({ driver }) => {
    // ARRANGE
    const guest = driver.createGuest({ login: "gina" });

    // ACT
    await driver.approvePerson(guest);
    const { guests } = JSON.parse(driver.readHomeFile("settings.json") ?? "");

    // ASSERT
    expect(guests.people).toEqual([{ login: "gina", id: guest.id }]);
  });
});
