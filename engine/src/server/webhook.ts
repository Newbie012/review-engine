import type { AppInfo } from "../settings/app-info.ts";
import { handleEvent } from "./handle-event.ts";
import type { Apps } from "./open-app.ts";

type Delivery = Apps & { appInfo: AppInfo; request: Request };

export async function receiveWebhook(delivery: Delivery): Promise<Response> {
  const { app, internalApp, appInfo, request } = delivery;
  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  const isSigned = signature !== null && (await app.webhooks.verify(body, signature));

  if (!isSigned) {
    return new Response("The signature is wrong.", { status: 401 });
  }

  const name = request.headers.get("x-github-event");
  const isStarted = await handleEvent({ app, internalApp, appInfo, name, event: JSON.parse(body) });

  return isStarted ? new Response("Started.", { status: 202 }) : new Response("Nothing to do.");
}
