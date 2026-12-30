import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { hasFeature } from "../settings/features.ts";
import { isGuest } from "../settings/guests.ts";
import { type Action, can, type Role } from "../settings/roles.ts";
import { hasSplitApps } from "../settings/split-apps.ts";
import { readRequiredEnv, writeOutput } from "./actions.ts";
import { appInfo } from "./app-info.ts";
import { GitHubRepository } from "./github.ts";
import { MainComment } from "./main-comment.ts";
import { toStatus } from "./progress.ts";
import { PullRequest } from "./pull-request.ts";
import { findRole } from "./find-role.ts";
import { findExcess } from "./pull-size.ts";
import { settings, settingsFile } from "./settings.ts";

type Participant = { login: string; role: Role | null };

const MEMORY_ACTIONS: Record<string, Action> = {
  organization: "change the shared memory",
  repository: "teach the repository's rules",
  contributor: "change the shared memory",
};

const codeAccess = hasSplitApps(appInfo) ? "read" : "write";
const repository = new GitHubRepository(readRequiredEnv("REPOSITORY"));
const pull = new PullRequest(repository, readRequiredEnv("PR_NUMBER"));

const bot = `${readRequiredEnv("APP_SLUG")}[bot]`;
const isGuestRun = hasFeature(appInfo, "guests") && isStartedByGuest();
const isRepeated = readRequiredEnv("GITHUB_RUN_ATTEMPT") !== "1";

if (isGuestRun && !isRepeated) {
  await setTimeout(Number(readRequiredEnv("QUIET_SECONDS")) * 1000);
}

const { title, author, openedAt, sha, isFork, isLabeled } = pull.readInfo();
const mode = findMode();

if (mode === "review" || mode === "reply") {
  pull.setStatus(sha, { state: "pending", description: "Reviewing" });
}

writeOutput("mode", mode);
writeOutput("head-sha", sha);
writeOutput("title", title);
writeOutput("author", author);
writeOutput("opened-at", openedAt);
writeOutput("is-fork", String(isFork));
writeOutput("tone", settings.tone);
writeOutput("code-access", codeAccess);
writeOutput("read-at", new Date().toISOString().replace(/\.\d+/, ""));

const participants = ["review", "reply", "learn"].includes(mode) ? findParticipants() : [];
writeOutput("people", describePeople(participants));
writeOutput("memory-parts", mode === "learn" ? listMemoryParts(participants) : "none");

writeOutput(
  "schema",
  JSON.stringify(JSON.parse(readFileSync(new URL("schema.json", import.meta.url), "utf8"))),
);

function findMode(): string {
  const trigger = readRequiredEnv("TRIGGER");

  if (isFork && trigger === "learn") {
    console.log("Skipping: there is nothing to learn from the single reviews of a fork.");
    return "skip";
  }

  const comment = new MainComment(pull, bot);
  const { progress } = comment;
  const isCheckedByServer = trigger === "again" || trigger === "reply";
  const isAfterReview = trigger === "learn" && progress.reviews > 0;

  if (isGuestRun) {
    const isReviewed = progress.guestSha === sha && !isRepeated;

    if (isReviewed || !pull.readGuestInfo().isReady) {
      console.log("Skipping: this PR of a guest has nothing to review.");
      return "skip";
    }
  } else if (!isCheckedByServer && !isAfterReview && !isLabeledByDeveloper()) {
    console.log("Skipping: whoever added the label can't start reviews.");
    return "skip";
  }

  if (isFork && isLabeled) {
    pull.removeLabel(appInfo.name);
  }

  if (trigger === "learn") {
    return "learn";
  }

  if (trigger === "reply" && progress.reviews > 0 && !isFork) {
    return "reply";
  }

  const excess = findExcess({
    files: pull.readFiles(),
    attributes: repository.findFile(".gitattributes") ?? "",
    settings,
  });

  if (excess !== null) {
    const rejected = {
      ...progress,
      isRejected: true,
      unreviewedPushes: 0,
      note: `This PR is too big to review. It changes ${excess.size}, and the limit is ${excess.limit}. Deleted files and files that the settings leave out don't count. Split it into PRs that each work on their own.`,
    };

    comment.save(rejected);
    pull.setStatus(sha, { state: "failure", description: `1/5: too big (${excess.size})` });
    return "rejected";
  }

  if (trigger === "again" || isFork) {
    const reviewLimit = progress.reviews + settings.maxReviews;
    const guestSha = isGuestRun ? { guestSha: sha } : {};
    comment.showRunning({ ...progress, ...guestSha, reviewLimit, unreviewedPushes: 0 });
    return "review";
  }

  if (progress.reviews >= progress.reviewLimit) {
    const paused = { ...progress, unreviewedPushes: progress.unreviewedPushes + 1 };
    comment.save(paused);
    pull.setStatus(sha, toStatus(paused));
    return "paused";
  }

  comment.showRunning(progress);
  return "review";
}

function isStartedByGuest(): boolean {
  const { author, isLabeled } = pull.readGuestInfo();

  return (
    readRequiredEnv("TRIGGER") === "review" &&
    !isLabeled &&
    author !== null &&
    author.login === readRequiredEnv("STARTED_BY") &&
    isGuest(author, { appInfo, settings: settingsFile })
  );
}

function isLabeledByDeveloper(): boolean {
  const labeler = pull.findLabeler(appInfo.name);

  return (
    labeler !== null &&
    (labeler.login === bot || can(findRole(repository, labeler), "start reviews"))
  );
}

function findParticipants(): Participant[] {
  return pull
    .readParticipants()
    .map((person) => ({ login: person.login, role: findRole(repository, person) }));
}

function describePeople(participants: Participant[]): string {
  const people = participants
    .filter(({ role }) => can(role, "talk to the reviewer"))
    .map(({ login, role }) => `${login} (${role})`)
    .join(", ");

  return people === "" ? "nobody yet" : people;
}

function listMemoryParts(participants: Participant[]): string {
  const parts = Object.entries(MEMORY_ACTIONS)
    .filter(([, action]) => participants.some(({ role }) => can(role, action)))
    .map(([part]) => part)
    .filter((part) => part !== "contributor" || appInfo.remembersPeople !== false)
    .join(", ");

  return parts === "" ? "none" : parts;
}
