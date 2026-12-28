import type { AppInfo } from "../settings/app-info.ts";

type EventSource = "webhook" | "polling";

export function findEventSource({ events }: AppInfo): EventSource {
  const source = events ?? "webhook";

  if (source !== "webhook" && source !== "polling") {
    throw new Error(`"events" in app.json is "${source}". Write "webhook" or "polling".`);
  }

  return source;
}
