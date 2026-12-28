import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "./sign-in.ts";

export const writeRequestLog: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();

  const person = c.get("person");
  const { method, path } = c.req;
  const { ok, status } = c.res;
  const isVisit = method === "GET" && ok;

  if (person !== undefined && !isVisit) {
    writeLog({
      person: person.login,
      request: `${method} ${path}`,
      status,
      outcome: findOutcome(c),
    });
  }
};

export function writeLog(line: Record<string, string | number | undefined>) {
  console.log(JSON.stringify(line));
}

function findOutcome(c: Context<AppEnv>): string {
  const { status } = c.res;

  if (status >= 500) {
    return "failed";
  }

  return c.get("isRefused") || status >= 400 ? "refused" : "done";
}
