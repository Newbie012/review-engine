import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type DialogProps = {
  title: string;
  text: string;
  onClose: () => void;
  onSave: () => void;
  children: ReactNode;
};

export function Dialog({ title, text, onClose, onSave, children }: DialogProps) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-40 bg-black/40" />
        <DialogPrimitive.Popup className="fixed top-1/3 left-1/2 z-50 w-88 max-w-[calc(100vw-2rem)] -translate-1/2 overflow-hidden rounded-xl bg-popover shadow-float outline-none">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSave();
            }}
          >
            <div className="p-5">
              <DialogPrimitive.Title className="text-base font-semibold">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-muted-foreground">
                {text}
              </DialogPrimitive.Description>
              <div className="mt-4 flex items-center gap-2.5">{children}</div>
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-3">
              <DialogPrimitive.Close render={<Button variant="outline" />}>
                Cancel
              </DialogPrimitive.Close>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
