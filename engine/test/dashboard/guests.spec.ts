import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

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
    expect(added).toEqual(["gina"]);
    expect(driver.listPageItems()).toEqual([]);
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
