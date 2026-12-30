import { type App, RequestError } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { handleEvent } from "./handle-event.ts";
import { writeLog } from "./log.ts";
import type { Apps } from "./open-app.ts";
import { canStartRun } from "./trigger.ts";

const PAUSE = 10_000;
const PAUSE_AFTER_FAILURE = 60_000;
const ONE_HOUR = 60 * 60 * 1000;
const MOST_TRIES = 3;

type Delivery = { id: string; delivered_at: string; event: string; action: string | null };

type Page = { deliveries: Delivery[]; next: string | undefined };

type Poller = Apps & { appInfo: AppInfo };

export class EventPoller {
  private readonly app: App;
  private readonly internalApp: App;
  private readonly appInfo: AppInfo;
  private readonly handled = new Map<string, number>();
  private readonly failures = new Map<string, number>();
  private lastPoll = Date.now();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isStopped = false;

  constructor({ app, internalApp, appInfo }: Poller) {
    this.app = app;
    this.internalApp = internalApp;
    this.appInfo = appInfo;
  }

  start() {
    void this.pollAndPlan();
  }

  stop() {
    this.isStopped = true;
    clearTimeout(this.timer);
  }

  async poll(): Promise<number> {
    try {
      const startedAt = Date.now();

      for (const delivery of await this.findNewDeliveries()) {
        await this.handle(delivery);
      }

      this.lastPoll = startedAt;
      this.forgetOldDeliveries();
      return PAUSE;
    } catch (error) {
      writeLog({ request: "poll events", outcome: "failed", message: String(error) });
      return findPause(error);
    }
  }

  private async pollAndPlan() {
    const pause = await this.poll();

    if (!this.isStopped) {
      this.timer = setTimeout(() => void this.pollAndPlan(), pause);
    }
  }

  private async findNewDeliveries(): Promise<Delivery[]> {
    const found: Delivery[] = [];
    let cursor: string | undefined;

    do {
      const { deliveries, next } = await this.readPage(cursor);

      const recent = deliveries.filter(({ id, delivered_at }) => {
        return Date.parse(delivered_at) >= this.findStart() && !this.handled.has(id);
      });

      found.push(...recent);
      cursor = recent.length > 0 ? next : undefined;
    } while (cursor !== undefined);

    return found.toReversed();
  }

  private async readPage(cursor: string | undefined): Promise<Page> {
    const { data, headers } = await this.app.octokit.request("GET /app/hook/deliveries", {
      per_page: 100,
      cursor,
      request: { retries: 0, parseSuccessResponseBody: false },
    });

    const text = await new Response(data as unknown as BodyInit).text();
    const [, next] = /[?&]cursor=([^&>]+)[^>]*>; rel="next"/.exec(headers.link ?? "") ?? [];
    return { deliveries: JSON.parse(keepLongIds(text)), next };
  }

  private async handle({ id, event: name, action, delivered_at: since }: Delivery) {
    try {
      if (canStartRun(name, action)) {
        const { data } = await this.app.octokit.request(`GET /app/hook/deliveries/${id}`, {
          request: { retries: 0 },
        });

        const { app, internalApp, appInfo } = this;
        await handleEvent({ app, internalApp, appInfo, name, event: data.request.payload, since });
      }
    } catch (error) {
      const failures = (this.failures.get(id) ?? 0) + 1;
      this.failures.set(id, failures);

      if (failures < MOST_TRIES) {
        throw error;
      }

      writeLog({ request: `${name}.${action}`, outcome: "failed", message: String(error) });
    }

    this.failures.delete(id);
    this.handled.set(id, Date.parse(since));
  }

  private findStart(): number {
    return this.lastPoll - ONE_HOUR;
  }

  private forgetOldDeliveries() {
    for (const [id, deliveredAt] of this.handled) {
      if (deliveredAt < this.findStart()) {
        this.handled.delete(id);
      }
    }
  }
}

function keepLongIds(text: string): string {
  return text.replace(/"id":\s*(\d+)/g, '"id":"$1"');
}

function findPause(error: unknown): number {
  const headers = error instanceof RequestError ? error.response?.headers : undefined;
  const wait = Number(headers?.["retry-after"] ?? 0) * 1000;
  const isUsedUp = headers?.["x-ratelimit-remaining"] === "0";
  const reset = isUsedUp ? Number(headers?.["x-ratelimit-reset"] ?? 0) * 1000 - Date.now() : 0;
  return Math.max(PAUSE_AFTER_FAILURE, wait, reset);
}
