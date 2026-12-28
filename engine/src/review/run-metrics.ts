export type Severity = "major" | "moderate" | "nitpick";

export type Outcome = { fixed: number; declined: number; missed: number };

export type Usage = {
  seconds: number;
  turns: number;
  cost: number;
  inputTokens: number;
  outputTokens: number;
  models?: string[];
};

export type SentFinding = {
  number: number;
  severity: Severity;
  title: string;
  path: string;
  line: number;
  body: string;
  proof: string;
  rule: string;
  commentId: number | null;
};

export type RunMetrics = {
  repository: string;
  number: number;
  title: string;
  sha: string;
  engine?: string;
  mode: string;
  status: "done" | "rejected" | "failed";
  trigger?: string;
  startedBy?: string;
  startedAt?: string;
  finishedAt: string;
  openedAt?: string;
  author?: string | null;
  failedStep?: "review" | "send" | null;
  score: number | null;
  findings: SentFinding[];
  resolved: number[];
  outcome: Outcome;
  usage: Usage | null;
};
