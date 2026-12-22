import { cn } from "@/utils/cn";

export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  /** Drops the name on the narrowest phones. */
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img src="/quantapool.svg" alt="" className="h-9 w-9 shrink-0" />
      <span
        className={cn(
          "font-display text-[1.1875rem] font-semibold tracking-[-0.02em] text-foreground",
          compact && "max-[379px]:sr-only",
        )}
      >
        QuantaPool
      </span>
    </span>
  );
}
