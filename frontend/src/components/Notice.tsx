import type { ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";

/** A short message inside a page. The icon and the words carry the state. */
export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "warning";
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "warning" ? TriangleAlert : Info;
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl bg-accent p-4 text-sm leading-relaxed",
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0",
          tone === "warning" ? "text-brand" : "text-primary",
        )}
      />
      <div className="min-w-0 text-balance">{children}</div>
    </div>
  );
}
