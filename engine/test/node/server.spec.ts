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

  it("should ask GitHub for events when it's told to, and still stop at once", async ({
    driver,
  }) => {
    // ARRANGE
    await driver.startOnNode({ without: [], asksForEvents: true });
    await driver.waitForNodeOutput("GitHub was asked for /app/hook/deliveries");
    const askedAt = performance.now();

    // ACT
    const code = await driver.stopOnNode();

    // ASSERT
    expect(code).toBe(0);
    expect(performance.now() - askedAt).toBeLessThan(2500);
  });

  it("should leave GitHub alone when it isn't told to ask", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: [] });
    await driver.stopOnNode();

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).not.toContain("Asking GitHub for events.");
  });

  it("should say which secrets are missing", async ({ driver }) => {
    // ARRANGE
    await driver.startOnNode({ without: ["WEBHOOK_SECRET", "APP_CLIENT_ID"] });

    // ACT
    const output = await driver.readNodeOutput();

    // ASSERT
    expect(output).toContain("Set these first: WEBHOOK_SECRET, APP_CLIENT_ID.");
  });
});
