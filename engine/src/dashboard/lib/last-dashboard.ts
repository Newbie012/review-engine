import type { NamedDashboard } from "@/lib/dashboard";

const LAST_DASHBOARD = "last-dashboard";
const ADDRESS = "/last-dashboard";
const BUILD = import.meta.url;

type LastDashboard = { build: string; data: NamedDashboard };

export async function saveLastDashboard(data: NamedDashboard) {
  const last: LastDashboard = { build: BUILD, data };
  const cache = await caches.open(LAST_DASHBOARD);
  await cache.put(ADDRESS, Response.json(last));
}

export async function readLastDashboard(
  login: string | undefined,
): Promise<NamedDashboard | undefined> {
  const cache = await caches.open(LAST_DASHBOARD);
  const saved = await cache.match(ADDRESS);

  if (saved === undefined) {
    return undefined;
  }

  const last: LastDashboard = await saved.json();

  if (last.build !== BUILD || last.data.login !== login) {
    await clearLastDashboard();
    return undefined;
  }

  return { ...last.data, isOld: true };
}

export async function clearLastDashboard() {
  await caches.delete(LAST_DASHBOARD);
}
