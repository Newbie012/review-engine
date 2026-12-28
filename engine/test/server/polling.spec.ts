import { describe, expect } from "vitest";
import { it } from "../test-driver.ts";

const deliveries = "/app/hook/deliveries";

describe("polling", () => {
  it("should start a review of a PR that got the label", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 0 });
    await driver.addLabel({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();

    // ASSERT
    const { repository, number } = pull;
    expect(driver.listRuns()).toMatchObject([
      { trigger: "review", pull: { repository, number }, startedBy: driver.admin.login },
    ]);
  });

  it("should start each run once, however often it asks", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 0 });
    await driver.addLabel({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should not start a run again after a restart", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 5 });
    await driver.addLabel({ pull, by: driver.admin });
    await driver.pollEvents();

    // ACT
    await driver.restartServer();
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should not add the label again after a restart", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 5 });
    await driver.commentOnPull({ pull, by: driver.admin, text: "@review-owl have a look" });
    await driver.pollEvents();
    await driver.pollEvents();
    driver.listLabels({ pull }).splice(0);

    // ACT
    await driver.restartServer();
    await driver.pollEvents();

    // ASSERT
    expect(driver.listLabels({ pull })).toEqual([]);
  });

  it("should catch up on what happened while it was down", async ({ driver }) => {
    // ARRANGE
    const pulls = [1, 2, 3, 4, 5].map((number) => driver.createPull({ number }));
    driver.usePolling({ minutesAgo: 50 });

    for (const pull of pulls) {
      await driver.addLabel({ pull, by: driver.admin });
    }

    // ACT
    await driver.restartServer();
    await driver.pollEvents();

    // ASSERT
    const numbers = driver.listRuns().map(({ pull }) => pull.number);
    expect(numbers).toEqual([1, 2, 3, 4, 5]);
  });

  it("should leave out what is more than an hour old", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 70 });
    await driver.addLabel({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toEqual([]);
  });

  it("should review a push that came after an earlier review", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 0 });
    await driver.addLabel({ pull, by: driver.admin });
    await driver.pollEvents();
    driver.usePolling({ minutesAgo: -1 });
    await driver.pushToPull({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(2);
  });

  it("should start one run for two pushes that it finds together", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    driver.usePolling({ minutesAgo: 1 });
    await driver.pushToPull({ pull, by: driver.admin });
    await driver.pushToPull({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should answer both comments that it finds together", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    driver.usePolling({ minutesAgo: 1 });
    const comments = [
      await driver.commentOnPull({ pull, by: driver.admin, text: "@review-owl why?" }),
      await driver.commentOnPull({ pull, by: driver.admin, text: "@review-owl and this?" }),
    ];

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(comments.map(({ reactions }) => reactions)).toEqual([["eyes"], ["eyes"]]);
    expect(driver.listRuns()).toHaveLength(2);
  });

  it.for(["comment", "thread"])(
    "should answer once in a %s, also after a restart",
    async (place, { driver }) => {
      // ARRANGE
      const pull = driver.createPull({ labeledBy: driver.admin });
      const action = { pull, by: driver.admin, text: "@review-owl why?" };
      driver.usePolling({ minutesAgo: 1 });
      const comment =
        place === "comment"
          ? await driver.commentOnPull(action)
          : await driver.replyToComment({ ...action, to: undefined });
      driver.addReaction({ comment, by: driver.admin });
      await driver.pollEvents();

      // ACT
      await driver.restartServer();
      await driver.pollEvents();

      // ASSERT
      expect(comment.reactions).toEqual(["eyes"]);
      expect(driver.listRuns()).toHaveLength(1);
    },
  );

  it("should try a comment again when its run didn't start", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    driver.usePolling({ minutesAgo: 1 });
    await driver.commentOnPull({ pull, by: driver.admin, text: "@review-owl why?" });
    driver.setStartBroken(true);
    await driver.pollEvents();
    driver.setStartBroken(false);

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should open only events that can start something", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull({ labeledBy: driver.admin });
    driver.usePolling({ minutesAgo: 0 });
    await driver.editPull({ pull, by: driver.admin });

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listEventRequests()).toEqual([deliveries]);
  });

  it("should not take webhooks", async ({ driver }) => {
    // ARRANGE
    driver.usePolling({ minutesAgo: 0 });
    const event = { action: "labeled" };

    // ACT
    const response = await driver.sendWebhook({ name: "pull_request", event });

    // ASSERT
    expect(response.status).toBe(403);
  });

  it("should ask again after ten seconds", async ({ driver }) => {
    // ACT
    const pause = await driver.pollEvents();

    // ASSERT
    expect(pause).toBe(10_000);
  });

  it.for<{ status: number; headers: Record<string, string>; seconds: number }>([
    { status: 500, headers: {}, seconds: 60 },
    { status: 429, headers: { "retry-after": "300" }, seconds: 300 },
    { status: 403, headers: { "retry-after": "5" }, seconds: 60 },
  ])("should wait $seconds seconds after a $status", async (failure, { driver }) => {
    // ARRANGE
    const { status, headers, seconds } = failure;
    driver.failEvents({ status, headers });

    // ACT
    const pause = await driver.pollEvents();

    // ASSERT
    expect(pause).toBe(seconds * 1000);
  });

  it("should wait until GitHub's limit starts again", async ({ driver }) => {
    // ARRANGE
    const reset = Math.floor(Date.now() / 1000) + 600;
    const headers = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) };
    driver.failEvents({ status: 403, headers });

    // ACT
    const pause = await driver.pollEvents();

    // ASSERT
    expect(pause).toBeGreaterThan(590_000);
  });

  it("should go on with an event that failed before", async ({ driver }) => {
    // ARRANGE
    const pull = driver.createPull();
    driver.usePolling({ minutesAgo: 0 });
    await driver.addLabel({ pull, by: driver.admin });
    driver.disableAccount("acme");
    await driver.pollEvents();
    driver.enableAccount("acme");

    // ACT
    await driver.pollEvents();

    // ASSERT
    expect(driver.listRuns()).toHaveLength(1);
  });

  it("should give up on an event after three tries, and go on", async ({ driver }) => {
    // ARRANGE
    driver.usePolling({ minutesAgo: 0 });
    await driver.addLabel({ pull: driver.createPull(), by: driver.admin });
    driver.disableAccount("acme");

    // ACT
    const pauses = [
      await driver.pollEvents(),
      await driver.pollEvents(),
      await driver.pollEvents(),
    ];

    // ASSERT
    expect(pauses).toEqual([60_000, 60_000, 10_000]);
  });
});
