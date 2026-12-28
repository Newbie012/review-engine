import { Tabs } from "@base-ui/react/tabs";

type TabListProps = {
  label: string;
  tabs: { value: string; name: string; count: string | number }[];
};

export function TabList({ label, tabs }: TabListProps) {
  return (
    <Tabs.List
      aria-label={label}
      className="relative flex gap-5.5 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_var(--border)] [scrollbar-width:none]"
    >
      {tabs.map(({ value, name, count }) => {
        return (
          <Tabs.Tab
            key={value}
            value={value}
            className="flex h-9.5 items-center gap-1.75 rounded-sm whitespace-nowrap text-muted-foreground transition-colors duration-150 -outline-offset-2 hover:text-foreground data-active:text-foreground"
          >
            {name}
            <span className="text-subtle">{count}</span>
          </Tabs.Tab>
        );
      })}
      <Tabs.Indicator className="absolute bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-foreground transition-[translate,width] duration-200 ease-out" />
    </Tabs.List>
  );
}
