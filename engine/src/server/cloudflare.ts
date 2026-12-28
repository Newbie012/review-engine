import appInfo from "../../../app.json" with { type: "json" };
import { createServer } from "./server.ts";

export default createServer(appInfo);
