import { setTimeout } from "node:timers/promises";
import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it } from "../test-driver.ts";

const checked = "no-cache";
const kept = "public, max-age=31536000, immutable";

describe("server on Node", () => {
  it.for([
    { path: "/", status: 200, text: "The page", cacheControl: checked },
    { path: "/pulls", status: 200, text: "The page", cacheControl: checked },
    { path: "/assets/app.js", status: 200, text: "The code", cacheControl: kept },
    { path: "/rings/5.svg", status: 200, text: "The ring", cacheControl: undefined },
    { path: "/assets/old.js", status: 200, text: "The page", cacheControl: checked },
  ])("should answer $path with $text", async ({ path, ...answer }, { driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });

    // ACT
    const response = await driver.openOnNode(path);

    // ASSERT
    expect(response).toEqual(answer);
  });

  it("should know the installation from app.json", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });

    // ACT
    const { text } = await driver.openOnNode("/api/app");

    // ASSERT
    expect(JSON.parse(text)).toEqual({ name: app.name, pictures: app.pictures });
  });

  it("should give someone who is signed out no data", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });

    // ACT
    const { status } = await driver.openOnNode("/api/dashboard");

    // ASSERT
    expect(status).toBe(401);
  });

  it("should stop when it's asked to", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });

    // ACT
    const code = await driver.stopOnNode();

    // ASSERT
    expect(code).toBe(0);
  });

  it("should stop while someone keeps an unused connection open", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });
    await driver.openConnectionToNode();

    // ACT
    const code = await driver.stopOnNode();

    // ASSERT
    expect(code).toBe(0);
  });

  it("should poll GitHub with polling, and still stop at once", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [], events: "polling" });
    await driver.waitForNodeOutput("GitHub was asked for /app/hook/deliveries");
    const askedAt = performance.now();

    // ACT
    const code = await driver.stopOnNode();

    // ASSERT
    expect(code).toBe(0);
    expect(performance.now() - askedAt).toBeLessThan(2500);
  });

  it("should poll GitHub when the home has its own app", async ({ driver }) => {
    // ARRANGE
    driver.addHomeApp();

    await driver.startOnNode({ without: [], events: "polling" });
    await driver.waitForNodeOutput("GitHub was asked for /app/hook/deliveries");

    // ACT
    const code = await driver.stopOnNode();

    // ASSERT
    expect(code).toBe(0);
  });

  it.for([undefined, "webhook"])("should not poll with %s", async (events, { driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [], events });
    await driver.openOnNode("/health");
    await setTimeout(500);
    await driver.stopOnNode();

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).not.toContain("GitHub was asked");
  });

  it("should not start with a way to get events that it doesn't know", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [], events: "poling" });

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).toContain('"events" in app.json is "poling". Write "webhook" or "polling".');
  });

  it("should say which secrets are missing", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: ["WEBHOOK_SECRET", "APP_CLIENT_ID"] });

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).toContain("Set these first: WEBHOOK_SECRET, APP_CLIENT_ID.");
  });

  it("should ask for the secrets of the home's own app when it has one", async ({ driver }) => {
    // ARRANGE
    driver.addHomeApp();
    await driver.startOnNode({ without: ["HOME_APP_ID", "HOME_APP_PRIVATE_KEY"] });

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).toContain("Set these first: HOME_APP_ID, HOME_APP_PRIVATE_KEY.");
  });
});
