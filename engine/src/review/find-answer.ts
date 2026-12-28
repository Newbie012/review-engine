import { readRequiredEnv, writeOutput } from "./actions.ts";
import { GitHubRepository } from "./github.ts";
import { MainComment } from "./main-comment.ts";
import { PullRequest } from "./pull-request.ts";

const pull = new PullRequest(
  new GitHubRepository(readRequiredEnv("REPOSITORY")),
  readRequiredEnv("PR_NUMBER"),
);

const { progress } = new MainComment(pull, `${readRequiredEnv("APP_SLUG")}[bot]`);
const isAnswered = readRequiredEnv("COMMENTED_AT") < progress.readAt;

if (isAnswered) {
  console.log("Nothing to do: the last review already read this comment.");
}

writeOutput("is-answered", String(isAnswered));
