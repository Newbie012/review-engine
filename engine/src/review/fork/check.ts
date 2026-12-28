import { writeFileSync } from "node:fs";
import { readRequiredEnv, writeJson } from "../actions.ts";
import type { ReviewResult } from "../result.ts";
import type { Usage } from "../run-metrics.ts";
import reviewSchema from "../schema.json" with { type: "json" };
import { askReader } from "./reader.ts";

writeFileSync("context/draft.json", readRequiredEnv("DRAFT"));
writeFileSync("context/tests.json", readRequiredEnv("TESTS"));

const { answer, usage } = askReader<ReviewResult>(
  "This is the second step: your tests ran. Finish the review.",
  reviewSchema,
);

const first: Usage = JSON.parse(readRequiredEnv("USAGE"));

const total: Usage = {
  seconds: first.seconds + usage.seconds,
  turns: first.turns + usage.turns,
  cost: first.cost + usage.cost,
  inputTokens: first.inputTokens + usage.inputTokens,
  outputTokens: first.outputTokens + usage.outputTokens,
  models: [...new Set([first, usage].flatMap(({ models = [] }) => models))],
};

writeJson("result", answer);
writeJson("usage", total);
