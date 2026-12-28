import type { App } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { isInAccounts } from "./accounts.ts";
import { addReviewLabel } from "./add-review-label.ts";
import { HomeRepository } from "./home-repository.ts";
import { isAllowed } from "./is-allowed.ts";
import { writeLog } from "./log.ts";
import { findTrigger, type WebhookEvent } from "./trigger.ts";

type Delivery = { app: App; appInfo: AppInfo; request: Request };

export async function receiveWebhook({ app, appInfo, request }: Delivery): Promise<Response> {
  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  const isSigned = signature !== null && (await app.webhooks.verify(body, signature));

  if (!isSigned) {
    return new Response("The signature is wrong.", { status: 401 });
  }

  const event: WebhookEvent = JSON.parse(body);

  const trigger = findTrigger({
    name: request.headers.get("x-github-event"),
    event,
    reviewer: appInfo.name,
  });

  if (trigger === null || !isInAccounts(event.repository.owner.login, appInfo)) {
    return new Response("Nothing to do.");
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
      return new Response("Nothing to do.");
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

    return new Response("Nothing to do.");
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
  return new Response("Started.", { status: 202 });
}
