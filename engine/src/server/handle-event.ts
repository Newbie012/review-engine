import type { AppInfo } from "../settings/app-info.ts";
import { isInAccounts } from "./accounts.ts";
import { addReviewLabel } from "./add-review-label.ts";
import { CommentReactions } from "./comment-reactions.ts";
import { HomeRepository } from "./home-repository.ts";
import { isAllowed } from "./is-allowed.ts";
import { writeLog } from "./log.ts";
import { type Apps, openInstallation } from "./open-app.ts";
import { isLabeledByGuest, startGuestReview } from "./start-guest-review.ts";
import { findTrigger, type WebhookEvent } from "./trigger.ts";

export type ReceivedEvent = Apps & {
  appInfo: AppInfo;
  name: string | null;
  event: WebhookEvent;
  since?: string;
};

export async function handleEvent(received: ReceivedEvent): Promise<boolean> {
  const { app, internalApp, appInfo, name: eventName, event, since } = received;
  const trigger = findTrigger({
    name: eventName,
    event,
    reviewer: appInfo.name,
  });

  if (trigger === null || !isInAccounts(event.repository.owner.login, appInfo)) {
    return startGuestReview(received);
  }

  const { owner, name } = event.repository;
  const { kind, number, repliesTo, askedBy } = trigger;
  const github = await openInstallation(app, event.installation.id);

  if (repliesTo !== undefined) {
    const { data } = await github.rest.pulls.getReviewComment({
      owner: owner.login,
      repo: name,
      comment_id: repliesTo,
    });

    if (data.user.login !== `${appInfo.name}[bot]`) {
      return false;
    }
  }

  const home = await HomeRepository.open(internalApp, appInfo);

  const canStart = await isAllowed({
    github,
    home,
    appInfo,
    repository: `${owner.login}/${name}`,
    trigger,
  });

  const line = {
    person: event.sender.login,
    repository: `${owner.login}/${name}`,
    number,
    kind,
  };

  if (!canStart) {
    if (askedBy !== null) {
      writeLog({ ...line, outcome: "refused" });
    }

    return startGuestReview(received);
  }

  if (await isLabeledByGuest(received, home)) {
    return false;
  }

  const reactions =
    event.action === "created" && event.comment !== undefined
      ? new CommentReactions({
          github,
          comment: { owner: owner.login, repo: name, comment_id: event.comment.id },
          isInThread: event.issue === undefined,
        })
      : undefined;

  if (since !== undefined) {
    const isHandled =
      reactions === undefined
        ? await home.hasRun({
            trigger: kind === "label" ? "review" : kind,
            repository: line.repository,
            number,
            since,
          })
        : await reactions.hasOneBy(`${appInfo.name}[bot]`);

    if (isHandled) {
      return false;
    }
  }

  const pull = { owner: owner.login, repository: name, number: String(number) };

  if (kind === "label") {
    await addReviewLabel({ github, appInfo }, pull);
  } else {
    const commentedAt = event.comment?.created_at ?? "";

    await home.startReview({
      ...pull,
      trigger: kind,
      "commented-at": commentedAt,
      "started-by": event.sender.login,
    });
  }

  await reactions?.addEyes();
  writeLog({ ...line, outcome: "started" });
  return true;
}
