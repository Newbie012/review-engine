import { hasFeature } from "../settings/features.ts";
import { findLimitsOf, isGuest } from "../settings/guests.ts";
import { isInAccounts } from "./accounts.ts";
import { GuestReviews } from "./guest-reviews.ts";
import type { ReceivedEvent } from "./handle-event.ts";
import { HomeRepository } from "./home-repository.ts";
import { writeLog } from "./log.ts";
import { isFork, type PullRequest, type WebhookEvent } from "./trigger.ts";

const ACTIONS = ["opened", "ready_for_review", "synchronize"];

export async function startGuestReview(received: ReceivedEvent): Promise<boolean> {
  const { internalApp, appInfo, name, event, since } = received;

  if (!hasFeature(appInfo, "guests") || name !== "pull_request") {
    return false;
  }

  const pull = findPull(event, appInfo.name);
  const { owner, name: repo, full_name: repository } = event.repository;

  if (pull === null || !isInAccounts(owner.login, appInfo)) {
    return false;
  }

  const home = await HomeRepository.open(internalApp, appInfo);
  const settings = await home.readSettings();
  const { number, user: author } = pull;

  if (!isGuest(author, { appInfo, settings })) {
    return false;
  }

  const reviews = new GuestReviews(home);

  const place = await reviews.takePlace({
    pull: { repository, number, guest: author.id },
    pushedAt: since === undefined ? Date.now() : Date.parse(since),
    limits: findLimitsOf(author, settings),
  });

  if (place === "covered") {
    return false;
  }

  const line = { person: author.login, repository, number, kind: "guest" };

  if (place === "limited") {
    writeLog({ ...line, outcome: "limited" });
    return false;
  }

  try {
    await home.startReview({
      owner: owner.login,
      repository: repo,
      number: String(number),
      trigger: "review",
      "commented-at": "",
      "started-by": author.login,
    });
  } catch (error) {
    await reviews.giveBack(place);
    throw error;
  }

  writeLog({ ...line, outcome: "started" });
  return true;
}

export async function isLabeledByGuest(
  { appInfo, event }: ReceivedEvent,
  home: HomeRepository,
): Promise<boolean> {
  return (
    hasFeature(appInfo, "guests") &&
    event.action === "labeled" &&
    isGuest(event.sender, { appInfo, settings: await home.readSettings() })
  );
}

function findPull(event: WebhookEvent, reviewer: string): PullRequest | null {
  const { action, pull_request: pull, sender, repository } = event;

  const canStart =
    pull !== undefined &&
    ACTIONS.includes(action) &&
    !pull.draft &&
    isFork(event) &&
    pull.base.ref === repository.default_branch &&
    pull.user.type === "User" &&
    (action !== "synchronize" || pull.user.id === sender.id) &&
    !pull.labels.some(({ name }) => name === reviewer);

  return canStart ? pull : null;
}
