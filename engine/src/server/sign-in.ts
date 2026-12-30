import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import type { App } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import type { Person } from "../settings/settings.ts";
import type { Env } from "./env.ts";
import { Insider } from "./insider.ts";

const ALGORITHM = "HS256";
const TEN_MINUTES = 10 * 60;
const ONE_WEEK = 7 * 24 * 60 * 60;

type CookieName = "session" | "sign-in";

type Cookie = { name: CookieName; claims: object; maxAge: number };

type Variables = {
  app: App;
  internalApp: App;
  appInfo: AppInfo;
  insider: Insider;
  person?: Person;
  isRefused?: boolean;
};

export type AppEnv = { Bindings: Env; Variables: Variables };

export const requireInsider: MiddlewareHandler<AppEnv> = async (c, next) => {
  const insider = await findInsider(c);

  if (insider === null) {
    return startSignIn(c, c.req.path);
  }

  c.set("insider", insider);
  await next();
};

export async function findInsider(c: Context<AppEnv>): Promise<Insider | null> {
  const person = await findPerson(c);
  return person === null ? null : checkApproval(c, person);
}

export async function findPerson(c: Context<AppEnv>): Promise<Person | null> {
  const session = await readCookie<Person>(c, "session");
  return session === null ? null : { login: session.login, id: session.id };
}

async function checkApproval(c: Context<AppEnv>, person: Person): Promise<Insider | null> {
  c.set("person", person);

  const insider = await Insider.find({
    app: c.get("app"),
    internalApp: c.get("internalApp"),
    appInfo: c.get("appInfo"),
    person,
  });

  c.set("isRefused", insider === null);
  return insider;
}

export async function startSignIn(c: Context<AppEnv>, path: string): Promise<Response> {
  const { url, state } = c.get("app").oauth.getWebFlowAuthorizationUrl({
    allowSignup: false,
    redirectUrl: `${c.get("appInfo").site}/signed-in`,
  });

  const pathOnSite = path.startsWith("/") ? path : "/";

  await writeCookie(c, {
    name: "sign-in",
    claims: { state, path: pathOnSite },
    maxAge: TEN_MINUTES,
  });

  return c.redirect(url);
}

export async function finishSignIn(c: Context<AppEnv>): Promise<Response> {
  const started = await readCookie<{ state: string; path: string }>(c, "sign-in");
  const code = c.req.query("code");

  if (started === null || code === undefined || c.req.query("state") !== started.state) {
    return c.text("This sign-in has expired. Go back and try again.", 403);
  }

  const user = await c.get("app").oauth.getUserOctokit({ code });
  const { data } = await user.rest.users.getAuthenticated();
  deleteCookie(c, "sign-in", { prefix: "host", secure: true });

  const person = { login: data.login, id: Number(data.id) };
  const insider = await checkApproval(c, person);

  if (insider === null) {
    return c.text("Only people that an admin approved can come in.", 403);
  }

  await writeCookie(c, {
    name: "session",
    claims: person,
    maxAge: ONE_WEEK,
  });

  return c.redirect(`${c.get("appInfo").site}${started.path}`);
}

export function signOut(c: Context<AppEnv>): Response {
  deleteCookie(c, "session", { prefix: "host", secure: true });
  return c.redirect("/", 303);
}

async function writeCookie(c: Context<AppEnv>, { name, claims, maxAge }: Cookie) {
  const exp = Math.floor(Date.now() / 1000) + maxAge;
  const token = await sign({ ...claims, aud: name, exp }, c.env.APP_CLIENT_SECRET, ALGORITHM);

  setCookie(c, name, token, {
    prefix: "host",
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "Lax",
    maxAge,
  });
}

async function readCookie<T>(c: Context<AppEnv>, name: CookieName): Promise<T | null> {
  const token = getCookie(c, name, "host");

  if (token === undefined) {
    return null;
  }

  try {
    const claims: unknown = await verify(token, c.env.APP_CLIENT_SECRET, {
      alg: ALGORITHM,
      aud: name,
    });

    return claims as T;
  } catch {
    return null;
  }
}
