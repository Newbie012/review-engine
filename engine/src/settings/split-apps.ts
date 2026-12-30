import type { AppInfo } from "./app-info.ts";

export function hasSplitApps(appInfo: AppInfo): boolean {
  const apps = appInfo.apps ?? "single";

  if (apps !== "single" && apps !== "split") {
    throw new Error(`"apps" in app.json is "${apps}". Write "single" or "split".`);
  }

  return apps === "split";
}
