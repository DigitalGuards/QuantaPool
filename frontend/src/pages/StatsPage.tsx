import { observer } from "mobx-react-lite";
import { ExternalLink } from "lucide-react";
import { PageHead } from "@/components/PageHead";
import { PoolBar } from "@/components/PoolNow";
import { PoolNotices } from "@/components/PoolNotices";
import { Quanta } from "@/components/Quanta";
import { Rows } from "@/components/Rows";
import { getExplorerAddressUrl, NATIVE_UNIT } from "@/config/networks";
import { useStore } from "@/stores/store";
import type { PoolStats } from "@/stores/poolStore";
import { formatAmount, shortenAddress } from "@/utils/format";
import { poolParts } from "@/utils/poolView";

function mode(pool: PoolStats): string {
  if (pool.recovering) return "Closing for good";
  if (pool.poolStatus === 2n) return "Deadline missed, can be closed";
  if (pool.poolStatus === 1n) return "Catching up with the network";
  if (pool.stage !== 0n) return "Working through a checkpoint";
  return "Open";
}

export const StatsPage = observer(() => {
  const { poolStore } = useStore();
  const pool = poolStore.pool,
    { network } = poolStore,
    address = network.contracts.nativePool;
  const number = (value: bigint) => (
    <span className="font-numeric">{value.toLocaleString("en-US")}</span>
  );
  return (
    <div className="space-y-16 pb-24 sm:space-y-20">
      <PageHead
        title="The pool in numbers"
        text="Read from the contract each time you open this page."
      >
        <div className="mt-6 max-w-2xl empty:hidden">
          <PoolNotices />
        </div>
        {pool && (
          <div className="surface-lift mt-8 rounded-[24px] p-6 sm:p-9">
            <p className="text-muted-foreground">
              {pool.recovering
                ? "Value when closing started, and cash set aside"
                : "In the pool now"}
            </p>
            <p className="mb-7 mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="font-numeric break-all text-[2.5rem] font-semibold leading-tight tracking-tight sm:text-[3.25rem]">
                {formatAmount(
                  poolParts(pool).reduce((sum, part) => sum + part.value, 0n),
                  18,
                  2,
                )}
              </span>
              <span className="text-xl text-muted-foreground">
                {NATIVE_UNIT}
              </span>
            </p>
            <PoolBar />
          </div>
        )}
      </PageHead>

      <div className="shell grid gap-x-16 gap-y-14 lg:grid-cols-2">
        {pool && (
          <section aria-labelledby="books-title">
            <h2 id="books-title" className="text-[1.5rem] font-semibold">
              The books
            </h2>
            <p className="mt-2 text-muted-foreground">
              Values change at a checkpoint, when the pool has checked its
              validators against the network.
            </p>
            <Rows
              className="mt-4 border-y border-border"
              rows={[
                ["Status", mode(pool)],
                [
                  "Last checkpoint",
                  <>Block {number(pool.lastCheckpointBlock)}</>,
                ],
                ["Stake at that point", <Quanta value={pool.riskAssets} />],
                [
                  "Next one needed by",
                  <>Slot {number(pool.poolRecoveryDeadlineSlot)}</>,
                ],
                ...(pool.recovering
                  ? ([
                      [
                        "Paid out while closing",
                        <Quanta value={pool.recoveryPaid} />,
                      ],
                    ] as const)
                  : []),
              ]}
            />
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              If no checkpoint is completed by that slot, anyone can close the
              pool and have its cash paid out.
            </p>
          </section>
        )}

        <section aria-labelledby="fee-title">
          <h2 id="fee-title" className="text-[1.5rem] font-semibold">
            Fee and rewards
          </h2>
          <p className="mt-2 text-muted-foreground">
            The fee comes out of rewards. Your deposit is never charged.
          </p>
          <Rows
            className="mt-4 border-y border-border"
            rows={[
              ["Fee", "10% of net rewards"],
              ["Taken", "When a payout is set aside"],
              ...(pool
                ? ([
                    [
                      "Earned so far, not paid out",
                      <Quanta value={pool.feeReserve} />,
                    ],
                    ["Smallest deposit", <Quanta value={pool.minDeposit} />],
                  ] as const)
                : []),
            ]}
          />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Earlier losses are made up first, and gifts to the pool carry no
            fee. No return is promised: stake and rewards can both fall after
            validator losses. The operator decides where transaction tips go, so
            not every tip reaches the pool.
          </p>
        </section>

        <section
          aria-labelledby="contract-title"
          className={pool ? "lg:col-span-2" : ""}
        >
          <h2 id="contract-title" className="text-[1.5rem] font-semibold">
            The contract
          </h2>
          <p className="mt-2 text-muted-foreground">
            Fixed at launch. Nobody can change it afterwards.
          </p>
          <Rows
            className="mt-4 border-y border-border"
            rows={[
              ["Network", network.name],
              ["Chain", network.chainId?.toString() ?? "Not set yet"],
              [
                "Pool address",
                address ? (
                  <a
                    href={getExplorerAddressUrl(address)}
                    target={network.explorer ? "_blank" : undefined}
                    rel="noreferrer"
                    title={address}
                    className="inline-flex items-center gap-2 break-all font-data text-[0.8125rem] text-primary hover:underline"
                  >
                    {shortenAddress(address)}
                    <ExternalLink
                      aria-hidden
                      className="h-3.5 w-3.5 shrink-0"
                    />
                  </a>
                ) : (
                  "Not live yet"
                ),
              ],
            ]}
          />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The other contract addresses and the starting checkpoint are listed
            with the{" "}
            <a
              href="https://github.com/DigitalGuards/QuantaPool"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-current"
            >
              source code
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
});
