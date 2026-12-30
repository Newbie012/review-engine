import { spawnSync } from "node:child_process";
import { createPrivateKey } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { App } from "octokit";
import { appInfo } from "../review/app-info.ts";
import { hasSplitApps } from "../settings/split-apps.ts";
import { registerApp } from "./register-app.ts";

const SECRETS_FILE = "secrets.env";

const SECRETS = [
  "APP_ID",
  "APP_PRIVATE_KEY",
  "WEBHOOK_SECRET",
  "APP_CLIENT_ID",
  "APP_CLIENT_SECRET",
];

if (existsSync(SECRETS_FILE)) {
  console.log(`Going on with the app in ${SECRETS_FILE}. To create another one, move it away.`);
} else if (hasSplitApps(appInfo)) {
  throw new Error("Create both apps by hand, as engine/docs/set-up.md says.");
} else {
  await createApp();
}

const { APP_ID = "", APP_PRIVATE_KEY = "", APP_CLIENT_ID = "" } = readSecrets();
const app = await findApp();

if (app.client_id !== APP_CLIENT_ID) {
  throw new Error(`The APP_CLIENT_ID in ${SECRETS_FILE} isn't the one of ${app.html_url}.`);
}

runGh({
  args: ["variable", "set", "APP_CLIENT_ID", "-R", appInfo.repository, "--body", APP_CLIENT_ID],
});

runGh({
  args: ["secret", "set", "APP_PRIVATE_KEY", "-R", appInfo.repository],
  input: APP_PRIVATE_KEY.replaceAll("\\n", "\n"),
});

console.log(`The app is ready, and ${SECRETS_FILE} has the secrets for its server.`);

if (app.slug !== appInfo.name) {
  console.log(`It has another name on GitHub. Change "name" in app.json to "${app.slug}".`);
}

console.log("Start the server with the secrets, as engine/docs/set-up.md says.");
console.log(`Then choose the app's repositories, with ${appInfo.repository} among them:`);
console.log(`${app.html_url}/installations/new`);

function readSecrets(): NodeJS.Dict<string> {
  const secrets = parseEnv(readFileSync(SECRETS_FILE, "utf8"));
  const missing = SECRETS.filter((name) => !secrets[name]);

  if (missing.length > 0) {
    throw new Error(`${SECRETS_FILE} has no ${missing.join(", ")}.`);
  }

  return secrets;
}

async function findApp() {
  try {
    const { octokit } = new App({ appId: APP_ID, privateKey: APP_PRIVATE_KEY });
    const { data } = await octokit.request("GET /app");

    if (data === null) {
      throw new Error("GitHub sent no app.");
    }

    return data;
  } catch (error) {
    throw new Error(`GitHub didn't accept the APP_ID and APP_PRIVATE_KEY in ${SECRETS_FILE}.`, {
      cause: error,
    });
  }
}

async function createApp() {
  const [owner = ""] = appInfo.repository.split("/");
  const app = await registerApp(owner);
  const privateKey = createPrivateKey(app.pem).export({ type: "pkcs8", format: "pem" }).toString();

  const secrets = {
    APP_ID: app.id,
    APP_PRIVATE_KEY: privateKey.replaceAll("\n", "\\n"),
    WEBHOOK_SECRET: app.webhook_secret,
    APP_CLIENT_ID: app.client_id,
    APP_CLIENT_SECRET: app.client_secret,
  };

  const lines = Object.entries(secrets).map(([name, value]) => `${name}=${value}\n`);
  writeFileSync(SECRETS_FILE, lines.join(""), { mode: 0o600, flag: "wx" });
}

type Command = { args: string[]; input?: string };

function runGh({ args, input }: Command) {
  const { status, stdout, stderr } = spawnSync("gh", args, { encoding: "utf8", input });

  if (status !== 0) {
    throw new Error(
      `gh ${args.slice(0, 3).join(" ")} failed. Fix it and run setup again, which goes on with the app in ${SECRETS_FILE}.\n${stdout}${stderr}`,
    );
  }
}
