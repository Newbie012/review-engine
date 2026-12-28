import { spawnSync } from "node:child_process";
import { readRequiredEnv, stopWithError } from "../actions.ts";
import type { Usage } from "../run-metrics.ts";

type ModelUsage = {
  inputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  outputTokens: number;
};

type Response<T> = {
  structured_output?: T;
  duration_ms: number;
  num_turns: number;
  total_cost_usd: number;
  modelUsage: Record<string, ModelUsage>;
};

type ReaderResult<T> = { answer: T; usage: Usage };

const READ_ONLY = [
  "--restricted",
  "--strict-mcp-config",
  "--disable-slash-commands",
  "--no-session-persistence",
  ...["--tools", "Read,Grep,Glob"],
  ...["--allowedTools", "Read(./**)"],
  ...["--permission-mode", "dontAsk"],
];

export function askReader<T>(task: string, schema: object): ReaderResult<T> {
  const { PATH, HOME, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY } = process.env;

  const prompt = [
    `Follow engine/src/review/instructions.md for ${readRequiredEnv("REPOSITORY")}#${readRequiredEnv("PR_NUMBER")}, and engine/src/review/fork/instructions.md where it says something else.`,
    "Mode: review.",
    `Your memory: memory/organization.md, memory/${readRequiredEnv("REPOSITORY")}.md and memory/contributors/${readRequiredEnv("AUTHOR")}.md.`,
    `Your own earlier comments are by \`${readRequiredEnv("APP_SLUG")}[bot]\`.`,
    `People who decide: ${readRequiredEnv("PEOPLE")}.`,
    `Your tone: ${readRequiredEnv("TONE")}`,
    task,
  ].join("\n");

  const { stdout, stderr } = spawnSync(
    "claude",
    [
      ...["--print", prompt],
      ...["--model", "claude-opus-5-6"],
      ...["--output-format", "json"],
      ...["--json-schema", JSON.stringify(schema)],
      ...READ_ONLY,
    ],
    {
      encoding: "utf8",
      env: {
        PATH,
        HOME,
        ...(CLAUDE_CODE_OAUTH_TOKEN && { CLAUDE_CODE_OAUTH_TOKEN }),
        ...(ANTHROPIC_API_KEY && { ANTHROPIC_API_KEY }),
      },
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  const response = readResponse<T>(stdout);

  return response?.structured_output === undefined
    ? stopWithError(`The review returned no result. ${stderr.trim()}`)
    : { answer: response.structured_output, usage: toUsage(response) };
}

function readResponse<T>(text: string): Response<T> | null {
  return text.trim() === "" ? null : JSON.parse(text);
}

function toUsage(response: Response<unknown>): Usage {
  const models = Object.values(response.modelUsage);

  const inputs = models.flatMap((model) => {
    return [model.inputTokens, model.cacheReadInputTokens, model.cacheCreationInputTokens];
  });

  return {
    seconds: Math.round(response.duration_ms / 1000),
    turns: response.num_turns,
    cost: response.total_cost_usd,
    inputTokens: sum(inputs),
    outputTokens: sum(models.map(({ outputTokens }) => outputTokens)),
    models: Object.keys(response.modelUsage),
  };
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}
