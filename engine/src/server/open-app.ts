import { App, Octokit } from "octokit";
import type { Env } from "./env.ts";

const GitHub = Octokit.defaults({ throttle: { enabled: false } });

export type AppSecrets = Omit<Env, "ASSETS">;

export function openApp(secrets: AppSecrets): App {
  return new App({
    Octokit: GitHub,
    appId: secrets.APP_ID,
    privateKey: secrets.APP_PRIVATE_KEY,
    webhooks: { secret: secrets.WEBHOOK_SECRET },
    oauth: { clientId: secrets.APP_CLIENT_ID, clientSecret: secrets.APP_CLIENT_SECRET },
  });
}
