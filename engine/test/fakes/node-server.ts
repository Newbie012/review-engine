import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { connect } from "node:net";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type { AppInfo } from "../../src/settings/app-info.ts";
import type { NodeAnswerTestModel } from "../glossary.ts";
import { appInfo } from "./github.ts";

const GITHUB = `globalThis.fetch = async (input) => {
  console.log("GitHub was asked for " + new URL(input.url ?? input).pathname);
  return Response.json([]);
};`;

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

export class NodeServer {
  private readonly dir = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-"));
  private readonly child: ChildProcess;
  private output = "";

  constructor(secrets: Record<string, string>, info: AppInfo) {
    const pages = path.join(this.dir, "src/dashboard/dist");

    for (const part of ["src/server", "src/settings", "package.json"]) {
      cpSync(path.join(ROOT, part), path.join(this.dir, part), { recursive: true });
    }

    symlinkSync(path.join(ROOT, "node_modules"), path.join(this.dir, "node_modules"));
    mkdirSync(path.join(pages, "assets"), { recursive: true });
    writeFileSync(path.join(pages, "index.html"), "The page");
    writeFileSync(path.join(pages, "assets/app.js"), "The code");
    mkdirSync(path.join(pages, "rings"));
    writeFileSync(path.join(pages, "rings/5.svg"), "The ring");
    writeFileSync(path.join(this.dir, "app.json"), JSON.stringify(info));

    writeFileSync(path.join(this.dir, "github.mjs"), GITHUB);

    this.child = spawn(process.execPath, ["--import", "./github.mjs", "src/server/node.ts"], {
      cwd: this.dir,
      env: Object.assign(Object.create(null), { PORT: "0", ...secrets }),
    });

    this.child.stdout?.on("data", (part) => (this.output += part));
    this.child.stderr?.on("data", (part) => (this.output += part));
  }

  async open(page: string): Promise<NodeAnswerTestModel> {
    const port = await this.findPort();
    const headers = { host: new URL(appInfo.site).host };
    const sent = request({ host: "127.0.0.1", port, path: page, headers }).end();
    const [response] = await once(sent, "response");

    return {
      status: response.statusCode,
      text: await text(response),
      cacheControl: response.headers["cache-control"],
    };
  }

  async openConnection() {
    const socket = connect(Number(await this.findPort()), "127.0.0.1");
    socket.on("error", () => {});
    await once(socket, "connect");
  }

  async waitForOutput(line: string) {
    while (!this.output.includes(line) && this.child.exitCode === null) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  async waitForEnd(): Promise<string> {
    await this.waitForExit();
    return this.output;
  }

  async stop(): Promise<number | null> {
    await this.findPort();
    this.child.kill("SIGTERM");
    await this.waitForExit();
    return this.child.exitCode;
  }

  async [Symbol.asyncDispose]() {
    this.child.kill("SIGKILL");
    await this.waitForExit();
    rmSync(this.dir, { recursive: true });
  }

  private async findPort(): Promise<string> {
    while (this.child.exitCode === null) {
      const [, port] = /Listening on port (\d+)/.exec(this.output) ?? [];

      if (port !== undefined) {
        return port;
      }

      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    throw new Error(`The server stopped:\n${this.output}`);
  }

  private async waitForExit() {
    if (this.child.exitCode === null && this.child.signalCode === null) {
      await once(this.child, "close");
    }
  }
}
