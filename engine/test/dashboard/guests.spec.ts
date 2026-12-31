import { beforeEach, describe, expect } from "vitest";
import { it, type TestDriver, toDay } from "../test-driver.ts";

describe("guests on the settings page", () => {
  beforeEach<{ driver: TestDriver }>(({ driver }) => driver.turnOnGuests());

  it("should add someone for 90 days, and remove them", async ({ driver }) => {
    // ARRANGE
    driver.createPerson({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await addGuestOnPage(driver, "@gina");
    const { settings } = await driver.readDashboard();
    const added = driver.listPageItems();
    await driver.pressOnPage("Remove the guest gina");

    // ASSERT
    expect(settings.guests?.people).toMatchObject([
      { login: "gina", lastDay: toDay({ daysFromNow: 90 }) },
    ]);

    expect(added).toEqual([expect.stringMatching(/^gina ?5 a day ?Until \w+ \d+, \d{4}$/)]);
    expect(driver.listPageItems()).toEqual([]);
  });

  it("should suggest people from outside with open PRs", async ({ driver }) => {
    // ARRANGE
    const author = driver.createPerson({ login: "gina" });
    driver.createPull({ number: 1, author, isFork: true });
    driver.createPull({ number: 2, author, isFork: true });
    driver.createPull({ number: 3, author: driver.createPerson({ login: "sam" }) });
    driver.createPull({ number: 4, author: driver.createGuest({ login: "otto" }), isFork: true });
    driver.createPull({ number: 5, author: driver.admin, isFork: true });
    const bot = driver.createPerson({ login: "renovate[bot]" });
    driver.createPull({ number: 6, author: bot, isFork: true });
    const approved = driver.createPerson({ login: "dana" });
    driver.createApproval(approved);
    driver.createPull({ number: 7, author: approved, isFork: true });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Add a guest");

    // ASSERT
    expect(driver.listPageOptions()).toEqual([expect.stringMatching(/^gina ?2 open PRs$/)]);
  });

  it("should suggest people with open PRs first, then those with the most commits", async ({
    driver,
  }) => {
    // ARRANGE
    const zoe = driver.createPerson({ login: "zoe" });
    driver.addCommits({ person: driver.createPerson({ login: "amy" }), count: 1 });
    driver.addCommits({ person: zoe, count: 3 });
    driver.addCommits({ person: driver.createPerson({ login: "sam" }), count: 7 });
    driver.addCommits({ person: driver.createGuest({ login: "otto" }), count: 5 });
    driver.addCommits({ person: driver.admin, count: 9 });
    driver.createPull({ number: 1, author: zoe, isFork: true });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Add a guest");

    // ASSERT
    expect(driver.listPageOptions()).toEqual([
      expect.stringMatching(/^zoe ?1 open PR$/),
      expect.stringMatching(/^sam ?7 commits$/),
      expect.stringMatching(/^amy ?1 commit$/),
    ]);
  });

  it("should say that it's loading the people to suggest", async ({ driver }) => {
    // ARRANGE
    driver.blockGuestCandidates();

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.listPageStatuses()).toContain("Loading…");
  });

  it("should change the last day and the limit", async ({ driver }) => {
    // ARRANGE
    const { id } = driver.createGuest({ login: "gina", lastDay: "2026-01-31" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.selectOnPage({ label: "Last day of gina", option: "In 30 days" });
    await driver.selectOnPage({ label: "Limit of gina", option: "1 a week" });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([
      { login: "gina", id, lastDay: toDay({ daysFromNow: 30 }), limit: { count: 1, unit: "week" } },
    ]);
  });

  it("should go back to no end and the default limit", async ({ driver }) => {
    // ARRANGE
    const limit = { count: 1, unit: "week" } as const;
    const { id } = driver.createGuest({ login: "gina", lastDay: "2099-01-31", limit });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.selectOnPage({ label: "Last day of gina", option: "No end" });
    await driver.selectOnPage({ label: "Limit of gina", option: "Default" });
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login: "gina", id }]);
    expect(driver.listPageItems()).toEqual([expect.stringMatching(/^gina ?5 a day ?No end$/)]);
  });

  it("should take any day and any limit", async ({ driver }) => {
    // ARRANGE
    const { id } = driver.createGuest({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.selectOnPage({ label: "Last day of gina", option: "Custom…" });
    await driver.writeOnPage({ label: "Last day", text: "2099-01-31" });
    await driver.pressOnPage("Save");
    await driver.selectOnPage({ label: "Limit of gina", option: "Custom…" });
    await driver.writeOnPage({ label: "Reviews", text: "7" });
    await driver.selectOnPage({ label: "Unit of: Reviews", option: "a month" });
    await driver.pressOnPage("Save");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([
      { login: "gina", id, lastDay: "2099-01-31", limit: { count: 7, unit: "month" } },
    ]);

    expect(driver.listPageItems()).toEqual([
      expect.stringMatching(/^gina ?7 a month ?Until Jan 31, 2099$/),
    ]);
  });

  it("should start a custom choice from what the guest has now", async ({ driver }) => {
    // ARRANGE
    const terms = { lastDay: "2099-01-31", limit: { count: 7, unit: "month" } } as const;
    const { id } = driver.createGuest({ login: "gina", ...terms });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.selectOnPage({ label: "Last day of gina", option: "Custom…" });
    await driver.pressOnPage("Save");
    await driver.selectOnPage({ label: "Limit of gina", option: "Custom…" });
    await driver.pressOnPage("Save");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login: "gina", id, ...terms }]);
  });

  it("should change nothing after Cancel", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.selectOnPage({ label: "Limit of gina", option: "Custom…" });
    await driver.writeOnPage({ label: "Reviews", text: "7" });
    await driver.pressOnPage("Cancel");

    // ASSERT
    expect(driver.listPageItems()).toEqual([expect.stringMatching(/^gina ?5 a day ?No end$/)]);
    expect(driver.listCommits()).toEqual([]);
  });

  it("should say whose last day is over", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "otto", lastDay: "2026-01-31" });
    driver.createGuest({ login: "sam", lastDay: "2027-02-30" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.listPageItems()).toEqual([
      expect.stringMatching(/^otto ?5 a day ?Ended Jan 31, 2026$/),
      expect.stringMatching(/^sam ?5 a day ?Ended$/),
    ]);
  });

  it("should keep the last day of someone who is a guest already", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await addGuestOnPage(driver, "gina");

    // ASSERT
    expect(driver.readPage()).toContain("gina is a guest already.");
    expect(driver.listPageItems()).toEqual([expect.stringMatching(/^gina ?5 a day ?No end$/)]);
  });

  it("should say why someone can't be a guest", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await addGuestOnPage(driver, "nobody");

    // ASSERT
    expect(driver.readPage()).toContain("nobody isn't a person on GitHub.");
  });

  it("should wait with other changes until one is saved, and show it at once", async ({
    driver,
  }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.selectOnPage({ label: "Limit of gina", option: "1 a week" });
    const locks = driver.listPageLocks();

    // ASSERT
    expect(driver.listPageItems()).toEqual([expect.stringMatching(/^gina ?1 a week ?Saving…/)]);

    expect(locks).toEqual([
      "Add a guest",
      "Limit of gina",
      "Last day of gina",
      "Remove the guest gina",
    ]);
  });

  it("should change the limits for everyone", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.pressOnPage("Change limits");
    await driver.writeOnPage({ label: "One PR", text: "1" });
    await driver.writeOnPage({ label: "Each guest", text: "2" });
    await driver.selectOnPage({ label: "Unit of: All guests", option: "an hour" });
    await driver.pressOnPage("Save limits");

    // ASSERT
    expect(driver.readPage()).toContain(
      "At most 1 review of one PR, 2 a day for each guest, and 10 an hour for all of them.",
    );
  });

  it("should not call a discarded change saved", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });
    await driver.pressOnPage("Change limits");
    await driver.writeOnPage({ label: "One PR", text: "1" });
    await driver.pressOnPage("Save limits");
    const saved = driver.readPage();

    // ACT
    await driver.pressOnPage("Change limits");
    await driver.writeOnPage({ label: "One PR", text: "7" });
    await driver.pressOnPage("Discard");

    // ASSERT
    expect(saved).toContain("Saved.");
    expect(driver.readPage()).not.toContain("Saved.");
    expect(driver.readPage()).toContain("At most 1 review of one PR");
  });

  it("should say why the limits weren't saved, until they're discarded", async ({ driver }) => {
    // ARRANGE
    const message = "The dashboard didn't get an answer.";
    await driver.openPage({ person: driver.admin, path: "/settings" });
    await driver.pressOnPage("Change limits");
    driver.stopServer();

    // ACT
    await driver.pressOnPage("Save limits");
    const failed = driver.readPage();
    await driver.pressOnPage("Discard");
    await driver.pressOnPage("Change limits");

    // ASSERT
    expect(failed).toContain(message);
    expect(driver.readPage()).not.toContain(message);
  });

  it("should wait with other limits until they're saved", async ({ driver }) => {
    // ARRANGE
    await driver.openPage({ person: driver.admin, path: "/settings" });
    await driver.pressOnPage("Change limits");
    driver.blockServer();

    // ACT
    await driver.pressOnPage("Save limits");
    const locked = driver.listPageFields().filter(({ isLocked }) => isLocked);

    // ASSERT
    expect(locked.map(({ label }) => label)).toEqual(["One PR", "Each guest", "All guests"]);

    expect(driver.listPageLocks()).toEqual([
      "Unit of: Each guest",
      "Unit of: All guests",
      "Saving…",
      "Discard",
    ]);
  });
});

describe("settings page without guests in app.json", () => {
  it("should not have them", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.readPage().toLowerCase()).not.toContain("guest");
    expect(driver.readPage()).not.toContain("gina");
  });
});

async function addGuestOnPage(driver: TestDriver, login: string) {
  await driver.writeOnPage({ label: "Add a guest", text: login });
  await driver.chooseOnPage(`Add ${login.replace("@", "")} from GitHub`);
}
