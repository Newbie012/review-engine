import { TrashIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { APP_INFO } from "../../settings/paths.ts";
import type { RoleChange } from "../../server/home-repository.ts";
import type { RepositoryRole, Role } from "../../settings/roles.ts";
import type { Approval } from "../../settings/settings.ts";
import { AddPerson } from "@/components/add-person";
import { Choice } from "@/components/choice";
import { Hint } from "@/components/hint";
import { PersonName } from "@/components/person-name";
import { SaveResult } from "@/components/settings-form";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { approvePerson, removeApproval, saveOptIn, saveOptInOf, saveRole } from "@/lib/api";
import { useCandidatesQuery, useDashboard, useSave } from "@/lib/dashboard";

type RoleOption<T> = { value: T; label: string; text: string };

const FROM_GITHUB: RoleOption<null> = {
  value: null,
  label: "Based on GitHub",
  text: "Read access makes them a viewer, write a developer, and maintain or admin a repo manager.",
};

const REPOSITORY_ROLES: RoleOption<RepositoryRole>[] = [
  { value: "viewer", label: "Viewer", text: "Sees reviews, findings and open PRs." },
  {
    value: "developer",
    label: "Developer",
    text: "Also starts reviews and talks to the reviewer.",
  },
  {
    value: "manager",
    label: "Repo manager",
    text: "Also sees costs, and changes the repository's settings and memory.",
  },
];

const ROLES: RoleOption<Role>[] = [
  ...REPOSITORY_ROLES,
  { value: "admin", label: "Admin", text: "Does everything in every repository, and adds people." },
];

type PeopleRolesProps = { repository: string | null };

type Change = { login: string; save: () => Promise<unknown> } & (
  | { part: "approval" | "removal" }
  | { part: "automatic reviews"; isOn: boolean }
  | { part: "role"; role: Role | null }
);

export function PeopleRoles({ repository }: PeopleRolesProps) {
  const { login: ownLogin, isOptedIn, settings, admins } = useDashboard();
  const { approved = [], optedIn = [] } = settings;
  const { data: candidates = [], isLoading } = useCandidatesQuery();
  const { mutate, isPending, variables, error } = useSave(({ save }: Change) => save());
  const change = isPending ? variables : undefined;
  const chosenAdmins = approved.filter(({ role }) => role === "admin").map(({ login }) => login);
  const fixedAdmins = admins.filter((login) => !chosenAdmins.includes(login));
  const others = approved.filter(({ login }) => !fixedAdmins.includes(login));
  const isEverywhere = repository === null;

  return (
    <section className="mt-12">
      <h2>People</h2>
      <p className="text-pretty text-muted-foreground">
        {isEverywhere
          ? "Only these people can open this dashboard and start reviews. With automatic reviews, each PR they open gets one, unless it's a draft. That works in repositories where they're a developer or more."
          : `Their role in ${repository}, instead of the one for every repository.`}
      </p>
      {isEverywhere && (
        <AddPerson
          label="Add a person"
          placeholder="Add a person by name or GitHub username"
          candidates={candidates
            .filter(({ id, login }) => {
              return !fixedAdmins.includes(login) && !approved.some((person) => person.id === id);
            })
            .toSorted((one, other) => one.login.localeCompare(other.login))}
          isLocked={isPending}
          wait={change?.part === "approval" ? "Saving…" : isLoading ? "Loading…" : null}
          onAdd={(login, options) => {
            mutate({ login, part: "approval", save: () => approvePerson(login) }, options);
          }}
        />
      )}
      <div className="mt-3 overflow-x-auto">
        <table aria-label="People" className={cn("w-full", isEverywhere && "min-w-130")}>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 text-left font-normal">Person</th>
              {isEverywhere && (
                <th className="px-4 py-2 text-left font-normal">Automatic reviews</th>
              )}
              <th className="py-2 pl-2.5 text-left font-normal">
                <Hint text="It counts in the repositories that they can open on GitHub, and an admin sees all of them.">
                  <span className="underline decoration-dotted underline-offset-3">Role</span>
                </Hint>
              </th>
              {isEverywhere && <td />}
            </tr>
          </thead>
          <tbody>
            {fixedAdmins.map((login) => {
              const person = candidates.find((candidate) => candidate.login === login);
              const isSelf = login === ownLogin;

              return (
                <tr key={login} className="h-13 border-b last:border-0">
                  <th>
                    <PersonName login={login} id={person?.id} name={person?.name} />
                  </th>
                  {isEverywhere && (
                    <td className="px-4">
                      <AutomaticReviews
                        login={login}
                        isOn={isSelf ? isOptedIn : optedIn.some((person) => person.login === login)}
                        isLocked={isPending || !isSelf}
                        change={change}
                        onSave={(isOn) => {
                          const save = () => saveOptIn(isOn);
                          mutate({ login, part: "automatic reviews", isOn, save });
                        }}
                      />
                    </td>
                  )}
                  <td className="pl-2.5 whitespace-nowrap text-muted-foreground">
                    Admin, from <code>{APP_INFO}</code>
                  </td>
                  {isEverywhere && <td />}
                </tr>
              );
            })}
            {others.map((approval) => {
              const { login, id } = approval;
              const name = candidates.find((candidate) => candidate.id === id)?.name;

              return (
                <tr key={id} className="h-13 border-b last:border-0">
                  <th>
                    <PersonName login={login} id={id} name={name} />
                  </th>
                  {isEverywhere && (
                    <td className="px-4">
                      <AutomaticReviews
                        login={login}
                        isOn={optedIn.some((person) => person.id === id)}
                        isLocked={isPending}
                        change={change}
                        onSave={(isOn) => {
                          const save = () => saveOptInOf(approval, isOn);
                          mutate({ login, part: "automatic reviews", isOn, save });
                        }}
                      />
                    </td>
                  )}
                  <td>
                    <RoleChoice
                      approval={approval}
                      repository={repository}
                      isLocked={isPending}
                      change={change}
                      onSave={mutate}
                    />
                  </td>
                  {isEverywhere && (
                    <td className="text-right">
                      <Hint text="Remove">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${login}`}
                          disabled={isPending}
                          onClick={() => {
                            const save = () => removeApproval(approval);
                            mutate({ login, part: "removal", save });
                          }}
                        >
                          {change?.part === "removal" && change.login === login ? (
                            <Spinner label="Saving…" />
                          ) : (
                            <TrashIcon />
                          )}
                        </Button>
                      </Hint>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SaveResult isSaved={false} error={error} />
    </section>
  );
}

type AutomaticReviewsProps = {
  login: string;
  isOn: boolean;
  isLocked: boolean;
  change: Change | undefined;
  onSave: (isOn: boolean) => void;
};

function AutomaticReviews({ login, isOn, isLocked, change, onSave }: AutomaticReviewsProps) {
  const isSaving = change?.part === "automatic reviews" && change.login === login;

  return (
    <div className="flex items-center gap-3">
      <Switch
        aria-label={`Automatic reviews for ${login}`}
        className={cn(isSaving && "data-disabled:opacity-100")}
        checked={isSaving ? change.isOn : isOn}
        disabled={isLocked}
        onCheckedChange={onSave}
      />
      {isSaving && <Spinner label="Saving…" />}
    </div>
  );
}

type RoleChoiceProps = {
  approval: Approval;
  repository: string | null;
  isLocked: boolean;
  change: Change | undefined;
  onSave: (change: Change) => void;
};

function RoleChoice({ approval, repository, isLocked, change, onSave }: RoleChoiceProps) {
  const { login, id, role = null, repositoryRoles = {} } = approval;
  const isSaving = change?.part === "role" && change.login === login;
  const shared = { label: `Role of ${login}`, isLocked, isSaving };

  const saveChoice = (change: RoleChange) => {
    onSave({ login, part: "role", role: change.role, save: () => saveRole({ id, change }) });
  };

  if (repository === null) {
    return (
      <Choice<Role | null>
        {...shared}
        value={isSaving ? change.role : role}
        options={[FROM_GITHUB, ...ROLES]}
        onChange={(role) => saveChoice({ repository: null, role })}
      />
    );
  }

  if (role === "admin") {
    return <span className="pl-2.5 text-muted-foreground">Admin, in every repository</span>;
  }

  return (
    <Choice<RepositoryRole | null>
      {...shared}
      value={
        isSaving ? (change.role as RepositoryRole | null) : (repositoryRoles[repository] ?? null)
      }
      options={[toDefault(role), ...REPOSITORY_ROLES]}
      onChange={(role) => saveChoice({ repository, role })}
    />
  );
}

function toDefault(role: Role | null): RoleOption<null> {
  const everywhere = ROLES.find(({ value }) => value === role);

  return everywhere === undefined
    ? FROM_GITHUB
    : {
        value: null,
        label: `${everywhere.label}, as everywhere`,
        text: "The role they have in every repository.",
      };
}
