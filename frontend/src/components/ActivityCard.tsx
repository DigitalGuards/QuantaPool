import { observer } from "mobx-react-lite";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  ExternalLink,
  Undo2,
} from "lucide-react";
import { useStore } from "@/stores/store";
import type { ActivityType } from "@/stores/poolStore";
import { getExplorerAddressUrl, getExplorerTxUrl } from "@/config/networks";
import { Quanta } from "@/components/Quanta";

const ACTIVITY_META: Record<
  ActivityType,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  deposit: {
    label: "Deposit made",
    icon: ArrowDownToLine,
  },
  request: {
    label: "Withdrawal requested",
    icon: Clock,
  },
  claim: {
    label: "Paid to your wallet",
    icon: ArrowUpFromLine,
  },
  admitted: {
    label: "Deposit started earning",
    icon: ArrowDownToLine,
  },
  recovery: {
    label: "Closing payout collected",
    icon: ArrowUpFromLine,
  },
  cancel: {
    label: "Request cancelled",
    icon: Undo2,
  },
  completed: {
    label: "Request finished without a payout",
    icon: Clock,
  },
};

const MAX_ROWS = 8;

/** The connected account's staking history, sourced from native pool events. */
export const ActivityCard = observer(() => {
  const { poolStore } = useStore();
  const account = poolStore.account;
  if (!account) return null;

  const rows = poolStore.activity.slice(0, MAX_ROWS);

  return (
    <section aria-labelledby="activity-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2
          id="activity-title"
          className="text-[1.5rem] font-semibold leading-tight"
        >
          Your activity
        </h2>
        {poolStore.network.explorer && (
          <a
            href={getExplorerAddressUrl(account.address)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[0.9375rem] font-medium text-primary hover:underline"
          >
            Your wallet on the explorer
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-muted-foreground">
          {poolStore.activityError
            ? "The network did not return your history. Your stake and claims above are read separately."
            : "Nothing yet. Your deposits and payouts will be listed here."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {rows.map((item) => {
            const meta = ACTIVITY_META[item.type];
            const Icon = meta.icon;
            return (
              <li
                key={`${item.txHash}-${item.type}-${item.blockNumber.toString()}`}
                className="flex items-center gap-4 py-4"
              >
                <Icon
                  className="h-5 w-5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{meta.label}</p>
                  {item.type === "completed" && (
                    <p className="text-sm text-muted-foreground">
                      Your position keeps its rights to later returns and
                      closing payouts.
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground">
                    Block{" "}
                    <span className="font-numeric">
                      {item.blockNumber.toLocaleString("en-US")}
                    </span>
                  </p>
                </div>
                {item.qrlAmount !== null && (
                  <span className="text-right font-medium">
                    <Quanta value={item.qrlAmount} />
                  </span>
                )}
                {item.txHash && poolStore.network.explorer && (
                  <a
                    href={getExplorerTxUrl(item.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="-mr-2 grid h-11 w-9 shrink-0 place-items-center text-muted-foreground hover:text-primary"
                    aria-label="View transaction on explorer"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {poolStore.activity.length > MAX_ROWS && (
        <p className="pt-3 text-sm text-muted-foreground">
          The latest {MAX_ROWS} of {poolStore.activity.length}. Older activity
          is on the explorer.
        </p>
      )}
    </section>
  );
});
