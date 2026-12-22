import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Plain label and value rows. */
export function Rows({
  rows,
  onPanel = false,
  className,
}: {
  rows: readonly (readonly [string, ReactNode])[];
  onPanel?: boolean;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "divide-y",
        onPanel ? "divide-white/15" : "divide-border",
        className,
      )}
    >
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-3 text-[0.9375rem]"
        >
          <dt className={onPanel ? "text-white/90" : "text-muted-foreground"}>
            {label}
          </dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
