import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type {
  PullNameTestModel,
  AnswerTestModel,
  DraftTestModel,
  ClaudeCallTestModel,
  UsageTestModel,
} from "../glossary.ts";
import type { FinishedRun } from "../test-driver.ts";
import { app, createFakeGitHub, HOME_COMMIT, type GitHubState } from "./github.ts";

type Outputs = Record<string, string>;

export type StartedRun = {
  id: number;
  trigger: string;
  pull: PullNameTestModel;
  commentedAt: string;
  startedBy: string;
  earlierTries: number;
  attempt: number;
  homeFiles: Map<string, string>;
  outputs: Outputs;
  isStarted: boolean;
};

type RunStart = {
  id: number;
  trigger: string;
  pull: PullNameTestModel;
  commentedAt: string;
  startedBy: string;
  earlierTries: number;
  attempt: number;
};

type RunEnd = {
  run: StartedRun;
  answer: AnswerTestModel | null;
  draft: DraftTestModel;
  usage: UsageTestModel;
};

type AnswerFile = Pick<RunEnd, "answer" | "usage">;

type Step = { run: RunStart; script: string; env: Record<string, string> };

type StepResult = { isDone: boolean; outputs: Outputs };

type ReviewResult = { result: string; usage: string; claudeCalls: ClaudeCallTestModel[] };

const NO_OUTPUTS: Outputs = {};
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ENGINE_HASH = "5ca1ab1e";
const TOOLS = ["gh", "claude"];

export class WorkflowRunner {
  private readonly dir = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-"));
  private readonly checkout = path.join(this.dir, "home");
  private readonly tools = path.join(this.dir, "tools");
  private readonly claude = path.join(this.dir, "claude");
  private readonly state: GitHubState;
  private readonly gh: GhServer;

  private constructor(state: GitHubState, gh: GhServer) {
    this.state = state;
    this.gh = gh;
    mkdirSync(this.tools);

    for (const tool of TOOLS) {
      cpSync(path.join(ROOT, `test/fakes/${tool}.sh`), path.join(this.tools, tool));
      chmodSync(path.join(this.tools, tool), 0o755);
    }
  }

  static async open(state: GitHubState): Promise<WorkflowRunner> {
    return new WorkflowRunner(state, await GhServer.open(state));
  }

  async start(run: RunStart): Promise<StartedRun> {
    const homeFiles = new Map(this.state.homeFiles);
    this.checkOut(homeFiles);

    const { isDone, outputs } = await this.runStep({
      run,
      script: "engine/src/review/start.ts",
      env: { TRIGGER: run.trigger, STARTED_BY: run.startedBy, QUIET_SECONDS: "0" },
    });

    return { ...run, homeFiles, outputs, isStarted: isDone };
  }

  async finish(end: RunEnd): Promise<FinishedRun> {
    const { run, answer, usage } = end;
    const { mode = "" } = run.outputs;

    if (!run.isStarted) {
      return { conclusion: "failure", claudeCalls: [] };
    }

    const isAnswered = await this.findAnswer(run);

    if (isAnswered || mode === "skip" || mode === "paused") {
      return { conclusion: "success", claudeCalls: [] };
    }

    const isForkReview = run.outputs["is-fork"] === "true" && mode === "review";
    this.checkOut(run.homeFiles);

    const review = isForkReview
      ? await this.reviewFork(end)
      : toReviewResult({ answer: mode === "rejected" ? null : answer, usage });

    const isSent = await this.send(run, review);
    return { conclusion: isSent ? "success" : "failure", claudeCalls: review.claudeCalls };
  }

  async [Symbol.asyncDispose]() {
    await this.gh[Symbol.asyncDispose]();
    rmSync(this.dir, { recursive: true });
  }

  private async findAnswer(run: StartedRun): Promise<boolean> {
    if (run.outputs.mode !== "reply") {
      return false;
    }

    const { outputs } = await this.runStep({
      run,
      script: "engine/src/review/find-answer.ts",
      env: { COMMENTED_AT: run.commentedAt },
    });

    return outputs["is-answered"] === "true";
  }

