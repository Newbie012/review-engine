import type { Outcome, Severity } from "./run-metrics.ts";
import { readRequiredEnv, stopWithError } from "./actions.ts";

export type Finding = {
  path: string;
  line: number;
  severity: Severity;
  title: string;
  body: string;
  proof: string;
  rule: string;
};

export type Memory = { organization: string; repository: string; contributor: string };

export type ReviewResult = {
  rejected: boolean;
  note: string;
  summary: string;
  checked: string[];
  findings: Finding[];
  fixed: number[];
  replies: { commentId: number; body: string }[];
  answer: string;
  memory: Memory;
  outcome: Outcome;
};

export function readResult(): ReviewResult {
  const result = readRequiredEnv("RESULT");
  return result === "" ? stopWithError("The review returned no result.") : JSON.parse(result);
}
