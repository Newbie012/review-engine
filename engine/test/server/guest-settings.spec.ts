import { beforeEach, describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it, signInAsAdmin, type TestDriver, toCommitAuthor, toDay } from "../test-driver.ts";

const limits = { perPull: 2, perHourEach: 4, perHour: 8, perDay: 20 };
const first = { perPull: 3, perHourEach: 3, perHour: 6, perDay: 10 };

describe("guests in the settings", () => {
  beforeEach<{ driver: TestDriver }>(({ driver }) => driver.turnOnGuests());
  beforeEach(signInAsAdmin);

  it("should add a guest, as a commit by the admin", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createPerson({ login: "gina" });

    // ACT
    const response = await driver.addGuest({ login });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(response.status).toBe(201);
    expect(settings.guests).toEqual({ ...first, people: [{ login, id }] });

    expect(driver.listCommits()).toMatchObject([
      { message: "Add gina as a guest", author: toCommitAuthor(driver.admin) },
    ]);
  });

  it("should have a guest once, also when added again", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createGuest({ login: "gina" });

    // ACT
    await driver.addGuest({ login });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login, id }]);
  });

  it("should change the last day when someone is added again", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.createGuest({ login: "gina", lastDay: "2026-01-31" });
    const lastDay = toDay({ daysFromNow: 0 });

    // ACT
    await driver.addGuest({ login, lastDay });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login, id, lastDay }]);
  });

  it.for([toDay({ daysFromNow: -1 }), "2027-02-30", "31.03.2027", ""])(
    "should refuse %j as the last day",
    async (lastDay, { driver }) => {
      // ARRANGE
      const { login } = driver.createPerson({ login: "gina" });

      // ACT
      const { status } = await driver.addGuest({ login, lastDay });

      // ASSERT
      expect(status).toBe(400);
      expect(driver.listCommits()).toEqual([]);
    },
  );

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
    { ...limits, perHour: 101 },
    { ...limits, perHour: 1.5 },
    { ...limits, perDay: 0 },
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
      driver.removeGuest(guest),
      driver.saveGuestLimits(limits),
    ]);

    // ASSERT
    expect(settings).not.toHaveProperty("guests");
    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403]);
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
      driver.removeGuest(guest),
      driver.saveGuestLimits({}),
    ]);

    const texts = await Promise.all(
      answers.map(async (answer) => [answer.status, await answer.text()]),
    );

    // ASSERT
    expect(texts).toEqual([nothing, nothing, nothing, nothing]);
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
