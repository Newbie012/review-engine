import { TrashIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { APP_INFO } from "../../settings/paths.ts";
import type { RepositoryRole, Role } from "../../settings/roles.ts";
import type { Approval } from "../../settings/settings.ts";
import { AddPerson } from "@/components/add-person";
import { Choice } from "@/components/choice";
import { Hint } from "@/components/hint";
import { PersonName } from "@/components/person-name";
import { SaveResult } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { approvePerson, removeApproval, saveOptIn, saveOptInOf, saveRole } from "@/lib/api";
import { useCandidatesQuery, useDashboard, useSave } from "@/lib/dashboard";

const REPOSITORY_ROLES: { value: RepositoryRole; label: string }[] = [
  { value: "viewer", label: "Viewer" },
  { value: "developer", label: "Developer" },
  { value: "manager", label: "Repo manager" },
];

const ROLES: { value: Role; label: string }[] = [
  ...REPOSITORY_ROLES,
  { value: "admin", label: "Admin" },
];

type PeopleRolesProps = { repository: string | null };

type Save = (save: () => Promise<unknown>, options?: { onSuccess: () => void }) => void;

export function PeopleRoles({ repository }: PeopleRolesProps) {
  const { login: ownLogin, isOptedIn, settings, admins } = useDashboard();
  const { approved = [], optedIn = [] } = settings;
  const { data: candidates = [] } = useCandidatesQuery();
  const { mutate, isPending, error } = useSave((save: () => Promise<unknown>) => save());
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
          candidates={candidates.filter(({ id, login }) => {
            return !fixedAdmins.includes(login) && !approved.some((person) => person.id === id);
          })}
          isLocked={isPending}
          onAdd={(login, options) => mutate(() => approvePerson(login), options)}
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
                <Hint text="From GitHub: write access makes someone a developer, and maintain or admin access a repo manager. Only admins see repositories that they can't open on GitHub.">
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
                      <Switch
                        aria-label={`Automatic reviews for ${login}`}
                        className="flex"
                        checked={
                          isSelf ? isOptedIn : optedIn.some((person) => person.login === login)
                        }
                        disabled={isPending || !isSelf}
                        onCheckedChange={(isOn) => mutate(() => saveOptIn(isOn))}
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
                      <Switch
                        aria-label={`Automatic reviews for ${login}`}
                        className="flex"
                        checked={optedIn.some((person) => person.id === id)}
                        disabled={isPending}
                        onCheckedChange={(isOn) => mutate(() => saveOptInOf(approval, isOn))}
                      />
                    </td>
                  )}
                  <td>
                    <RoleChoice
                      approval={approval}
                      repository={repository}
                      isLocked={isPending}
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
                          onClick={() => mutate(() => removeApproval(approval))}
                        >
                          <TrashIcon />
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

type RoleChoiceProps = {
  approval: Approval;
  repository: string | null;
  isLocked: boolean;
  onSave: Save;
};

function RoleChoice({ approval, repository, isLocked, onSave }: RoleChoiceProps) {
  const { login, id, role = null, repositoryRoles = {} } = approval;
  const label = `Role of ${login}`;

  if (repository === null) {
    return (
      <Choice<Role | null>
        label={label}
        value={role}
        options={[{ value: null, label: "From GitHub" }, ...ROLES]}
        isLocked={isLocked}
        onChange={(role) => onSave(() => saveRole({ id, change: { repository, role } }))}
      />
    );
  }

  if (role === "admin") {
    return <span className="pl-2.5 text-muted-foreground">Admin, in every repository</span>;
  }

  return (
    <Choice<RepositoryRole | null>
      label={label}
      value={repositoryRoles[repository] ?? null}
      options={[{ value: null, label: describeDefault(role) }, ...REPOSITORY_ROLES]}
      isLocked={isLocked}
      onChange={(role) => onSave(() => saveRole({ id, change: { repository, role } }))}
    />
  );
}

function describeDefault(role: Role | null): string {
  const shared = ROLES.find(({ value }) => value === role);
  return shared === undefined ? "From GitHub" : `${shared.label}, as everywhere`;
}
