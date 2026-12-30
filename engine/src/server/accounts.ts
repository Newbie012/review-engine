import type { App, Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { openInstallation } from "./open-app.ts";

export function isInAccounts(login: string, { repository, accounts = [] }: AppInfo): boolean {
  const [owner = ""] = repository.split("/");
  return [owner, ...accounts].some((account) => account.toLowerCase() === login.toLowerCase());
}

export async function openAccounts(app: App, appInfo: AppInfo): Promise<Octokit[]> {
  const { octokit } = app;

  const installations = await octokit.paginate(octokit.rest.apps.listInstallations, {
    per_page: 100,
  });

  const opened = installations.filter(({ account, suspended_at }) => {
    const login = account !== null && "login" in account ? account.login : "";
    return suspended_at === null && isInAccounts(login, appInfo);
  });

  return Promise.all(opened.map(({ id }) => openInstallation(app, id)));
}
