import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { listFindings } from "../../metrics-report/findings.ts";
import { toFindingSearch } from "@/components/finding-list";
import { InlineMarkdown } from "@/components/markdown";
import { PAGES } from "@/components/rail";
import { SeverityIcon } from "@/components/severity-icon";
import { StatusIcon } from "@/components/status-icon";
import { useDashboard, useShortName } from "@/lib/dashboard";
import { findTone, listAllPulls, toPullName } from "@/lib/pulls";
import type { Search } from "@/lib/search";

const SHOWN = 30;

type Found = { key: string; title: string; note: string; icon: ReactNode; open: () => void };

type FinderProps = { isOpen: boolean; onClose: () => void };

export function Finder({ isOpen, onClose }: FinderProps) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/25 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          aria-label="Search"
          className="fixed inset-x-0 top-[12vh] z-50 mx-auto w-136 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-popover shadow-float transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0"
        >
          <FinderList onClose={onClose} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type FinderListProps = { onClose: () => void };

function FinderList({ onClose }: FinderListProps) {
  const items = useFinderItems();

  return (
    <Autocomplete.Root
      open
      inline
      items={items}
      limit={SHOWN}
      autoHighlight="always"
      itemToStringValue={({ title, note }: Found) => `${note} ${title}`}
    >
      <label className="flex items-center gap-3 border-b px-4">
        <MagnifyingGlassIcon aria-hidden className="size-4.5 text-muted-foreground" />
        <Autocomplete.Input
          aria-label="Search"
          placeholder="Find a pull request or a finding"
          className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-subtle"
        />
      </label>
      <Autocomplete.Empty className="px-4 py-5 text-muted-foreground empty:p-0">
        Nothing found.
      </Autocomplete.Empty>
      <Autocomplete.List className="max-h-[50vh] overflow-y-auto overscroll-contain p-1.5 empty:p-0">
        {({ key, title, note, icon, open }: Found) => {
          return (
            <Autocomplete.Item
              key={key}
              value={items.find((item) => item.key === key)}
              onClick={() => {
                onClose();
                open();
              }}
              className="grid cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-3 py-2 outline-none select-none data-highlighted:bg-foreground/8"
            >
              {icon}
              <span className="truncate">
                <InlineMarkdown text={title} />
              </span>
              <span className="font-mono text-xs text-muted-foreground">{note}</span>
            </Autocomplete.Item>
          );
        }}
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}

function useFinderItems(): Found[] {
  const shortenName = useShortName();
  const data = useDashboard();
  const navigate = useNavigate();

  const pages = PAGES.map(({ path, name, icon: PageIcon }) => ({
    key: path,
    title: name,
    note: "",
    icon: <PageIcon aria-hidden className="size-4.5 text-muted-foreground" />,
    open: () => void navigate({ to: path }),
  }));

  const pulls = listAllPulls(data).map((pull) => ({
    key: toPullName(pull),
    title: pull.title,
    note: shortenName(toPullName(pull)),
    icon: <StatusIcon tone={findTone(pull)} isActive={pull.isActive} />,
    open: () => {
      return void navigate({
        to: ".",
        search: (current: Search) => ({ ...current, pull: toPullName(pull) }),
      });
    },
  }));

  const findings = listFindings(data.runs).map((finding) => ({
    key: `${finding.repository}#${finding.pull}/${finding.number}`,
    title: finding.title,
    note: shortenName(`${finding.repository}#${finding.pull}`),
    icon: <SeverityIcon severity={finding.severity} />,
    open: () => {
      return void navigate({
        to: ".",
        search: (current: Search) => ({ ...current, ...toFindingSearch(finding) }),
      });
    },
  }));

  return [...pages, ...pulls, ...findings];
}
