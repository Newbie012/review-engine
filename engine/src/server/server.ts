import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { RequestError } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { checkFeatures } from "../settings/features.ts";
import { hasSplitApps } from "../settings/split-apps.ts";
import { addReviewLabel } from "./add-review-label.ts";
import { api } from "./api.ts";
import { findEventSource } from "./event-source.ts";
import { writeRequestLog } from "./log.ts";
import { openApps } from "./open-app.ts";
import { type AppEnv, finishSignIn, requireInsider, signOut, startSignIn } from "./sign-in.ts";
import { receiveWebhook } from "./webhook.ts";

const PEOPLE_PICTURES = "https://avatars.githubusercontent.com";
const SAFE_METHODS = ["GET", "HEAD"];

export function createServer(appInfo: AppInfo) {
  checkFeatures(appInfo);

  const pictures = [appInfo.pictures, appInfo.logo]
    .filter((address) => address !== undefined)
    .map(toPictureSource);

  const isSplit = hasSplitApps(appInfo);
  const server = new Hono<AppEnv>();

  server.use(async (c, next) => {
    const { app, internalApp } = openApps(c.env, isSplit);
    c.set("app", app);
    c.set("internalApp", internalApp);
    c.set("appInfo", appInfo);
    await next();
  });

  server.get("/health", (c) => c.text("It runs."));

  if (findEventSource(appInfo) === "webhook") {
    server.post("/", (c) => {
      return receiveWebhook({
        app: c.get("app"),
        internalApp: c.get("internalApp"),
        appInfo,
        request: c.req.raw,
      });
    });
  }

  server.use(async (c, next) => {
    return new URL(c.req.url).host === new URL(appInfo.site).host ? next() : c.notFound();
  });

  server.use(async (c, next) => {
    const isFromSite =
      SAFE_METHODS.includes(c.req.method) || c.req.header("origin") === appInfo.site;

    return isFromSite ? next() : c.json({ message: "This came from another site." }, 403);
  });

  server.use(writeRequestLog);

  server.use(
    secureHeaders({
      referrerPolicy: "same-origin",
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", PEOPLE_PICTURES, ...pictures],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    }),
  );

  server.get("/sign-in", (c) => startSignIn(c, c.req.query("path") ?? "/"));
  server.get("/signed-in", finishSignIn);
  server.post("/sign-out", signOut);
  server.route("/api", api);

  server.get("/again/:owner/:name/:number{[0-9]+}", requireInsider, async (c) => {
    const { owner, name: repo, number } = c.req.param();
    const insider = c.get("insider");
    const { github, home } = await insider.openRepository(`${owner}/${repo}`, "start reviews");

    const { data: labels } = await github.rest.issues.listLabelsOnIssue({
      owner,
      repo,
      issue_number: Number(number),
    });

    if (labels.some(({ name }) => name === appInfo.name)) {
      await home.startReview({
        owner,
        repository: repo,
        number,
        trigger: "again",
        "commented-at": "",
        "started-by": insider.person.login,
      });
    } else {
      await addReviewLabel({ github, appInfo }, { owner, repository: repo, number });
    }

    return c.redirect(`https://github.com/${owner}/${repo}/pull/${number}`);
  });

  server.get("*", async (c) => {
    const response = await c.env.ASSETS.fetch(c.req.raw);
    return new Response(response.body, response);
  });

  server.notFound((c) => c.json({ message: "There is nothing here." }, 404));

  server.onError((error, c) => {
    if (error instanceof HTTPException) {
      const { message, status } = error;
      return c.req.path.startsWith("/api/") ? c.json({ message }, status) : c.text(message, status);
    }

    if (error instanceof RequestError && error.status === 409) {
      return c.json(
        { message: "It changed while you were editing. Copy your text and reload." },
        409,
      );
    }

    console.error(error);
    return c.json({ message: "Something broke. Try again." }, 500);
  });

  return server;
}

function toPictureSource(address: string): string {
  const { protocol, origin } = new URL(address);
  return protocol === "data:" ? protocol : origin;
}
