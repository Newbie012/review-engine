import {
  ArrowUpRightIcon,
  CircleNotchIcon,
  GithubLogoIcon,
  MagnifyingGlassIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { Popover } from "@base-ui/react/popover";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import { type ReactNode, useEffect, useState } from "react";
import { RepositoryChoice } from "@/components/filters";
import { Finder } from "@/components/finder";
import { Hint } from "@/components/hint";
import { PullSheet } from "@/components/pull-sheet";
import { PAGES, Rail } from "@/components/rail";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { ActiveRun } from "../../server/dashboard-data.ts";
import { useApp, useDashboard, useShortName } from "@/lib/dashboard";
import { toPullName } from "@/lib/pulls";
import { useRunAddress } from "@/lib/roles";
import { describeActive } from "@/lib/runs";
import type { Search } from "@/lib/search";

const FOLDED = "folded";
const PAGES_WITHOUT_REPOSITORY = ["/memory", "/settings"];

export function Shell() {
  const { pathname } = useLocation();
  const [isFolded, setFolded] = useState(localStorage.getItem(FOLDED) === "yes");
  const [isRailOpen, setRailOpen] = useState(false);
  const [isSearching, setSearching] = useState(false);
  const { name } = useApp();
  const { roles, isAdmin, isOld } = useDashboard();
  const needsRepository = !PAGES_WITHOUT_REPOSITORY.includes(pathname);
  const isEmpty = needsRepository && Object.keys(roles).length === 0 && !isAdmin;
  const page = PAGES.find(({ path }) => path === pathname);

  useEffect(() => localStorage.setItem(FOLDED, isFolded ? "yes" : "no"), [isFolded]);

  useEffect(() => {
    const search = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSearching(true);
      }
    };

    addEventListener("keydown", search);
    return () => removeEventListener("keydown", search);
  }, []);

  const openSearch = () => {
    setRailOpen(false);
    setSearching(true);
  };

  return (
    <div className="flex h-dvh bg-workspace lg:py-2 lg:pr-2">
      <aside
        className={cn(
          "shrink-0 overflow-x-hidden overflow-y-auto transition-[width] duration-200 ease-out max-lg:hidden",
          isFolded ? "w-16" : "w-[clamp(13.125rem,9.375rem_+_4.167vw,16.25rem)]",
        )}
      >
        <Rail isFolded={isFolded} onSearch={openSearch} />
      </aside>
      <div
        key={pathname}
        className="min-w-0 flex-1 overflow-y-auto bg-background lg:rounded-xl lg:border"
      >
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-background px-6 max-sm:px-3">
          <Button
            variant="ghost"
            size="icon"
            aria-label={isFolded ? "Unfold the menu" : "Fold the menu"}
            className="text-muted-foreground max-lg:hidden"
            onClick={() => setFolded(!isFolded)}
          >
            <SidebarSimpleIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open the menu"
            className="text-muted-foreground lg:hidden"
            onClick={() => setRailOpen(true)}
          >
            <SidebarSimpleIcon />
          </Button>
          <RepositoryChoice />
          <span aria-hidden className="text-subtle">
            /
          </span>
          <span className="truncate font-medium">{page?.name}</span>
          {isOld ? <Updating /> : <ActiveRuns />}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Search"
            className="text-muted-foreground lg:hidden"
            onClick={openSearch}
          >
            <MagnifyingGlassIcon />
          </Button>
        </header>
        <main className="mx-auto w-[90%] max-w-[clamp(68.75rem,22rem_+_52vw,105rem)] pt-7 pb-16 max-sm:pt-4">
          {isEmpty ? (
            <p className="text-pretty text-muted-foreground">
              You can't open any repository that {name} reviews. Ask for access on GitHub.
            </p>
          ) : isOld && !needsRepository ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
      <Sheet label="Menu" side="left" isOpen={isRailOpen} onClose={() => setRailOpen(false)}>
        <Rail isFolded={false} onSearch={openSearch} onLeave={() => setRailOpen(false)} />
      </Sheet>
      <Finder isOpen={isSearching} onClose={() => setSearching(false)} />
      <PullSheet />
    </div>
  );
}

function Updating() {
  return (
    <div className="ml-auto flex px-2.5">
      <Spinner label="Updating…" />
    </div>
  );
}

function ActiveRuns() {
  const { activeRuns } = useDashboard();
  const [first] = activeRuns;

  return (
    <div className="ml-auto flex text-muted-foreground">
      {first !== undefined && (
        <>
          {activeRuns.length === 1 && (
            <div className="flex max-md:hidden">
              <ActiveRunLinks run={first} />
            </div>
          )}
          <div className={cn(activeRuns.length === 1 && "md:hidden")}>
            <ActiveRunList runs={activeRuns} />
          </div>
        </>
      )}
    </div>
  );
}

type ActiveRunListProps = { runs: ActiveRun[] };

function ActiveRunList({ runs }: ActiveRunListProps) {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Button variant="ghost" className="font-normal" />}>
        <CircleNotchIcon aria-hidden className="animate-spin" />
        {runs.length} running
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label="Running now"
            className="max-h-[min(var(--available-height),24rem)] origin-(--transform-origin) overflow-y-auto rounded-xl bg-popover p-1.5 text-muted-foreground shadow-float transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0"
          >
            <ul>
              {runs.map((run) => {
                return (
                  <li key={run.address} className="flex justify-between gap-6">
                    <ActiveRunLinks run={run} />
                  </li>
                );
              })}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

type ActiveRunLinksProps = { run: ActiveRun };

function ActiveRunLinks({ run }: ActiveRunLinksProps) {
  const shortenName = useShortName();
  const canOpenRun = useRunAddress()(run) === run.address;

  return (
    <>
      <Button
        variant="ghost"
        className="font-normal"
        nativeButton={false}
        render={
          <Link to="." search={(current: Search) => ({ ...current, pull: toPullName(run) })} />
        }
      >
        <CircleNotchIcon aria-hidden className="animate-spin" />
        {describeActive(run)} {shortenName(toPullName(run))}
      </Button>
      <span className="flex">
        <HeaderLink
          name="Open the PR on GitHub"
          href={`https://github.com/${run.repository}/pull/${run.number}`}
          icon={<GithubLogoIcon />}
        />
        {canOpenRun && (
          <HeaderLink name="Open the run" href={run.address} icon={<ArrowUpRightIcon />} />
        )}
      </span>
    </>
  );
}

type HeaderLinkProps = { name: string; href: string; icon: ReactNode };

function HeaderLink({ name, href, icon }: HeaderLinkProps) {
  return (
    <Hint text={name} side="bottom">
      <Button
        variant="ghost"
        size="icon"
        aria-label={name}
        nativeButton={false}
        render={<a href={href} />}
      >
        {icon}
      </Button>
    </Hint>
  );
}
