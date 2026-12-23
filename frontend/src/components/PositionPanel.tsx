import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { Check, Droplet, Hourglass } from "lucide-react";
import { Button } from "@/components/UI/Button";
import { Quanta } from "@/components/Quanta";
import { Rows } from "@/components/Rows";
import { NATIVE_UNIT } from "@/config/networks";
import { useStore } from "@/stores/store";
import { formatAmount, ROUNDING } from "@/utils/format";
import { hasValidators } from "@/utils/poolView";
import { cn } from "@/utils/cn";

const STEPS = [
  { label: "Deposited", icon: Check },
  { label: "Next checkpoint", icon: Hourglass },
  { label: "In the pool", icon: Droplet },
] as const;

/** The way of a new deposit: paid in, waiting for a checkpoint, in the pool. */
const DepositSteps = observer(
  ({ pending, only }: { pending: bigint; only: boolean }) => {
    return (
      <div className="mt-5 rounded-2xl bg-white/8 p-4">
        <p className="text-sm">
          {only ? (
            "Not in the pool yet. You can take it back until it is."
          ) : (
            <>
              <Quanta value={pending} /> on its way in. You can take it back
              until it starts.
            </>
          )}
        </p>
        <ol className="mt-4 grid grid-cols-3">
          {STEPS.map(({ label, icon: Icon }, index) => (
            <li key={label} className="relative text-center text-[0.8125rem]">
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute right-1/2 top-4 h-0.5 w-full",
                    index === 1 ? "bg-white/80" : "bg-white/25",
                  )}
                />
              )}
              <span
                className={cn(
                  "relative mx-auto mb-2 grid h-8 w-8 place-items-center rounded-full",
                  index === 0 && "bg-white text-[hsl(214_80%_30%)]",
                  index === 1 && "bg-secondary text-secondary-foreground",
                  index === 2 && "bg-[hsl(212_60%_42%)] text-white/90",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className={index === 1 ? "font-semibold" : "text-white/90"}>
                {label}
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  },
);

/** What the connected wallet has in the pool. */
export const PositionPanel = observer(() => {
  const { poolStore } = useStore();
  const account = poolStore.account,
    pool = poolStore.pool;
  if (!account) return null;
  const recovering = !!pool?.recovering;
  // A first deposit that has not joined yet: show it, there is no value yet.
  const waiting = !recovering && !account.hasPosition && account.pending > 0n;
  const rows: (readonly [string, React.ReactNode])[] = recovering
    ? [
        ["Paid to you so far", <Quanta value={account.recoveryClaimed} />],
        ["Last value before closing", <Quanta value={account.qrlValue} />],
        ["Set aside for you", <Quanta value={account.claimable} />],
      ]
    : [
        ["You put in", <Quanta value={account.principalBasis} />],
        ["Rewards", <Quanta value={account.rewards} />],
        ...(account.loss > ROUNDING
          ? ([
              ["Below what you put in", <Quanta value={account.loss} />],
            ] as const)
          : []),
        ["Ready to claim", <Quanta value={account.claimable} />],
      ];
  const toClaim = recovering ? account.recoveryClaimable : account.claimable;

  return (
    <section
      aria-label="Your stake"
      className="surface-panel rounded-[24px] p-6 sm:p-8"
    >
      <h2 className="text-base font-medium text-white/90">
        {recovering
          ? "You can collect now"
          : waiting
            ? "Your deposit"
            : "Your stake"}
      </h2>
      <p className="font-numeric mt-2 break-all text-[2.75rem] font-semibold leading-none tracking-tight sm:text-[3.25rem]">
        {formatAmount(
          recovering
            ? account.recoveryClaimable
            : waiting
              ? account.pending
              : account.qrlValue,
        )}
      </p>
      <p className="mt-2 text-white/90">{NATIVE_UNIT}</p>
      {!recovering && account.pending > 0n && (
        <DepositSteps pending={account.pending} only={waiting} />
      )}
      {!waiting && <Rows rows={rows} onPanel className="mt-4" />}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Button asChild variant="onPanel">
          <Link to="/withdrawals">
            {toClaim > 0n
              ? `Claim ${formatAmount(toClaim)}`
              : waiting
                ? "Take it back"
                : "Withdraw or claim"}
          </Link>
        </Button>
        <Link
          to="/how-it-works"
          className="inline-flex h-11 items-center justify-center rounded-xl px-5 text-[0.9375rem] font-medium text-white/85 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          How values are set
        </Link>
      </div>
      <p className="mt-4 text-[0.8125rem] leading-relaxed text-white/90">
        {recovering
          ? "Your share was fixed when the pool closed. More can follow when validators return their stake."
          : waiting
            ? "It joins the pool after the next checkpoint. After that you take it out through the withdrawal line."
            : pool && !hasValidators(pool)
              ? "No validator runs yet, so nothing is earned for now."
              : `Value at the last checkpoint${pool ? `, block ${pool.lastCheckpointBlock.toLocaleString("en-US")}` : ""}${account.rewards > 0n ? ", before the 10% fee on rewards" : ""}. It can go down after validator losses.`}
      </p>
    </section>
  );
});
