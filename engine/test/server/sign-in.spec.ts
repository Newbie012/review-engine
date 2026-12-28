import { describe, expect } from "vitest";
import { app } from "../fakes/github.ts";
import { it } from "../test-driver.ts";

describe("sign-in", () => {
  it("should answer a HEAD request like a visit", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/", method: "HEAD" });

    // ASSERT
    expect(response.status).toBe(200);
  });

  it("should give someone who is signed out no data", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/api/dashboard" });
    const text = await response.text();

    // ASSERT
    expect(response.status).toBe(401);
    expect(text).not.toContain("acme");
  });

  it("should tell someone who is signed out only how the app looks", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/api/app" });
    const answer = await response.json();

    // ASSERT
    expect(answer).toEqual({ name: app.name, pictures: app.pictures });
  });

  it("should ask GitHub who it is, without an offer to sign up", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/sign-in" });
    const address = new URL(response.headers.get("location") ?? "");

    // ASSERT
    expect(response.status).toBe(302);
    expect(address.origin).toBe("https://github.com");
    expect(address.pathname).toBe("/login/oauth/authorize");

    expect(Object.fromEntries(address.searchParams)).toMatchObject({
      allow_signup: "false",
      redirect_uri: `${app.site}/signed-in`,
    });
  });

  it("should let an admin in", async ({ driver }) => {
    // ARRANGE
    const { admin } = driver;

    // ACT
    const response = await driver.signIn({ person: admin });
    const { login } = await driver.readDashboard();

    // ASSERT
    expect(response.headers.get("location")).toBe(`${app.site}/`);
    expect(login).toBe(admin.login);
  });

  it("should go back to the page that asked for the sign-in", async ({ driver }) => {
    // ACT
    const response = await driver.signIn({
      person: driver.admin,
      path: "/sign-in?path=/settings",
    });

    // ASSERT
    expect(response.headers.get("location")).toBe(`${app.site}/settings`);
  });

  it.for(["@evil.example", "//evil.example", ".evil.example", "https://evil.example"])(
    "should never go to another site: %s",
    async (path, { driver }) => {
      // ACT
      const response = await driver.signIn({
        person: driver.admin,
        path: `/sign-in?path=${encodeURIComponent(path)}`,
      });

      const { origin } = new URL(response.headers.get("location") ?? "");

      // ASSERT
      expect(origin).toBe(app.site);
    },
  );

  it("should refuse a stranger", async ({ driver }) => {
    // ARRANGE
    const stranger = driver.createPerson({ login: "stranger" });

    // ACT
    const signIn = await driver.signIn({ person: stranger });
    const visit = await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(signIn.status).toBe(403);
    expect(visit.status).toBe(401);
  });

  it("should refuse a sign-in that started somewhere else", async ({ driver }) => {
    // ARRANGE
    await driver.sendRequest({ path: "/sign-in" });

    // ACT
    const signIn = await driver.sendRequest({ path: "/signed-in?code=1&state=other" });
    const visit = await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(signIn.status).toBe(403);
    expect(visit.status).toBe(401);
  });

  it("should not accept a session that it didn't sign", async ({ driver }) => {
    // ARRANGE
    const { login, id } = driver.admin;
    const claims = { login, id, aud: "session", exp: 9_999_999_999 };
    const parts = [{ alg: "none", typ: "JWT" }, claims].map((part) => btoa(JSON.stringify(part)));
    driver.setCookie({ name: "__Host-session", value: `${parts.join(".")}.` });

    // ACT
    const response = await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(response.status).toBe(401);
  });

  it("should end the session of a person who is no longer an admin", async ({ driver }) => {
    // ARRANGE
    await driver.setEarlierSession(driver.createPerson({ login: "dana" }));

    // ACT
    const response = await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(response.status).toBe(401);
  });

  it("should forget who it is after a sign-out", async ({ driver }) => {
    // ARRANGE
    await driver.signIn({ person: driver.admin });

    // ACT
    await driver.signOut();
    const visit = await driver.sendRequest({ path: "/api/dashboard" });

    // ASSERT
    expect(visit.status).toBe(401);
  });
});

describe("addresses", () => {
  it("should show the page at any path of its own address", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/repositories/acme/shop" });
    const text = await response.text();

    // ASSERT
    expect(text).toBe("The page");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("https://pictures.acme.test");
  });

  it("should show the page when there is no address of pictures", async ({ driver }) => {
    // ARRANGE
    driver.removePicturesAddress();

    // ACT
    const response = await driver.sendRequest({ path: "/" });
    const policy = response.headers.get("content-security-policy");

    // ASSERT
    expect(response.status).toBe(200);
    expect(policy).toContain("img-src 'self' https://avatars.githubusercontent.com;");
  });

  it.for([
    { logo: "https://logos.acme.test/owl.svg", source: "https://logos.acme.test" },
    { logo: "data:image/svg+xml,%3Csvg/%3E", source: "data:" },
  ])("should let the browser load a logo from $source", async ({ logo, source }, { driver }) => {
    // ARRANGE
    driver.setLogo({ logo });

    // ACT
    const response = await driver.sendRequest({ path: "/" });
    const policy = response.headers.get("content-security-policy");

    // ASSERT
    expect(policy).toContain(
      `img-src 'self' https://avatars.githubusercontent.com https://pictures.acme.test ${source};`,
    );
  });

  it("should let the browser say that a form comes from this site", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "/" });

    // ASSERT
    expect(response.headers.get("referrer-policy")).toBe("same-origin");
  });

  it("should say that it runs at any address", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "http://10.0.0.1/health" });

    // ASSERT
    expect(response.status).toBe(200);
  });

  it("should not show the page at another address", async ({ driver }) => {
    // ACT
    const response = await driver.sendRequest({ path: "https://worker.test/" });

    // ASSERT
    expect(response.status).toBe(404);
  });
});
