import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { toMemoryPath } from "../settings/paths.ts";
import { readRequiredEnv, stopWithError, writeOutput } from "./actions.ts";
import { GitHubRepository } from "./github.ts";
import { type Memory, readResult } from "./result.ts";

const MAX_LENGTH = 12_000;
const MAX_TRIES = 5;

const { memory } = readResult();
const repository = readRequiredEnv("REPOSITORY");
const author = readRequiredEnv("AUTHOR");
const home = new GitHubRepository(readRequiredEnv("GITHUB_REPOSITORY"));

const parts = readRequiredEnv("MEMORY_PARTS").split(", ");

const isSaved =
  saveMemory("organization", "organization") &&
  saveMemory("repository", repository) &&
  (author === "" || saveMemory("contributor", `contributors/${author}`));

if (!isSaved) {
  startAgain();
}

function saveMemory(part: keyof Memory, name: string): boolean {
  const text = memory[part];

  if (text === "") {
    return true;
  }

  if (!parts.includes(part)) {
    console.log(`Not saving ${name}: nobody who may change it took part in this PR.`);
    return true;
  }

  if (text.length > MAX_LENGTH) {
    stopWithError(`${name} has ${text.length} characters. The limit is ${MAX_LENGTH}.`);
  }

  const path = toMemoryPath(name);

  return home.save(`contents/${path}`, {
    message: `Learn from ${repository}#${readRequiredEnv("PR_NUMBER")}`,
    content: Buffer.from(text).toString("base64"),
    ...(existsSync(path) && { sha: findSha(path) }),
  });
}

function startAgain() {
  const tries = Number(readRequiredEnv("EARLIER_TRIES")) + 1;

  if (tries >= MAX_TRIES) {
    stopWithError(`The memory changed during each of ${tries} tries to learn from this PR.`);
  }

  console.log("The memory changed in the meantime. Learning again, from the newest one.");
  const [owner = "", name = ""] = repository.split("/");

  home.startWorkflow("review.yml", {
    owner,
    repository: name,
    number: readRequiredEnv("PR_NUMBER"),
    trigger: "learn",
    "started-by": readRequiredEnv("STARTED_BY"),
    "earlier-tries": String(tries),
  });

  writeOutput("learns-again", "true");
}

function findSha(path: string): string {
  return spawnSync("git", ["hash-object", path], { encoding: "utf8" }).stdout.trim();
}
