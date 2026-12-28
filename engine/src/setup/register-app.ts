import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { appInfo } from "../review/app-info.ts";

const PORT = 4870;
const HOME_PAGE = process.env.SETUP_URL ?? `http://localhost:${PORT}`;

type RegisteredApp = {
  id: number;
  client_id: string;
  client_secret: string;
  pem: string;
  webhook_secret: string;
};

export async function registerApp(owner: string): Promise<RegisteredApp> {
  const code = await askForApproval(owner);

  const response = await fetch(`https://api.github.com/app-manifests/${code}/conversions`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`GitHub didn't create the app: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function askForApproval(owner: string): Promise<string> {
  const state = randomUUID();
  const { promise: code, resolve } = Promise.withResolvers<string>();

  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", HOME_PAGE);
    const received = searchParams.get("code");

    if (pathname === "/created" && searchParams.get("state") === state && received !== null) {
      response.end("The app is created. You can close this page.");
      resolve(received);
    } else {
      response.setHeader("content-type", "text/html").end(buildForm(owner, state));
    }
  });

  server.listen(PORT, "127.0.0.1");
  await once(server, "listening");
  console.log(`Open ${HOME_PAGE} and create the app.`);

  try {
    return await code;
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

function buildForm(owner: string, state: string): string {
  const manifest = JSON.stringify({
    name: appInfo.name,
    url: "https://github.com",
    hook_attributes: { url: appInfo.site },
    redirect_url: `${HOME_PAGE}/created`,
    callback_urls: [`${appInfo.site}/signed-in`],
    public: appInfo.accounts !== undefined,
    default_permissions: {
      actions: "write",
      contents: "write",
      issues: "write",
      pull_requests: "write",
      statuses: "write",
    },
    default_events: ["pull_request", "issue_comment", "pull_request_review_comment"],
  });

  return `<!doctype html>
<meta name="viewport" content="width=device-width">
<form method="post" action="https://github.com/organizations/${owner}/settings/apps/new?state=${state}">
  <input type="hidden" name="manifest" value="${manifest.replaceAll('"', "&quot;")}">
  <button>Create the app on GitHub</button>
</form>`;
}
