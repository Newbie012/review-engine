import { type Action, can, type Role } from "../settings/roles.ts";
import type { Memory } from "./dashboard-data.ts";

const CONTRIBUTORS = "contributors/";
const PULL_OF_RULE = /([\w.-]+\/[\w.-]+)#\d+/g;

type CanIn = (repository: string, action: Action) => boolean;

type Unfiltered = {
  memories: Record<string, Memory>;
  login: string;
  everywhere: Role | null;
  canIn: CanIn;
};

export function filterMemories({ memories, login, everywhere, canIn }: Unfiltered) {
  const visible = Object.entries(memories).flatMap(([name, memory]) => {
    if (name === "organization") {
      return can(everywhere, "change the shared memory") ? [[name, memory] as const] : [];
    }

    if (!name.startsWith(CONTRIBUTORS)) {
      return canIn(name, "change the repository's memory") ? [[name, memory] as const] : [];
    }

    if (can(everywhere, "see everyone's memory")) {
      return [[name, memory] as const];
    }

    return name === `${CONTRIBUTORS}${login}`
      ? [[name, removeClosedRules(memory, canIn)] as const]
      : [];
  });

  return Object.fromEntries(visible);
}

function removeClosedRules({ text, sha }: Memory, canIn: CanIn): Memory {
  const lines = text.split("\n").filter((line) => {
    const pulls = [...line.matchAll(PULL_OF_RULE)];
    return pulls.every(([, repository = ""]) => canIn(repository, "see reviews"));
  });

  return { text: lines.join("\n"), sha };
}
