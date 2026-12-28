import { type FormEvent, useState } from "react";
import { APP_INFO } from "../../settings/paths.ts";
import type { RepositoryRole, Role } from "../../settings/roles.ts";
import type { Approval } from "../../settings/settings.ts";
import { Choice } from "@/components/choice";
import { SaveResult } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { approvePerson, removeApproval, saveRole } from "@/lib/api";
import { useDashboard, useSave } from "@/lib/dashboard";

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
  const { settings, admins } = useDashboard();
  const { approved = [] } = settings;
  const { mutate, isPending, error } = useSave((save: () => Promise<unknown>) => save());
  const chosenAdmins = approved.filter(({ role }) => role === "admin").map(({ login }) => login);
  const fixedAdmins = admins.filter((login) => !chosenAdmins.includes(login));
  const others = approved.filter(({ login }) => !fixedAdmins.includes(login));

  return (
    <section className="mt-12">
      <h2>People</h2>
      <p className="text-pretty text-muted-foreground">
        {repository === null
          ? "Their role in every repository. Without one, it follows from their access on GitHub."
          : `Their role in ${repository}, instead of the one for every repository.`}{" "}
        Nobody but an admin sees a repository that they can't open on GitHub.
      </p>
      <table aria-label="People" className="mt-2 w-full">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-2 text-left font-normal">Person</th>
            <th className="py-2 pl-2.5 text-left font-normal">Role</th>
            {repository === null && <td />}
          </tr>
        </thead>
        <tbody>
          {fixedAdmins.map((login) => {
            return (
              <tr key={login} className="h-12 border-b last:border-0">
                <th className="text-left font-medium">{login}</th>
                <td className="pl-2.5 text-muted-foreground">
                  Admin, from <code>{APP_INFO}</code>
                </td>
                {repository === null && <td />}
              </tr>
            );
          })}
          {others.map((approval) => {
            return (
              <tr key={approval.id} className="h-12 border-b last:border-0">
                <th className="text-left font-medium">{approval.login}</th>
                <td>
                  <RoleChoice
                    approval={approval}
                    repository={repository}
                    isLocked={isPending}
                    onSave={mutate}
                  />
                </td>
                {repository === null && (
                  <td className="text-right">
                    <Button
                      variant="ghost"
                      aria-label={`Remove ${approval.login}`}
                      disabled={isPending}
                      onClick={() => mutate(() => removeApproval(approval))}
                    >
                      Remove
                    </Button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {repository === null && <ApprovalForm isLocked={isPending} onSave={mutate} />}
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

type ApprovalFormProps = { isLocked: boolean; onSave: Save };

function ApprovalForm({ isLocked, onSave }: ApprovalFormProps) {
  const [login, setLogin] = useState("");

  const approve = (event: FormEvent) => {
    event.preventDefault();
    const name = login.trim().replace(/^@/, "");
    onSave(() => approvePerson(name), { onSuccess: () => setLogin("") });
  };

  return (
    <form onSubmit={approve} className="mt-3 flex items-center gap-3">
      <Input
        aria-label="GitHub username"
        placeholder="GitHub username"
        required
        value={login}
        className="w-52"
        onChange={({ target }) => setLogin(target.value)}
      />
      <Button type="submit" variant="secondary" disabled={isLocked}>
        Approve
      </Button>
    </form>
  );
}
