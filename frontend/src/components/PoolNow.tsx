import { observer } from "mobx-react-lite";
import { Quanta } from "@/components/Quanta";
import { useStore } from "@/stores/store";
import { poolParts, type PoolPart } from "@/utils/poolView";
import { cn } from "@/utils/cn";

const COLOR: Record<PoolPart["key"], string> = {
  validators: "var(--part-1)",
  waiting: "var(--part-2)",
  cash: "var(--part-3)",
  reserved: "var(--part-4)",
};

/** One bar for everything the pool holds, with the same parts as rows. */
export const PoolBar = observer(({ className }: { className?: string }) => {
  const { poolStore } = useStore();
  const pool = poolStore.pool;
  if (!pool) return null;
  const parts = poolParts(pool);
  const total = parts.reduce((sum, part) => sum + part.value, 0n);
  const share = (value: bigint) =>
    total === 0n ? 0 : Number((value * 10_000n) / total) / 100;
  return (
    <div className={className}>
      <div
        aria-hidden
        className="flex h-9 gap-0.5 overflow-hidden rounded-[10px] bg-muted"
      >
        {parts
          .filter((part) => part.value > 0n)
          .map((part) => (
            <span
              key={part.key}
              title={`${part.label}: ${share(part.value).toFixed(1)}%`}
              className="h-full min-w-1.5 transition-[flex-grow] duration-700"
              style={{
                background: COLOR[part.key],
                flexGrow: Math.max(share(part.value), 0.1),
                flexBasis: 0,
              }}
            />
          ))}
      </div>
      <ul className="mt-5 grid gap-x-12 sm:grid-cols-2">
        {parts.map((part) => (
          <li
            key={part.key}
            className="flex items-start gap-3 border-t border-border py-3.5"
          >
            <span
              aria-hidden
              className={cn("mt-1.5 h-3 w-3 shrink-0 rounded-[4px]")}
              style={{ background: COLOR[part.key] }}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{part.label}</span>
              <span className="block text-sm text-muted-foreground">
                {part.help}
              </span>
            </span>
            <span className="text-right font-medium">
              <Quanta value={part.value} />
              <span className="font-numeric block text-sm font-normal text-muted-foreground">
                {share(part.value).toFixed(1)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});
