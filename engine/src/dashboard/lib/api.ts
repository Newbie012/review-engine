import { hc } from "hono/client";
import type { Guest, GuestLimits } from "../../settings/guests.ts";
import type { Person, Settings } from "../../settings/settings.ts";
import type { Api } from "../../server/api.ts";
import type { DashboardData, Memory } from "../../server/dashboard-data.ts";
import type { RoleChange } from "../../server/home-repository.ts";
import { CONTRIBUTORS, ORGANIZATION } from "@/lib/memory";

const NO_ANSWER = "The dashboard didn't get an answer. Try again in a moment.";

const api = hc<Api>("/api", { fetch: send });

export class SignedOutError extends Error {}

export async function readApp() {
  const response = await api.app.$get();
  return response.json();
}

export async function readDashboard(): Promise<DashboardData> {
  const response = await api.dashboard.$get();
  return response.json();
}

export function saveOptIn(isOptedIn: boolean) {
  return api.me.$put({ json: { isOptedIn } });
}

export function saveDefaults(json: Partial<Settings>) {
  return api.settings.$put({ json });
}

export function saveRepositorySettings(repository: string, json: Partial<Settings>) {
  return api.repositories[":owner"][":name"].settings.$put({ param: toParam(repository), json });
}

export async function readPreparation(repository: string) {
  const param = toParam(repository);
  const response = await api.repositories[":owner"][":name"].preparation.$get({ param });
  return response.json();
}

export async function readCandidates() {
  const response = await api.candidates.$get();
  return response.json();
}

export function saveOptInOf({ id }: Person, isOptedIn: boolean) {
  const param = { id: String(id) };
  return api.approvals[":id"]["opt-in"].$put({ param, json: { isOptedIn } });
}

export function approvePerson(login: string) {
  return api.approvals.$post({ json: { login } });
}

export async function readGuestCandidates() {
  const response = await api.guests.candidates.$get();
  return response.json();
}

export function addGuest(json: { login: string; lastDay: string }) {
  return api.guests.people.$post({ json });
}

export function saveGuest({ id, lastDay, limit }: Guest) {
  return api.guests.people[":id"].$put({ param: { id: String(id) }, json: { lastDay, limit } });
}

export function removeGuest({ id }: Person) {
  return api.guests.people[":id"].$delete({ param: { id: String(id) } });
}

export function saveGuestLimits(json: GuestLimits) {
  return api.guests.limits.$put({ json });
}

type SavedRole = { id: number; change: RoleChange };

export function saveRole({ id, change }: SavedRole) {
  return api.approvals[":id"].$put({ param: { id: String(id) }, json: change });
}

export function removeApproval({ id }: Person) {
  return api.approvals[":id"].$delete({ param: { id: String(id) } });
}

export function saveMemory(name: string, json: Memory) {
  if (name === ORGANIZATION) {
    return api.memory.$put({ json });
  }

  if (name.startsWith(CONTRIBUTORS)) {
    const login = name.slice(CONTRIBUTORS.length);
    return api.contributors[":login"].memory.$put({ param: { login }, json });
  }

  return api.repositories[":owner"][":name"].memory.$put({ param: toParam(name), json });
}

async function send(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);

  if (response.ok) {
    return response;
  }

  const { message } = Object(await response.json().catch(() => ({ message: NO_ANSWER })));
  throw response.status === 401 ? new SignedOutError(message) : new Error(message);
}

function toParam(repository: string) {
  const [owner = "", name = ""] = repository.split("/");
  return { owner, name };
}
