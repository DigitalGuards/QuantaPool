import { useId } from "react";
import { cn } from "@/utils/cn";
import { MARK_DROP, MARK_OMEGA } from "@/utils/mark";

/** The same mark as `public/quantapool.svg`, sharp at any size. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="14.5 6.5 35 48" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#ffab45" />
          <stop offset="1" stopColor="#e8540a" />
        </linearGradient>
      </defs>
      <path
        d={MARK_DROP}
        fill={`url(#${id})`}
        stroke={`url(#${id})`}
        strokeWidth="3.8"
        strokeLinejoin="round"
      />
      <path
        d={MARK_OMEGA}
        fill="none"
        stroke="#fff"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
      <LogoMark className="h-10 w-auto shrink-0" />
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