  private async reviewFork({ run, answer, draft }: RunEnd): Promise<ReviewResult> {
    const env = {
      AUTHOR: run.outputs.author ?? "",
      TONE: run.outputs.tone ?? "",
      PEOPLE: run.outputs.people ?? "",
      CLAUDE_CODE_OAUTH_TOKEN: "token",
      ANTHROPIC_API_KEY: "",
    };

    mkdirSync(path.join(this.checkout, "context"));
    mkdirSync(path.join(this.checkout, "pr"));
    this.writeClaudeAnswers([{ review: answer, ...draft }, answer]);

    const { outputs: read } = await this.runStep({
      run,
      script: "engine/src/review/fork/read.ts",
      env,
    });

    if (read.draft === undefined) {
      const { result = "", usage = "" } = read;
      return { result, usage, claudeCalls: this.readClaudeCalls(1) };
    }

    const { outputs: tried } = await this.runStep({
      run,
      script: "engine/src/review/fork/run-tests.ts",
      env: { DRAFT: read.draft },
    });

    const { outputs: checked } = await this.runStep({
      run,
      script: "engine/src/review/fork/check.ts",
      env: { ...env, DRAFT: read.draft, TESTS: tried.tests ?? "", USAGE: read.usage ?? "" },
    });

    const { result = "", usage = "" } = checked;
    return { result, usage, claudeCalls: this.readClaudeCalls(2) };
  }

  private async send(run: StartedRun, { result, usage }: ReviewResult): Promise<boolean> {
    const { mode = "", title = "", author = "", "head-sha": sha = "" } = run.outputs;
    const env = { MODE: mode, RESULT: result, HEAD_SHA: sha };
    const isSending = mode === "review" || mode === "reply";

    const sent = isSending
      ? await this.runStep({
          run,
          script: "engine/src/review/send.ts",
          env: { ...env, READ_AT: run.outputs["read-at"] ?? "" },
        })
      : { isDone: true, outputs: NO_OUTPUTS };

    const learned =
      mode === "learn"
        ? await this.runStep({
            run,
            script: "engine/src/review/save-memory.ts",
            env: {
              ...env,
              AUTHOR: author,
              EARLIER_TRIES: String(run.earlierTries),
              MEMORY_PARTS: run.outputs["memory-parts"] ?? "",
              STARTED_BY: run.startedBy,
            },
          })
        : { isDone: true, outputs: NO_OUTPUTS };

    const saved = await this.runStep({
      run,
      script: "engine/src/review/save-metrics.ts",
      env: {
        ...env,
        AUTHOR: author,
        ENGINE: ENGINE_HASH,
        LEARNS_AGAIN: learned.outputs["learns-again"] ?? "",
        JOB_STATUS: sent.isDone && learned.isDone ? "success" : "failure",
        OPENED_AT: run.outputs["opened-at"] ?? "",
        STARTED_AT: run.outputs["read-at"] ?? "",
        STARTED_BY: run.startedBy,
        TRIGGER: run.trigger,
        FINDINGS: sent.outputs.findings ?? "",
        SCORE: sent.outputs.score ?? "",
        TITLE: title,
        USAGE: usage,
      },
    });

    return sent.isDone && learned.isDone && saved.isDone;
  }

