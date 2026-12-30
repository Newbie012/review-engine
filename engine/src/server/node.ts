import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { readFileSync } from "node:fs";
import path from "node:path";
import { APP_INFO } from "../settings/paths.ts";
import type { AppInfo } from "../settings/app-info.ts";
import { hasSplitApps } from "../settings/split-apps.ts";
import { EventPoller } from "./event-poller.ts";
import { findEventSource } from "./event-source.ts";
import { type AppSecrets, openApps } from "./open-app.ts";
import { createServer } from "./server.ts";

const SECRETS = [
  "APP_ID",
  "APP_PRIVATE_KEY",
  "WEBHOOK_SECRET",
  "APP_CLIENT_ID",
  "APP_CLIENT_SECRET",
];

const INTERNAL_SECRETS = ["INTERNAL_APP_ID", "INTERNAL_APP_PRIVATE_KEY"];

const FOREVER = "public, max-age=31536000, immutable";
const TIME_TO_FINISH = 3000;

const appInfo: AppInfo = JSON.parse(readFileSync(APP_INFO, "utf8"));
const isSplit = hasSplitApps(appInfo);
const needed = isSplit ? [...SECRETS, ...INTERNAL_SECRETS] : SECRETS;
const missing = needed.filter((name) => !process.env[name]);

if (missing.length > 0) {
  throw new Error(`Set these first: ${missing.join(", ")}.`);
}

const pages = path.join(import.meta.dirname, "../dashboard/dist");

const assets = new Hono()
  .use(
    "/assets/*",
    serveStatic({ root: pages, onFound: (_, c) => c.header("cache-control", FOREVER) }),
  )
  .use("/rings/*", serveStatic({ root: pages }))
  .get(
    "*",
    serveStatic({
      path: path.join(pages, "index.html"),
      onFound: (_, c) => c.header("cache-control", "no-cache"),
    }),
  );

const env = { ...process.env, ASSETS: assets };
const server = createServer(appInfo);

const secrets: AppSecrets = {
  APP_ID: process.env.APP_ID ?? "",
  APP_PRIVATE_KEY: process.env.APP_PRIVATE_KEY ?? "",
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET ?? "",
  APP_CLIENT_ID: process.env.APP_CLIENT_ID ?? "",
  APP_CLIENT_SECRET: process.env.APP_CLIENT_SECRET ?? "",
  INTERNAL_APP_ID: process.env.INTERNAL_APP_ID,
  INTERNAL_APP_PRIVATE_KEY: process.env.INTERNAL_APP_PRIVATE_KEY,
};

const poller =
  findEventSource(appInfo) === "polling"
    ? new EventPoller({ ...openApps(secrets, isSplit), appInfo })
    : undefined;

const listening = serve(
  { fetch: (request) => server.fetch(request, env), port: Number(process.env.PORT ?? 3000) },
  ({ port }) => console.log(`Listening on port ${port}.`),
);

poller?.start();

process.on("SIGTERM", () => {
  poller?.stop();
  listening.close();
  setTimeout(() => process.exit(), TIME_TO_FINISH).unref();
});
