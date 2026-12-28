import type { ReviewResult } from "../result.ts";

export type Draft = {
  review: ReviewResult;
  files: { path: string; text: string }[];
  commands: string[];
};

export type TestRun = { command: string; exitCode: number | null; output: string };
