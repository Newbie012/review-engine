import type { App } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { isInAccounts } from "./accounts.ts";
import { addReviewLabel } from "./add-review-label.ts";
import { HomeRepository } from "./home-repository.ts";
import { isAllowed } from "./is-allowed.ts";
import { writeLog } from "./log.ts";
import { findTrigger, type WebhookEvent } from "./trigger.ts";

type ReceivedEvent = {
  app: App;
  appInfo: AppInfo;
  name: string | null;
  event: WebhookEvent;
  since?: string;
};

export async function handleEvent(received: ReceivedEvent): Promise<boolean> {
  const { app, appInfo, name: eventName, event, since } = received;
  const trigger = findTrigger({
    name: eventName,
    event,
    reviewer: appInfo.name,
  });

  if (trigger === null || !isInAccounts(event.repository.owner.login, appInfo)) {
    return false;
  }

  const { owner, name } = event.repository;
  const { kind, number, repliesTo, askedBy } = trigger;
  const github = await app.getInstallationOctokit(event.installation.id);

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

  const home = await HomeRepository.open(app, appInfo);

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

    return false;
  }

  if (since !== undefined) {
    const started = { trigger: kind === "label" ? "review" : kind, repository: line.repository };

    if (await home.hasRun({ ...started, number, since })) {
      return false;
    }
  }

  if (event.action === "created" && event.comment !== undefined) {
    const comment = { owner: owner.login, repo: name, comment_id: event.comment.id };

    if (event.issue === undefined) {
      await github.rest.reactions.createForPullRequestReviewComment({
        ...comment,
        content: "eyes",
      });
    } else {
      await github.rest.reactions.createForIssueComment({ ...comment, content: "eyes" });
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

  writeLog({ ...line, outcome: "started" });
  return true;
}
