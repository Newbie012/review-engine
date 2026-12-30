import { App, Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import type { Env } from "./env.ts";

const GitHub = Octokit.defaults({ throttle: { enabled: false } });

export type AppSecrets = Omit<Env, "ASSETS">;

export type Apps = { app: App; homeApp: App };

export function openApps(secrets: AppSecrets, appInfo: AppInfo): Apps {
  const app = new App({
    Octokit: GitHub,
    appId: secrets.APP_ID,
    privateKey: secrets.APP_PRIVATE_KEY,
    webhooks: { secret: secrets.WEBHOOK_SECRET },
    oauth: { clientId: secrets.APP_CLIENT_ID, clientSecret: secrets.APP_CLIENT_SECRET },
  });

  return { app, homeApp: appInfo.hasHomeApp === true ? openHomeApp(secrets) : app };
}

function openHomeApp({ HOME_APP_ID, HOME_APP_PRIVATE_KEY }: AppSecrets): App {
  if (HOME_APP_ID === undefined || HOME_APP_PRIVATE_KEY === undefined) {
    throw new Error("Set HOME_APP_ID and HOME_APP_PRIVATE_KEY, because app.json has hasHomeApp.");
  }

  return new App({ Octokit: GitHub, appId: HOME_APP_ID, privateKey: HOME_APP_PRIVATE_KEY });
}
