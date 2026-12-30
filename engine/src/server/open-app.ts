import { App, Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { hasSplitApps } from "../settings/split-apps.ts";
import type { Env } from "./env.ts";

const GitHub = Octokit.defaults({ throttle: { enabled: false } });

export type AppSecrets = Omit<Env, "ASSETS">;

export type Apps = { app: App; internalApp: App };

export function openApps(secrets: AppSecrets, appInfo: AppInfo): Apps {
  const app = new App({
    Octokit: GitHub,
    appId: secrets.APP_ID,
    privateKey: secrets.APP_PRIVATE_KEY,
    webhooks: { secret: secrets.WEBHOOK_SECRET },
    oauth: { clientId: secrets.APP_CLIENT_ID, clientSecret: secrets.APP_CLIENT_SECRET },
  });

  return { app, internalApp: hasSplitApps(appInfo) ? openInternalApp(secrets) : app };
}

function openInternalApp({ INTERNAL_APP_ID, INTERNAL_APP_PRIVATE_KEY }: AppSecrets): App {
  if (INTERNAL_APP_ID === undefined || INTERNAL_APP_PRIVATE_KEY === undefined) {
    throw new Error(
      'Set INTERNAL_APP_ID and INTERNAL_APP_PRIVATE_KEY, because "apps" in app.json is "split".',
    );
  }

  return new App({ Octokit: GitHub, appId: INTERNAL_APP_ID, privateKey: INTERNAL_APP_PRIVATE_KEY });
}
