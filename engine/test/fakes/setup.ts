import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import type { AppManifestTestModel, SetupTestModel } from "../glossary.ts";
import { app } from "./github.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const CODE = "code-from-github";

const GH = `#!/bin/sh
[ -e signed-out ] && echo "To get started, run: gh auth login" >&2 && exit 1
call=$(ls | grep -c '^command-')
printf '%s' "$*" > "command-$call"
cat > "input-$call"
`;

type Start = { isSignedIn: boolean };

export class Setup {
  private readonly dir = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-"));
  private readonly secrets: Record<string, string>;
  private child: ChildProcess | undefined;
  private output = "";

  constructor(secrets: Record<string, string>, appInfo: string) {
    this.secrets = secrets;

    for (const part of ["src/setup", "src/settings", "src/review/app-info.ts", "package.json"]) {
      cpSync(path.join(ROOT, part), path.join(this.dir, part), { recursive: true });
    }

    symlinkSync(path.join(ROOT, "node_modules"), path.join(this.dir, "node_modules"));
    writeFileSync(path.join(this.dir, "app.json"), appInfo);
    writeFileSync(path.join(this.dir, "name"), app.name);
    writeFileSync(path.join(this.dir, "gh"), GH, { mode: 0o755 });
    writeFileSync(path.join(this.dir, "github.mjs"), createGitHubScript(secrets));
  }

  writeSecrets(changes: Record<string, string>) {
    const secrets = Object.entries({ ...this.secrets, ...changes });
    const lines = secrets.map(([name, value]) => `${name}=${value.replaceAll("\n", "\\n")}`);
    writeFileSync(path.join(this.dir, "secrets.env"), lines.join("\n"));
  }

  start({ isSignedIn }: Start) {
    this.output = "";
    rmSync(path.join(this.dir, "signed-out"), { force: true });

    if (!isSignedIn) {
      writeFileSync(path.join(this.dir, "signed-out"), "");
    }

    this.child = spawn(process.execPath, ["--import", "./github.mjs", "src/setup/index.ts"], {
      cwd: this.dir,
      env: Object.assign(Object.create(null), { PATH: `${this.dir}:${process.env.PATH}` }),
    });

    this.child.stdout?.on("data", (part) => (this.output += part));
    this.child.stderr?.on("data", (part) => (this.output += part));
  }

  async createApp(name: string): Promise<AppManifestTestModel> {
    writeFileSync(path.join(this.dir, "name"), name);
    const page = await this.findPage();
    const form = await openPage(page);
    const [, state] = /state=([\w-]+)/.exec(form) ?? [];
    const [, manifest = ""] = /name="manifest" value="([^"]+)"/.exec(form) ?? [];

    await openPage(`${page}/created?code=${CODE}&state=${state}`);
    return JSON.parse(manifest.replaceAll("&quot;", '"'));
  }

  async finish(): Promise<SetupTestModel> {
    await this.waitForExit();
    const files = readdirSync(this.dir).sort();
    const commands = files.filter((name) => name.startsWith("command-"));

    return {
      secrets: files.includes("secrets.env") ? parseEnv(this.read("secrets.env")) : {},
      ghCalls: commands.map((name) => ({
        command: this.read(name),
        input: this.read(name.replace("command", "input")),
      })),
      output: this.output,
    };
  }

  async [Symbol.asyncDispose]() {
    this.child?.kill("SIGKILL");
    await this.waitForExit();
    rmSync(this.dir, { recursive: true });
  }

  private read(file: string): string {
    return readFileSync(path.join(this.dir, file), "utf8");
  }

  private async findPage(): Promise<string> {
    while (this.child?.exitCode === null) {
      const [, page] = /Open (\S+) and create the app/.exec(this.output) ?? [];

      if (page !== undefined) {
        return page;
      }

      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    throw new Error(`Setup stopped:\n${this.output}`);
  }

  private async waitForExit() {
    if (this.child?.exitCode === null && this.child.signalCode === null) {
      await once(this.child, "close");
    }
  }
}

async function openPage(address: string): Promise<string> {
  const [response] = await once(request(address).end(), "response");
  return text(response);
}

function createGitHubScript(secrets: Record<string, string>): string {
  const created = {
    id: Number(secrets.APP_ID),
    client_id: secrets.APP_CLIENT_ID,
    client_secret: secrets.APP_CLIENT_SECRET,
    webhook_secret: secrets.WEBHOOK_SECRET,
    pem: secrets.APP_PRIVATE_KEY,
  };

  return `import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";

const created = ${JSON.stringify(created)};

globalThis.fetch = async (url, { headers }) => {
  if (url === "https://api.github.com/app-manifests/${CODE}/conversions") {
    return Response.json(created, { status: 201 });
  }

  if (url === "https://api.github.com/app" && isFromApp(new Headers(headers))) {
    const slug = readFileSync("name", "utf8");
    const { client_id } = created;
    return Response.json({ slug, client_id, html_url: "https://github.com/apps/" + slug });
  }

  return Response.json({ message: "Not allowed" }, { status: 401 });
};

function isFromApp(headers) {
  const token = headers.get("authorization").replace("bearer ", "");
  const [head, body, signature] = token.split(".");
  const { iss } = JSON.parse(Buffer.from(body, "base64url"));

  return (
    String(iss) === String(created.id) &&
    verify(
      "sha256",
      Buffer.from(head + "." + body),
      createPublicKey(created.pem),
      Buffer.from(signature, "base64url"),
    )
  );
}`;
}
