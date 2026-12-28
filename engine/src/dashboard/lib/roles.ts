import { type Action, can } from "../../settings/roles.ts";
import { useApp, useDashboard } from "@/lib/dashboard";
import { CONTRIBUTORS, ORGANIZATION } from "@/lib/memory";

type RunPlace = { address: string; repository: string; number: number };

export function useCan() {
  const { isAdmin, roles } = useDashboard();

  return (action: Action, repository?: string) => {
    return can(isAdmin ? "admin" : (roles[repository ?? ""] ?? null), action);
  };
}

export function useCanOpenHome(): boolean {
  const { home } = useDashboard();
  return useCan()("see reviews", home);
}

export function useRunAddress() {
  const canOpenHome = useCanOpenHome();

  return ({ address, repository, number }: RunPlace) => {
    return canOpenHome ? address : `https://github.com/${repository}/pull/${number}`;
  };
}

export function useCanEditMemory() {
  const can = useCan();

  return (name: string) => {
    return name === ORGANIZATION || name.startsWith(CONTRIBUTORS)
      ? can("change the shared memory")
      : can("change the repository's memory", name);
  };
}

export function useMemoryNames(): string[] {
  const { remembersPeople } = useApp();
  const { login, memories, repositories } = useDashboard();
  const canEdit = useCanEditMemory();
  const shared = [ORGANIZATION, ...repositories].filter(canEdit);
  const people = Object.keys(memories).filter((name) => name.startsWith(CONTRIBUTORS));

  if (remembersPeople === false) {
    return [...shared, ...people.filter((name) => memories[name]?.text.trim() !== "")];
  }

  return [...shared, ...new Set([`${CONTRIBUTORS}${login}`, ...people])];
}
