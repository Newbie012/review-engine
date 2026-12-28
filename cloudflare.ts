import appInfo from "./app.json" with { type: "json" };
import { createServer } from "./engine/src/server/server.ts";

export default createServer(appInfo);
