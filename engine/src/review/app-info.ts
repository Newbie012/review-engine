import { readFileSync } from "node:fs";
import type { AppInfo } from "../settings/app-info.ts";
import { APP_INFO } from "../settings/paths.ts";

export const appInfo: AppInfo = JSON.parse(readFileSync(APP_INFO, "utf8"));

export const hasRings = appInfo.look === "rings";

const version = process.env["GITHUB_SHA"] ?? "HEAD";

const ringsInHome = `https://github.com/${appInfo.home}/raw/${version}/engine/src/dashboard/public/rings`;

export const pictures = appInfo.pictures ?? ringsInHome;
