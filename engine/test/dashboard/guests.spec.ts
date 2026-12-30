import { describe, expect } from "vitest";
import { it, toDay } from "../test-driver.ts";

describe("guests on the settings page", () => {
  it("should add and remove a guest", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    driver.createPerson({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a guest", text: "@gina" });
    await driver.pressOnPage("Add guest");
    const added = driver.listPageItems();
    await driver.pressOnPage("Remove the guest gina");

    // ASSERT
    expect(added).toEqual([expect.stringMatching(/^gina ?Until \w+ \d+, \d{4}$/)]);
    expect(driver.listPageItems()).toEqual([]);
  });

  it("should suggest 90 days, and take another last day", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    driver.createPerson({ login: "gina" });
    driver.createPerson({ login: "otto" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a guest", text: "gina" });
    await driver.pressOnPage("Add guest");
    await driver.writeOnPage({ label: "Last day", text: "2099-01-31" });
    await driver.writeOnPage({ label: "Add a guest", text: "otto" });
    await driver.pressOnPage("Add guest");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toMatchObject([
      { login: "gina", lastDay: toDay({ daysFromNow: 90 }) },
      { login: "otto", lastDay: "2099-01-31" },
    ]);
  });

  it("should add someone without an end when the date is empty", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    const { login, id } = driver.createPerson({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Last day", text: "" });
    await driver.writeOnPage({ label: "Add a guest", text: "gina" });
    await driver.pressOnPage("Add guest");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests?.people).toEqual([{ login, id }]);
  });

  it("should say who has no last day, and whose is over", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    driver.createGuest({ login: "gina" });
    driver.createGuest({ login: "otto", lastDay: "2026-01-31" });
    driver.createGuest({ login: "sam", lastDay: "2027-02-30" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.readPage()).toMatch(/gina ?No last day/);
    expect(driver.readPage()).toMatch(/otto ?Ended Jan 31, 2026/);
    expect(driver.listPageItems().at(-1)).toMatch(/^sam ?Ended$/);
  });

  it("should say why someone can't be a guest", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Add a guest", text: "nobody" });
    await driver.pressOnPage("Add guest");

    // ASSERT
    expect(driver.readPage()).toContain("nobody isn't a person on GitHub.");
  });

  it("should wait with other changes until a guest is saved", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    driver.createGuest({ login: "gina" });
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.writeOnPage({ label: "Add a guest", text: "otto" });
    await driver.pressOnPage("Add guest");

    // ASSERT
    expect(driver.listPageLocks()).toEqual([
      "Add a guest",
      "Add guest",
      "Remove the guest gina",
      "Last day",
    ]);
  });

  it("should wait with other limits until they're saved", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    await driver.openPage({ person: driver.admin, path: "/settings" });
    driver.blockServer();

    // ACT
    await driver.writeOnPage({ label: "Reviews of one PR", text: "2" });
    await driver.pressOnPage("Save limits");

    // ASSERT
    const locked = driver.listPageFields().filter(({ isLocked }) => isLocked);

    expect(locked.map(({ label }) => label)).toEqual([
      "Reviews of one PR",
      "Reviews in an hour, for one guest",
      "Reviews in an hour, for all guests",
      "Reviews in a day, for all guests",
    ]);

    expect(driver.listPageLocks()).toEqual(["Add guest", "Save limits"]);
  });

  it("should save the limits", async ({ driver }) => {
    // ARRANGE
    driver.turnOnGuests();
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ACT
    await driver.writeOnPage({ label: "Reviews of one PR", text: "2" });
    await driver.pressOnPage("Save limits");
    const { settings } = await driver.readDashboard();

    // ASSERT
    expect(settings.guests).toMatchObject({ perPull: 2, perHourEach: 3, perHour: 6 });
    expect(driver.readPage()).not.toContain("Save limits");
  });

  it("should not be there without guests in app.json", async ({ driver }) => {
    // ARRANGE
    driver.createGuest({ login: "gina" });

    // ACT
    await driver.openPage({ person: driver.admin, path: "/settings" });

    // ASSERT
    expect(driver.readPage().toLowerCase()).not.toContain("guest");
    expect(driver.readPage()).not.toContain("gina");
  });
});
