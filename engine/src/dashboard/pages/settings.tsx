import type { ReactNode } from "react";
import { findGuests } from "../../settings/guests.ts";
import { PREPARATION } from "../../settings/paths.ts";
import { GuestSettings } from "@/components/guest-settings";
import { OptIn } from "@/components/opt-in";
import { PageHead } from "@/components/page-head";
import { PeopleRoles } from "@/components/people-roles";
import { SettingsForm } from "@/components/settings-form";
import { saveDefaults, saveRepositorySettings } from "@/lib/api";
import { useDashboard, usePreparationQuery } from "@/lib/dashboard";
import { useCan } from "@/lib/roles";
import { useRepository } from "@/lib/search";

export function SettingsPage() {
  const repository = useRepository();
  const canChange = useCan()("change the default settings");

  return (
    <div className="max-w-3xl">
      <PageHead title="Settings" />
      <p className="-mt-3 mb-3 text-pretty text-muted-foreground">
        {repository === undefined ? describeDefaults(canChange) : `Only for ${repository}.`}
      </p>
      {repository === undefined ? (
        <SharedSettings />
      ) : (
        <RepositorySettings key={repository} repository={repository} />
      )}
    </div>
  );
}

function describeDefaults(canChange: boolean): string {
  return canChange
    ? "For every repository that doesn't choose its own. Choose a repository above to change only that one."
    : "For every repository that doesn't choose its own. Only admins can change these.";
}

function SharedSettings() {
  const { settings, admins } = useDashboard();
  const can = useCan();

  return (
    <>
      <SettingsForm
        defaults={settings.defaults}
        saved={settings.defaults}
        isRepository={false}
        isLocked={!can("change the default settings")}
        onSave={saveDefaults}
      />
      {can("approve people") ? (
        <>
          <PeopleRoles repository={null} />
          {settings.guests !== undefined && <GuestSettings guests={findGuests(settings)} />}
        </>
      ) : (
        <>
          <OptIn />
          <Section title="Admins" text={`${admins.join(", ")}. They can do everything here.`} />
        </>
      )}
    </>
  );
}

type RepositorySettingsProps = { repository: string };

function RepositorySettings({ repository }: RepositorySettingsProps) {
  const { settings } = useDashboard();
  const can = useCan();
  const saved = settings.repositories[repository] ?? {};

  if (!can("change the repository's settings", repository)) {
    return (
      <p className="text-muted-foreground">
        Only repo managers and admins can see and change its settings.
      </p>
    );
  }

  return (
    <>
      <SettingsForm
        defaults={settings.defaults}
        saved={saved}
        isRepository
        isLocked={false}
        onSave={(changes) => saveRepositorySettings(repository, changes)}
      />
      <TestSetup repository={repository} />
      {can("approve people") && <PeopleRoles repository={repository} />}
    </>
  );
}

function TestSetup({ repository }: RepositorySettingsProps) {
  const { data } = usePreparationQuery(repository);

  if (data === undefined) {
    return null;
  }

  return (
    <Section
      title="Test setup"
      text={
        data.isPrepared ? (
          <>
            <GitHubLink path={`${repository}/blob/HEAD/${PREPARATION}`}>These steps</GitHubLink> run
            before each review, so the tests are ready.
          </>
        ) : (
          <>
            Every review has to find out how to run the tests. Put the steps in{" "}
            <code>{PREPARATION}</code> in the repository to make reviews faster.
          </>
        )
      }
    />
  );
}

type SectionProps = { title: string; text: ReactNode };

function Section({ title, text }: SectionProps) {
  return (
    <section className="mt-12">
      <h2>{title}</h2>
      <p className="text-pretty text-muted-foreground">{text}</p>
    </section>
  );
}

type GitHubLinkProps = { path: string; children: ReactNode };

function GitHubLink({ path, children }: GitHubLinkProps) {
  return (
    <a href={`https://github.com/${path}`} className="text-foreground underline underline-offset-3">
      {children}
    </a>
  );
}
