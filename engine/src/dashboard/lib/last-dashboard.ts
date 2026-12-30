import type { NamedDashboard } from "@/lib/dashboard";

const LAST_DASHBOARD = "last-dashboard";
const BUILD = import.meta.url;

type LastDashboard = { build: string; data: NamedDashboard };

export function saveLastDashboard(data: NamedDashboard) {
  const last: LastDashboard = { build: BUILD, data };

  try {
    localStorage.setItem(LAST_DASHBOARD, JSON.stringify(last));
  } catch {
    clearLastDashboard();
  }
}

export function readLastDashboard(login: string | undefined): NamedDashboard | undefined {
  const saved = localStorage.getItem(LAST_DASHBOARD);

  if (saved === null) {
    return undefined;
  }

  const last: LastDashboard = JSON.parse(saved);

  if (last.build !== BUILD || last.data.login !== login) {
    clearLastDashboard();
    return undefined;
  }

  return { ...last.data, isOld: true };
}

export function clearLastDashboard() {
  localStorage.removeItem(LAST_DASHBOARD);
}
