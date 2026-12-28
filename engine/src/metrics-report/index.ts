import { globSync, readFileSync, writeFileSync } from "node:fs";
import { METRICS, REPORT } from "../settings/paths.ts";
import { buildReport } from "./report.ts";

const runs = globSync(`${METRICS}/**/*.json`).map((file) => JSON.parse(readFileSync(file, "utf8")));
writeFileSync(REPORT, buildReport(runs));
