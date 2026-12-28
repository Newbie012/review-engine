import {
  BugIcon,
  GearSixIcon,
  GitPullRequestIcon,
  type Icon,
  MagnifyingGlassIcon,
  NotebookIcon,
  PulseIcon,
  SignOutIcon,
  SquaresFourIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";
import { AppPicture } from "@/components/app-picture";
import { Hint } from "@/components/hint";
import { useApp, useDashboard } from "@/lib/dashboard";

type Page = { path: string; name: string; icon: Icon };

const REVIEWS: Page[] = [
  { path: "/", name: "Overview", icon: SquaresFourIcon },
  { path: "/pulls", name: "Pull requests", icon: GitPullRequestIcon },
  { path: "/findings", name: "Findings", icon: BugIcon },
];

const ACTIVITY: Page[] = [
  { path: "/runs", name: "Runs", icon: PulseIcon },
  { path: "/people", name: "People", icon: UsersIcon },
  { path: "/memory", name: "Memory", icon: NotebookIcon },
];

const SETTINGS: Page = { path: "/settings", name: "Settings", icon: GearSixIcon };

export const PAGES = [...REVIEWS, ...ACTIVITY, SETTINGS];

const ITEM =
  "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-[0.84375rem] font-[450] whitespace-nowrap text-muted-foreground transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground data-[status=active]:bg-foreground/8 data-[status=active]:font-[530] data-[status=active]:text-foreground [&>svg]:size-4.5 [&>svg]:shrink-0";

type RailProps = { isFolded: boolean; onSearch: () => void; onLeave?: () => void };

export function Rail({ isFolded, onSearch, onLeave }: RailProps) {
  const { name } = useApp();
  const { login, activeRuns } = useDashboard();
  const picture = activeRuns.length > 0 ? "reading" : "5";

  const toLinks = (pages: Page[]) => {
    return pages.map((page) => {
      return <PageLink key={page.path} page={page} isFolded={isFolded} onLeave={onLeave} />;
    });
  };

  return (
    <div className="flex min-h-full flex-col gap-0.5 px-3 pt-4 pb-3">
      <Link
        to="/"
        aria-label={name}
        onClick={onLeave}
        className={cn("mb-5 flex h-10 items-center gap-3", isFolded ? "justify-center" : "px-2.5")}
      >
        <AppPicture name={picture} className="size-7 shrink-0 rounded-lg" />
        {!isFolded && <span className="text-lg font-semibold">{name}</span>}
      </Link>
      <Named name="Search" isFolded={isFolded}>
        <button
          type="button"
          aria-label="Search"
          onClick={onSearch}
          className={cn(ITEM, "mb-3 bg-wash", isFolded && "justify-center px-0")}
        >
          <MagnifyingGlassIcon aria-hidden />
          {!isFolded && (
            <>
              Search
              <kbd className="ml-auto font-mono text-xs text-subtle">⌘K</kbd>
            </>
          )}
        </button>
      </Named>
      <nav aria-label="Reviews" className="grid gap-0.5">
        {toLinks(REVIEWS)}
      </nav>
      <nav aria-label="Activity" className="mt-4 grid gap-0.5">
        {!isFolded && <p className="px-3 pt-1.5 pb-2 text-xs text-muted-foreground">Activity</p>}
        {toLinks(ACTIVITY)}
      </nav>
      <div className="mt-auto grid gap-0.5 pt-6">
        {toLinks([SETTINGS])}
        <form method="post" action="/sign-out">
          <Named name={`Sign out ${login}`} isFolded={isFolded}>
            <button
              type="submit"
              aria-label={`Sign out ${login}`}
              className={cn(ITEM, isFolded && "justify-center px-0")}
            >
              <SignOutIcon aria-hidden />
              {!isFolded && (
                <>
                  Sign out
                  <span className="ml-auto truncate text-xs text-subtle">{login}</span>
                </>
              )}
            </button>
          </Named>
        </form>
      </div>
    </div>
  );
}

type PageLinkProps = { page: Page; isFolded: boolean; onLeave: (() => void) | undefined };

function PageLink({ page: { path, name, icon: PageIcon }, isFolded, onLeave }: PageLinkProps) {
  return (
    <Named name={name} isFolded={isFolded}>
      <Link
        to={path}
        aria-label={name}
        activeOptions={{ exact: true, includeSearch: false }}
        onClick={onLeave}
        className={cn(ITEM, isFolded && "justify-center px-0")}
      >
        <PageIcon aria-hidden />
        {!isFolded && name}
      </Link>
    </Named>
  );
}

type NamedProps = { name: string; isFolded: boolean; children: ReactElement };

function Named({ name, isFolded, children }: NamedProps): ReactNode {
  return isFolded ? (
    <Hint text={name} side="right">
      {children}
    </Hint>
  ) : (
    children
  );
}
