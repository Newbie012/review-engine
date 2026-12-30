import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it } from "../test-driver.ts";

const secretsOfApp = {
  APP_ID: "1",
  APP_PRIVATE_KEY: expect.stringMatching(/^-----BEGIN PRIVATE KEY-----\\n[^\n]+\\n$/),
  WEBHOOK_SECRET: "webhook-secret",
  APP_CLIENT_ID: "client",
  APP_CLIENT_SECRET: "client-secret",
};

describe("setup", () => {
  it("should send webhooks and people who sign in to the site", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: true });

    // ACT
    const manifest = await driver.createAppOnGitHub({ name: app.name });

    // ASSERT
    expect(manifest).toMatchObject({
      hook_attributes: { url: app.site },
      callback_urls: [`${app.site}/signed-in`],
    });
  });

  it.for([
    { name: "private", accounts: undefined, isPublic: false },
    { name: "public when it reviews other accounts", accounts: ["octocat"], isPublic: true },
  ])("should make the app $name", async ({ accounts, isPublic }, { driver }) => {
    // ARRANGE
    driver.addAccounts(accounts);
    await driver.startSetup({ isSignedIn: true });

    // ACT
    const manifest = await driver.createAppOnGitHub({ name: app.name });

    // ASSERT
    expect(manifest).toMatchObject({ public: isPublic });
  });

  it("should ask for no more access than the app needs", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: true });

    // ACT
    const manifest = await driver.createAppOnGitHub({ name: app.name });

    // ASSERT
    expect(manifest).toHaveProperty("default_permissions", {
      actions: "write",
      contents: "write",
      issues: "read",
      pull_requests: "write",
      statuses: "write",
    });
  });

  it("should write the five secrets of the server to a file", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: true });
    await driver.createAppOnGitHub({ name: app.name });

    // ACT
    const { secrets } = await driver.finishSetup();

    // ASSERT
    expect(secrets).toEqual(secretsOfApp);
  });

  it("should give the workflow the same app and key as the server", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: true });
    await driver.createAppOnGitHub({ name: app.name });

    // ACT
    const { secrets, ghCalls } = await driver.finishSetup();

    // ASSERT
    expect(ghCalls).toEqual([
      { command: `variable set APP_CLIENT_ID -R ${app.repository} --body client`, input: "" },
      {
        command: `secret set APP_PRIVATE_KEY -R ${app.repository}`,
        input: secrets.APP_PRIVATE_KEY?.replaceAll("\\n", "\n"),
      },
    ]);
  });

  it("should keep the secrets when gh isn't signed in", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: false });
    await driver.createAppOnGitHub({ name: app.name });

    // ACT
    const { secrets, output } = await driver.finishSetup();

    // ASSERT
    expect(secrets).toEqual(secretsOfApp);
    expect(output).toContain("Fix it and run setup again");
  });

  it("should go on with the same app when it runs again", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: false });
    await driver.createAppOnGitHub({ name: app.name });
    const { secrets } = await driver.finishSetup();

    // ACT
    await driver.startSetup({ isSignedIn: true });
    const again = await driver.finishSetup();

    // ASSERT
    expect(again.secrets).toEqual(secrets);
    expect(again.ghCalls).toHaveLength(2);
    expect(again.output).toContain("The app is ready");
  });

  it("should link to the app when it got another name on GitHub", async ({ driver }) => {
    // ARRANGE
    await driver.startSetup({ isSignedIn: true });
    await driver.createAppOnGitHub({ name: "another-name" });

    // ACT
    const { output } = await driver.finishSetup();

    // ASSERT
    expect(output).toContain("https://github.com/apps/another-name/installations/new");
    expect(output).toContain('Change "name" in app.json to "another-name".');
  });

  it.for([
    { key: "", error: "secrets.env has no APP_PRIVATE_KEY." },
    { key: "not a key", error: "GitHub didn't accept the APP_ID and APP_PRIVATE_KEY" },
  ])(
    "should leave the workflow alone when the key is '$key'",
    async ({ key, error }, { driver }) => {
      // ARRANGE
      await driver.writeSecrets({ APP_PRIVATE_KEY: key });
      await driver.startSetup({ isSignedIn: true });

      // ACT
      const { ghCalls, output } = await driver.finishSetup();

      // ASSERT
      expect(ghCalls).toEqual([]);
      expect(output).toContain(error);
    },
  );

  it.for([
    { name: "APP_ID", value: "2", error: "GitHub didn't accept the APP_ID" },
    { name: "APP_CLIENT_ID", value: "other", error: "The APP_CLIENT_ID in secrets.env isn't" },
  ])(
    "should leave the workflow alone when $name is another one",
    async ({ name, value, error }, { driver }) => {
      // ARRANGE
      await driver.writeSecrets({ [name]: value });
      await driver.startSetup({ isSignedIn: true });

      // ACT
      const { ghCalls, output } = await driver.finishSetup();

      // ASSERT
      expect(ghCalls).toEqual([]);
      expect(output).toContain(error);
    },
  );

  it("should create no app when the home has one of its own", async ({ driver }) => {
    // ARRANGE
    driver.addInternalApp();
    await driver.startSetup({ isSignedIn: true });

    // ACT
    const { ghCalls, output } = await driver.finishSetup();

    // ASSERT
    expect(ghCalls).toEqual([]);
    expect(output).toContain("Create both apps by hand");
  });
});
