import type { App } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { handleEvent } from "./handle-event.ts";

type Delivery = { app: App; appInfo: AppInfo; request: Request };

export async function receiveWebhook({ app, appInfo, request }: Delivery): Promise<Response> {
  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  const isSigned = signature !== null && (await app.webhooks.verify(body, signature));

  if (!isSigned) {
    return new Response("The signature is wrong.", { status: 401 });
  }

  const name = request.headers.get("x-github-event");
  const isStarted = await handleEvent({ app, appInfo, name, event: JSON.parse(body) });

  return isStarted ? new Response("Started.", { status: 202 }) : new Response("Nothing to do.");
}
