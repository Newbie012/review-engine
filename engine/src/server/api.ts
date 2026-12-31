import { type Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { validator } from "hono/validator";
import { type Octokit, RequestError } from "octokit";
import { hasFeature } from "../settings/features.ts";
import { findGuests, readGuestLimits, readGuestTerms } from "../settings/guests.ts";
import { isAllowedIn } from "../settings/people.ts";
import { type Action, isRole } from "../settings/roles.ts";
import { type Person, readChanges } from "../settings/settings.ts";
import type { Memory } from "./dashboard-data.ts";
import type { RoleChange } from "./home-repository.ts";
import { isPrepared } from "./is-prepared.ts";
import { type AppEnv, findInsider, findPerson, readDashboard } from "./sign-in.ts";

const REPOSITORY = "/repositories/:owner/:name";

const checkChanges = checkBody(readChanges, "One of these values makes no sense.");
const checkMemory = checkBody(readMemory, "The text is missing.");

const checkRole = checkBody(readRoleChange, "There is no such role.");

const checkOptIn = checkBody(readOptIn, "It's either on or off.");
const NOT_A_LOGIN = "This isn't a GitHub username.";
const checkPerson = checkBody(readLogin, NOT_A_LOGIN);
const checkLogin = validator("param", (value) => readLogin(value) ?? refuse(NOT_A_LOGIN));

const checkGuest = checkBody(
  readNewGuest,
  "This isn't a GitHub username, or the last day isn't a date.",
);
const checkTerms = checkBody(readGuestTerms, "This last day or limit makes no sense.");
const checkGuestLimits = checkBody(readGuestLimits, "One of these limits makes no sense.");

export type Api = typeof api;

export const api = new Hono<AppEnv>()
  .get("/app", async (c) => {
    const { name, pictures, logo, look, remembersPeople } = c.get("appInfo");
    const person = await findPerson(c);
    return c.json({ name, pictures, logo, look, remembersPeople, login: person?.login });
  })
  .get("/dashboard", async (c) => c.json((await readDashboard(c)) ?? refuseSignedOut()))
  .use(async (c, next) => {
    c.set("insider", (await findInsider(c)) ?? refuseSignedOut());
    await next();
  })
  .put("/me", checkOptIn, async (c) => {
    await c.get("insider").saveOptIn(c.req.valid("json").isOptedIn);
    return c.json({});
  })
  .put("/settings", checkChanges, async (c) => {
    const { person, home } = openShared(c, "change the default settings");
    await home.saveDefaults(c.req.valid("json"), person);
    return c.json({});
  })
  .put(`${REPOSITORY}/settings`, checkChanges, async (c) => {
    const action = "change the repository's settings";
    const { person, home, repository } = await openRepository(c, action);
    await home.saveRepository({ repository, changes: c.req.valid("json"), person });
    return c.json({});
  })
  .get(`${REPOSITORY}/preparation`, async (c) => {
    const action = "change the repository's settings";
    const { github, repository } = await openRepository(c, action);
    return c.json({ isPrepared: await isPrepared(github, repository) });
  })
  .get("/candidates", async (c) => c.json(await c.get("insider").listCandidates()))
  .post("/approvals", checkPerson, async (c) => {
    const { person, home, github } = openShared(c, "approve people");
    await home.addApproval(await findUser(github, c.req.valid("json").login), person);
    return c.json({}, 201);
  })
  .put("/approvals/:id", checkRole, async (c) => {
    const change = c.req.valid("json");
    const { person, home, approved } = await openApproval(c);

    if (change.repository !== null) {
      await c.get("insider").openRepository(change.repository, "approve people");
    }

    await home.saveRole({ approved, change, person });
    return c.json({});
  })
  .put("/approvals/:id/opt-in", checkOptIn, async (c) => {
    const { person, home, approved } = await openApproval(c);
    const isOn = c.req.valid("json").isOptedIn;
    await home.saveOptIn({ person: approved, isOn, changedBy: person });
    return c.json({});
  })
  .delete("/approvals/:id", async (c) => {
    const { person, home, approved } = await openApproval(c);
    await home.removeApproval(approved, person);
    return c.json({});
  })
  .use("/guests/*", async (c, next) => {
    return hasFeature(c.get("appInfo"), "guests") ? next() : c.notFound();
  })
  .get("/guests/candidates", async (c) => c.json(await c.get("insider").listGuestCandidates()))
  .post("/guests/people", checkGuest, async (c) => {
    const { person, home, github } = openShared(c, "approve people");
    const { login, lastDay } = c.req.valid("json");
    const guest = await findUser(github, login);
    const { appInfo, settings } = c.get("insider");

    if (isAllowedIn(guest, { appInfo, settings })) {
      return refuse(`${guest.login} is under People already, so they can't be a guest too.`);
    }

    if (findGuests(await home.readSettings()).people.some(({ id }) => id === guest.id)) {
      return refuse(`${guest.login} is a guest already.`);
    }

    await home.addGuest({ ...guest, lastDay }, person);
    return c.json({}, 201);
  })
  .put("/guests/people/:id", checkTerms, async (c) => {
    const { person, home, guest } = await openGuest(c);
    const { login, id } = guest;
    await home.changeGuest({ login, id, ...c.req.valid("json") }, person);
    return c.json({});
  })
  .delete("/guests/people/:id", async (c) => {
    const { person, home, guest } = await openGuest(c);
    await home.removeGuest(guest, person);
    return c.json({});
  })
  .put("/guests/limits", checkGuestLimits, async (c) => {
    const { person, home } = openShared(c, "approve people");
    await home.saveGuestLimits(c.req.valid("json"), person);
    return c.json({});
  })
  .put("/memory", checkMemory, async (c) => {
    const { person, home } = openShared(c, "change the shared memory");
    await home.saveMemory({ name: "organization", memory: c.req.valid("json"), person });
    return c.json({});
  })
  .put("/contributors/:login/memory", checkLogin, checkMemory, async (c) => {
    const { person, home } = openShared(c, "change the shared memory");
    const name = `contributors/${c.req.valid("param").login}`;
    await home.saveMemory({ name, memory: c.req.valid("json"), person });
    return c.json({});
  })
  .put(`${REPOSITORY}/memory`, checkMemory, async (c) => {
    const action = "change the repository's memory";
    const { person, home, repository } = await openRepository(c, action);
    await home.saveMemory({ name: repository, memory: c.req.valid("json"), person });
    return c.json({});
  });

function openShared(c: Context<AppEnv>, action: Action) {
  const insider = c.get("insider");
  return { person: insider.person, ...insider.openShared(action) };
}

async function openApproval(c: Context<AppEnv>) {
  const { person, home } = openShared(c, "approve people");
  const { approved: everyone = [] } = await home.readSettings();
  const approved = everyone.find(({ id }) => id === Number(c.req.param("id")));

  if (approved === undefined) {
    throw new HTTPException(404, { message: "This person isn't approved." });
  }

  return { person, home, approved };
}

async function openGuest(c: Context<AppEnv>) {
  const { person, home } = openShared(c, "approve people");
  const { people } = findGuests(await home.readSettings());
  const guest = people.find(({ id }) => id === Number(c.req.param("id")));

  if (guest === undefined) {
    throw new HTTPException(404, { message: "This person isn't a guest." });
  }

  return { person, home, guest };
}

async function openRepository(c: Context<AppEnv>, action: Action) {
  const insider = c.get("insider");
  const repository = `${c.req.param("owner")}/${c.req.param("name")}`;

  return {
    person: insider.person,
    repository,
    ...(await insider.openRepository(repository, action)),
  };
}

function checkBody<T>(read: (value: unknown) => T | null, message: string) {
  return validator("json", (value, c) => {
    const [type = ""] = (c.req.header("content-type") ?? "").split(";");

    return type.trim() === "application/json"
      ? (read(value) ?? refuse(message))
      : refuse("Send this as JSON.");
  });
}

function readLogin(value: unknown): { login: string } | null {
  const { login } = Object(value);
  return typeof login === "string" && /^[\w-]+$/.test(login) ? { login } : null;
}

function readNewGuest(value: unknown): { login: string; lastDay?: string | undefined } | null {
  const person = readLogin(value);
  const terms = readGuestTerms(value);
  return person === null || terms === null ? null : { ...person, lastDay: terms.lastDay };
}

function readRoleChange(value: unknown): RoleChange | null {
  const { repository, role } = Object(value);

  if (role !== null && !isRole(role)) {
    return null;
  }

  if (repository === null) {
    return { repository, role };
  }

  return typeof repository === "string" && role !== "admin" ? { repository, role } : null;
}

function readOptIn(value: unknown): { isOptedIn: boolean } | null {
  const { isOptedIn } = Object(value);
  return typeof isOptedIn === "boolean" ? { isOptedIn } : null;
}

function readMemory(value: unknown): Memory | null {
  const { text, sha } = Object(value);
  return typeof text === "string" && typeof sha === "string" ? { text, sha } : null;
}

function refuse(message: string): never {
  throw new HTTPException(400, { message });
}

function refuseSignedOut(): never {
  throw new HTTPException(401, { message: "You are signed out. Sign in again in another tab." });
}

async function findUser(github: Octokit, username: string): Promise<Person> {
  try {
    const { data } = await github.rest.users.getByUsername({ username });

    if (data.type === "User") {
      return { login: data.login, id: Number(data.id) };
    }
  } catch (error) {
    if (!(error instanceof RequestError && error.status === 404)) {
      throw error;
    }
  }

  return refuse(`${username} isn't a person on GitHub.`);
}
