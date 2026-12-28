import appInfo from "../../../app.json" with { type: "json" };
import { findEventSource } from "./event-source.ts";
import { createServer } from "./server.ts";

if (findEventSource(appInfo) === "polling") {
  throw new Error(`Polling only works on Node. Write "webhook" for "events" in app.json.`);
}

export default createServer(appInfo);