  private checkOut(homeFiles: Map<string, string>) {
    rmSync(this.checkout, { recursive: true, force: true });

    for (const part of ["src/review", "src/settings"]) {
      cpSync(path.join(ROOT, part), path.join(this.checkout, "engine", part), { recursive: true });
    }

    for (const [name, text] of homeFiles) {
      const file = path.join(this.checkout, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }

  private async runStep({ run, script, env }: Step): Promise<StepResult> {
    const outputFile = path.join(this.dir, "output");
    writeFileSync(outputFile, "");

    const { engineAddress } = this.state;

    const source: Record<string, string> =
      engineAddress === null ? {} : { ENGINE_ADDRESS: engineAddress };

    const child = spawn(process.execPath, [script], {
      cwd: this.checkout,
      stdio: "ignore",
      env: toProcessEnv({
        PATH: `${this.tools}${path.delimiter}${process.env.PATH}`,
        HOME: this.dir,
        GH_SERVER: this.gh.address,
        GITHUB_OUTPUT: outputFile,
        GITHUB_REPOSITORY: app.repository,
        GITHUB_RUN_ID: String(run.id),
        GITHUB_RUN_ATTEMPT: String(run.attempt),
        GITHUB_SHA: HOME_COMMIT,
        REPOSITORY: run.pull.repository,
        PR_NUMBER: String(run.pull.number),
        APP_SLUG: app.name,
        ...source,
        ...env,
      }),
    });

    const code = await new Promise((resolve) => child.on("close", resolve));
    return { isDone: code === 0, outputs: parseOutputs(readFileSync(outputFile, "utf8")) };
  }

  private writeClaudeAnswers(answers: unknown[]) {
    rmSync(this.claude, { recursive: true, force: true });
    mkdirSync(this.claude);

    for (const [index, answer] of answers.entries()) {
      writeFileSync(path.join(this.claude, `answer-${index + 1}`), toClaudeResponse(answer));
    }
  }

  private readClaudeCalls(count: number): ClaudeCallTestModel[] {
    return Array.from({ length: count }, (_, index) => {
      const read = (name: string) => {
        return readFileSync(path.join(this.claude, `${name}-${index + 1}`), "utf8");
      };

      const tests = read("tests");
      return { args: read("args").split("\n"), tests: tests === "" ? [] : JSON.parse(tests) };
    });
  }
}

function toReviewResult({ answer, usage }: AnswerFile): ReviewResult {
  return {
    result: answer === null ? "" : JSON.stringify(answer),
    usage: answer === null ? "" : JSON.stringify(usage),
    claudeCalls: [],
  };
}

function toClaudeResponse(answer: unknown): string {
  return JSON.stringify({
    structured_output: answer,
    duration_ms: 30_000,
    num_turns: 2,
    total_cost_usd: 0.25,
    modelUsage: {
      opus: {
        inputTokens: 1,
        cacheReadInputTokens: 2,
        cacheCreationInputTokens: 3,
        outputTokens: 4,
      },
    },
  });
}

function toProcessEnv(env: Record<string, string>): NodeJS.ProcessEnv {
  return Object.assign(Object.create(null), env);
}

function parseOutputs(text: string): Outputs {
  const addressWithPassword = /:\/\/[^/\s"]+:[^/\s"]+@/;

  const pairs = text
    .split("\n")
    .filter((line) => line !== "" && !addressWithPassword.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]);

  return Object.fromEntries(pairs);
}

class GhServer {
  readonly address: string;
  private readonly server: Server;

  private constructor(server: Server) {
    const address = server.address();
    this.server = server;
    this.address = `http://127.0.0.1:${Object(address).port}`;
  }

  static async open(state: GitHubState): Promise<GhServer> {
    const github = createFakeGitHub(state);

    const server = createServer(async (request, response) => {
      const form = await new Request("http://gh", {
        method: "POST",
        headers: { "content-type": request.headers["content-type"] ?? "" },
        body: new Uint8Array(await buffer(request)),
      }).formData();

      const args = form.getAll("arg").map(String);
      const answer = await github.fetch(toRequest(args, form.get("input")));
      const text = await answer.text();
      response.statusCode = answer.status;
      response.end(args.includes("--slurp") ? `[${text}]` : text);
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return new GhServer(server);
  }

  async [Symbol.asyncDispose]() {
    this.server.close();
    this.server.closeAllConnections();
    await once(this.server, "close");
  }
}

function toRequest(args: string[], input: unknown): Request {
  const query = args.find((arg) => arg.startsWith("query="))?.slice("query=".length);

  if (query !== undefined) {
    const body = JSON.stringify({ query });
    return new Request("https://api.github.com/graphql", { method: "POST", body });
  }

  const route = args.find((arg) => arg.startsWith("repos/")) ?? "";
  const method = args.includes("--method") ? args[args.indexOf("--method") + 1] : "GET";
  const body = input === null ? null : String(input);
  return new Request(`https://api.github.com/${route}`, { method, body });
}
