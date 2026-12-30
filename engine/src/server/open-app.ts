import { App, Octokit } from "octokit";
import type { Env } from "./env.ts";

const GitHub = Octokit.defaults({ throttle: { enabled: false } });

const NEVER_RETRY = [400, 403, 404, 410, 422, 451];

export type AppSecrets = Omit<Env, "ASSETS">;

export type Apps = { app: App; internalApp: App };

export function openApps(secrets: AppSecrets, isSplit: boolean): Apps {
  const app = new App({
    Octokit: GitHub,
    appId: secrets.APP_ID,
    privateKey: secrets.APP_PRIVATE_KEY,
    webhooks: { secret: secrets.WEBHOOK_SECRET },
    oauth: { clientId: secrets.APP_CLIENT_ID, clientSecret: secrets.APP_CLIENT_SECRET },
  });

  return { app, internalApp: isSplit ? openInternalApp(secrets) : app };
}

export async function openInstallation({ octokit }: App, id: number): Promise<Octokit> {
  const { data } = await octokit.rest.apps.createInstallationAccessToken({ installation_id: id });
  return new GitHub({ auth: data.token, retry: { doNotRetry: NEVER_RETRY } });
}

function openInternalApp({ INTERNAL_APP_ID, INTERNAL_APP_PRIVATE_KEY }: AppSecrets): App {
  if (INTERNAL_APP_ID === undefined || INTERNAL_APP_PRIVATE_KEY === undefined) {
    throw new Error(
      'Set INTERNAL_APP_ID and INTERNAL_APP_PRIVATE_KEY, because "apps" in app.json is "split".',
    );
  }

  return new App({ Octokit: GitHub, appId: INTERNAL_APP_ID, privateKey: INTERNAL_APP_PRIVATE_KEY });
}
