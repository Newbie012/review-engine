import { toMetricsPath } from "../settings/paths.ts";
import { readRequiredEnv } from "./actions.ts";
import { GitHubRepository } from "./github.ts";
import type { ReviewResult } from "./result.ts";
import type { RunMetrics, SentFinding } from "./run-metrics.ts";

const repository = readRequiredEnv("REPOSITORY");
const number = readRequiredEnv("PR_NUMBER");
const mode = readRequiredEnv("MODE");
const run = `${readRequiredEnv("GITHUB_RUN_ID")}-${readRequiredEnv("GITHUB_RUN_ATTEMPT")}`;
const result = readJson<ReviewResult>("RESULT");

const author = readRequiredEnv("AUTHOR");
const failedStep = findFailedStep();

const metrics: RunMetrics = {
  repository,
  number: Number(number),
  title: readRequiredEnv("TITLE"),
  sha: readRequiredEnv("HEAD_SHA"),
  engine: readRequiredEnv("ENGINE"),
  mode,
  status: findStatus(),
  trigger: readRequiredEnv("TRIGGER"),
  startedBy: readRequiredEnv("STARTED_BY") || undefined,
  startedAt: readRequiredEnv("STARTED_AT"),
  finishedAt: new Date().toISOString(),
  openedAt: readRequiredEnv("OPENED_AT"),
  author: author === "" ? null : author,
  failedStep,
  score: findScore(),
  findings: readJson<SentFinding[]>("FINDINGS") ?? [],
  resolved: result?.fixed ?? [],
  outcome: findOutcome(),
  usage: readJson("USAGE"),
};

new GitHubRepository(readRequiredEnv("GITHUB_REPOSITORY")).send({
  method: "PUT",
  route: `contents/${toMetricsPath({ repository, number, run })}`,
  body: {
    message: `Save the metrics of ${repository}#${number}`,
    content: Buffer.from(JSON.stringify(metrics, null, 2)).toString("base64"),
  },
});

function findStatus(): RunMetrics["status"] {
  if (mode === "rejected") {
    return "rejected";
  }

  return failedStep === null ? "done" : "failed";
}

function findFailedStep(): RunMetrics["failedStep"] {
  if (mode !== "rejected" && result === null) {
    return "review";
  }

  return readRequiredEnv("JOB_STATUS") === "success" ? null : "send";
}

function findOutcome(): RunMetrics["outcome"] {
  const isCountedLater = readRequiredEnv("LEARNS_AGAIN") === "true";
  const outcome = isCountedLater ? undefined : result?.outcome;
  return outcome ?? { fixed: 0, declined: 0, missed: 0 };
}

function findScore(): number | null {
  if (mode === "rejected") {
    return 1;
  }

  return readJson("SCORE");
}

function readJson<T>(name: string): T | null {
  const text = readRequiredEnv(name);
  return text === "" ? null : JSON.parse(text);
}
