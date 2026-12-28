import type { ReactNode } from "react";

type PageHeadProps = { title: string; children?: ReactNode };

export function PageHead({ title, children }: PageHeadProps) {
  return (
    <div className="mb-5 flex min-h-8.5 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h1>{title}</h1>
      <div className="flex flex-wrap items-center gap-1 max-sm:has-[[type=search]]:w-full sm:-mr-2.5">
        {children}
      </div>
    </div>
  );
}
