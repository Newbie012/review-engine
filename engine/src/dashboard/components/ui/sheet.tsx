import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type SheetProps = {
  label?: string;
  side: "left" | "right";
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
};

const SIDES = {
  left: "left-0 w-72 max-w-[85vw] border-r bg-workspace data-ending-style:-translate-x-full data-starting-style:-translate-x-full",
  right: `right-0 w-[clamp(35rem,22rem_+_14vw,45rem)] max-w-full border-l bg-background data-ending-style:translate-x-full data-starting-style:translate-x-full`,
};

export function Sheet({ label, side, isOpen, onClose, children }: SheetProps) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/25 transition-opacity duration-250 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          aria-label={label}
          className={cn(
            "fixed inset-y-0 z-50 flex flex-col overflow-y-auto overscroll-contain shadow-float transition-transform duration-250 ease-out outline-none",
            SIDES[side],
          )}
        >
          {side === "right" && (
            <div className="sticky top-0 z-10 flex h-14 shrink-0 items-center bg-background px-5">
              <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Close" />}>
                <XIcon />
              </Dialog.Close>
            </div>
          )}
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const SheetTitle = Dialog.Title;
