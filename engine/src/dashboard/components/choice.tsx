import { Select } from "@base-ui/react/select";
import { CaretDownIcon, CheckIcon, type Icon } from "@phosphor-icons/react";
import { Spinner } from "@/components/spinner";

type ChoiceProps<T> = {
  label: string;
  value: T;
  options: { value: T; label: string; text?: string }[];
  icon?: Icon;
  isLocked?: boolean;
  isSaving?: boolean;
  onChange: (value: T) => void;
};

export function Choice<T extends string | number | null>(props: ChoiceProps<T>) {
  const { label, value, options, icon: ChoiceIcon, onChange } = props;
  const { isLocked = false, isSaving = false } = props;

  return (
    <Select.Root
      items={options}
      value={value}
      disabled={isLocked}
      onValueChange={(next) => onChange(next as T)}
    >
      <Select.Trigger
        aria-label={label}
        className="flex h-8.5 min-w-0 items-center gap-2 rounded-lg px-2.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
      >
        {ChoiceIcon !== undefined && <ChoiceIcon aria-hidden className="size-4 shrink-0" />}
        <Select.Value className="truncate" />
        {isSaving ? (
          <Spinner label="Saving…" />
        ) : (
          <CaretDownIcon aria-hidden className="size-3.5 shrink-0" />
        )}
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          align="start"
          sideOffset={6}
          className="z-50"
        >
          <Select.Popup className="max-h-(--available-height) min-w-[max(var(--anchor-width),11rem)] origin-(--transform-origin) overflow-y-auto rounded-xl bg-popover p-1.5 shadow-float transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0">
            {options.map((option) => {
              return (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="grid cursor-pointer grid-cols-[0.875rem_1fr] items-center gap-x-2.5 rounded-lg py-2 pr-3 pl-2.5 outline-none select-none data-highlighted:bg-foreground/8"
                >
                  <Select.ItemIndicator className="flex h-lh items-center self-start">
                    <CheckIcon className="size-3.5" />
                  </Select.ItemIndicator>
                  <span className="col-start-2 grid max-w-72">
                    <Select.ItemText>{option.label}</Select.ItemText>
                    {option.text !== undefined && (
                      <span className="text-xs text-pretty text-muted-foreground">
                        {option.text}
                      </span>
                    )}
                  </span>
                </Select.Item>
              );
            })}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
