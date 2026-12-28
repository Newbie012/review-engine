import { readRequiredEnv, writeOutput } from "./actions.ts";
import { FindingSender } from "./finding-sender.ts";
import { GitHubRepository } from "./github.ts";
import { MainComment } from "./main-comment.ts";
import { findScore, toStatus } from "./progress.ts";
import { PullRequest } from "./pull-request.ts";
import { readResult } from "./result.ts";

type NumberedFinding = { number: number };

const pull = new PullRequest(
  new GitHubRepository(readRequiredEnv("REPOSITORY")),
  readRequiredEnv("PR_NUMBER"),
);

const isReview = readRequiredEnv("MODE") === "review";
const sha = readRequiredEnv("HEAD_SHA");

process.on("exit", (code) => {
  if (code !== 0) {
    pull.setStatus(sha, { state: "error", description: "The review didn't finish" });
  }
});

const comment = new MainComment(pull, `${readRequiredEnv("APP_SLUG")}[bot]`);
const { progress } = comment;

if (isReview && readRequiredEnv("RESULT") === "") {
  comment.save({ ...progress, note: "The last review didn't finish." });
}

const result = readResult();

for (const { commentId, body } of result.replies) {
  if (body === "") {
    pull.approveComment(commentId);
  } else {
    pull.reply(commentId, body);
  }
}

if (result.answer !== "") {
  pull.comment(result.answer);
}

pull.resolveOwnThreads(
  progress.findings.filter(isFixed).flatMap(({ commentId }) => commentId ?? []),
);

const sender = new FindingSender(pull, sha);
const added = sender.send(result.findings, progress.lastNumber);

const open = added.map(({ number, severity, title, commentId }) => ({
  number,
  severity,
  title,
  commentId,
}));

const next = {
  ...progress,
  ...(isReview ? { reviews: progress.reviews + 1, unreviewedPushes: 0 } : {}),
  note: result.note,
  summary: result.summary,
  checked: result.checked,
  isRejected: result.rejected,
  findings: [...progress.findings.filter((finding) => !isFixed(finding)), ...open],
  lastNumber: progress.lastNumber + added.length,
  readAt: readRequiredEnv("READ_AT"),
};

comment.save(next);
pull.setStatus(sha, toStatus(next));
writeOutput("score", String(findScore(next)));
writeOutput("findings", JSON.stringify(added));

function isFixed({ number }: NumberedFinding): boolean {
  return result.fixed.includes(number);
}
