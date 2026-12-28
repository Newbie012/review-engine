import type { App, Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";

type AccountsQuestion = { app: App; appInfo: AppInfo; home: Octokit };

export function isInAccounts(login: string, { home, accounts = [] }: AppInfo): boolean {
  const [owner = ""] = home.split("/");
  return [owner, ...accounts].some((account) => account.toLowerCase() === login.toLowerCase());
}

export async function openAccounts({ app, appInfo, home }: AccountsQuestion): Promise<Octokit[]> {
  if (appInfo.accounts === undefined) {
    return [home];
  }

  const { octokit } = app;

  const installations = await octokit.paginate(octokit.rest.apps.listInstallations, {
    per_page: 100,
  });

  const opened = installations.filter(({ account, suspended_at }) => {
    const login = account !== null && "login" in account ? account.login : "";
    return suspended_at === null && isInAccounts(login, appInfo);
  });

  return Promise.all(opened.map(({ id }) => app.getInstallationOctokit(id)));
}
