# Tests

The tests are in `engine/test/`, and the paths here start in `engine/`.

Tests are black box: they do what a person or GitHub does, and look at what a person or GitHub sees. They never import the code that they test, and use three things:

- `test/glossary.ts` has the shape of each thing that a test talks about, such as `PullTestModel`, and a `generatePullTestModel` that fills in what the test leaves out.
- `test/test-driver.ts` has the one `TestDriver`: everything that a test can do or look at.
- `test/fakes/` stands in for GitHub, for the workflow and for the browser. Only the fakes know what GitHub's own answers look like.

```ts
it("should answer a reply to its own finding", async ({ driver }) => {
  // ARRANGE
  const { admin, reviewer } = driver;
  const pull = driver.createPull({ labeledBy: admin });
  const finding = driver.createLineComment({ pull, author: reviewer, text: "A bug." });

  // ACT
  await driver.replyToComment({ pull, by: admin, text: "Not a bug.", to: finding });

  // ASSERT
  expect(driver.listRuns()).toMatchObject([{ trigger: "reply" }]);
});
```

The name of each method of the driver says what it does, and to what:

- `createPull`, `createMemory` and `setAccess` put something in place, and nothing reacts to it. `create` takes any part of the model and returns the whole model.
- `openPull`, `pushToPull`, `commentOnPull`, `signIn` and `saveSettings` are what a person does. The server hears about it, as it would for real.
- `openPage`, `pressOnPage` and `writeOnPage` are what a person does in the dashboard, and `readPage` and `listPageItems` are what they see there.
- `startRun` and `finishRun` run the real scripts of the workflow, with an answer from the test instead of Claude. `runWorkflow` does both.
- `findStatus`, `listRuns` and `readDashboard` show what is there now. The assertion is always in the test.

`test/server/` runs twice: on Node as `server`, and in Cloudflare's simulator as `cloudflare`. `test/review/` starts processes, so it runs in Node. `test/dashboard/` opens the real pages in a simulated browser, and they talk to the real server. `test/node/` starts the server on Node as its own process, and runs setup with a made-up GitHub. It also runs sync, between two real git repositories in a temporary folder. A few older tests in `src/metrics-report/` and `src/settings/` still call the code directly.
