import { useState } from "react";
import { observer } from "mobx-react-lite";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/UI/Button";
import { Input } from "@/components/UI/Input";
import { AmountInput } from "@/components/AmountInput";
import { Notice } from "@/components/Notice";
import { PoolNotices } from "@/components/PoolNotices";
import { Quanta } from "@/components/Quanta";
import { Rows } from "@/components/Rows";
import { QueueScene } from "@/components/scenes/Scenes";
import { NATIVE_UNIT } from "@/config/networks";
import { useStore } from "@/stores/store";
import { formatAmount, formatHeld, withoutRounding } from "@/utils/format";
import { AMOUNT_FORMAT_HINT, readTypedAmount } from "@/utils/amountInput";
import { MAX_NATIVE_REQUEST } from "@/utils/nativePosition";
import { cn } from "@/utils/cn";

type Kind = "principal" | "rewards";

const TITLE = "Withdraw and claim";

/** The three moments of a withdrawal. */
const Explain = observer(() => {
  const steps = [
    [
      "Ask for an amount",
      "Your request joins one line that everyone shares. A wallet has one request open at a time.",
    ],
    [
      "Wait for your turn",
      "The pool pays from its cash first. When that runs out, a validator has to stop, and no date can be given for that. Until your turn, your stake still shares in rewards and losses.",
    ],
    [
      "Claim it",
      "When your Quanta is set aside, the 10% fee on rewards is taken and the rest is yours. Send it to your wallet whenever you like.",
    ],
  ] as const;
  return (
    <section aria-labelledby="explain-title" className="shell">
      <h2
        id="explain-title"
        className="text-[1.5rem] font-semibold leading-tight sm:text-[1.875rem]"
      >
        What happens to a request
      </h2>
      <ol className="mt-5 divide-y divide-border border-y border-border">
        {steps.map(([title, text], index) => (
          <li
            key={title}
            className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[16rem_1fr]"
          >
            <h3 className="font-sans text-base font-semibold tracking-normal">
              <span className="font-numeric mr-2.5 text-brand">
                {index + 1}
              </span>
              {title}
            </h3>
            <p className="leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
});

const RequestCard = observer(() => {
  const { poolStore } = useStore();
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<Kind>("principal");
  const account = poolStore.account;
  if (!account) return null;
  const request = poolStore.withdrawals[0];
  const typed = readTypedAmount(amount);
  const parsed = typed.value;
  const held = kind === "rewards" ? account.rewards : account.qrlValue;
  const available = withoutRounding(held);
  const error = typed.unreadable
    ? AMOUNT_FORMAT_HINT
    : parsed !== null && parsed > available
      ? `You have ${formatAmount(available)} ${NATIVE_UNIT} here`
      : null;
  const canRequest = poolStore.normalOpen && account.hasPosition && !request;
  const send = async (all: boolean) => {
    // The whole amount, typed or picked with Max, leaves nothing behind.
    const full = all || (parsed !== null && parsed >= held);
    const ok =
      kind === "rewards"
        ? await poolStore.requestRewards(typed.text, full)
        : await poolStore.requestUnstake(typed.text, full);
    if (ok) setAmount("");
  };
  return (
    <section
      aria-labelledby="request-title"
      className="surface rounded-[24px] p-6 sm:p-8"
    >
      <h2 id="request-title" className="text-xl font-semibold">
        Take Quanta out
      </h2>
      <fieldset className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-accent p-1">
        <legend className="sr-only">What to take out</legend>
        {(["principal", "rewards"] as const).map((value) => (
          <label
            key={value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3 text-center text-[0.9375rem] font-medium focus-within:outline-2 focus-within:outline-ring",
              kind === value
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name="request-kind"
              className="sr-only"
              checked={kind === value}
              onChange={() => {
                setKind(value);
                setAmount("");
              }}
            />
            {value === "principal" ? "From my stake" : "Only rewards"}
          </label>
        ))}
      </fieldset>
      <div className="mt-4">
        <AmountInput
          id="request-amount"
          label="You take out"
          value={amount}
          onChange={setAmount}
          balance={available}
          balanceLabel={kind === "rewards" ? "Rewards" : "Your stake"}
          disabled={!canRequest}
          error={error}
        />
      </div>
      <div className="mt-4 space-y-3 empty:hidden">
        <PoolNotices />
        {request && (
          <Notice>
            You already have a request in line. Cancel it first to ask for
            something else.
          </Notice>
        )}
        {!account.hasPosition && !request && (
          <Notice>
            {account.claimable > 0n
              ? "Your whole stake is set aside. Claim it to get it in your wallet."
              : "You have no stake in the pool, so there is nothing to take out here."}
          </Notice>
        )}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Button
          size="lg"
          disabled={!canRequest || parsed === null || !!error}
          onClick={() => void send(false)}
        >
          Request
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={!canRequest || (kind === "rewards" && available === 0n)}
          onClick={() => void send(true)}
        >
          {kind === "rewards" ? "All my rewards" : "My whole stake"}
        </Button>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        The final value is set at a later checkpoint, when your Quanta is set
        aside. The 10% fee on rewards comes off then. There is no fixed waiting
        time.
      </p>
    </section>
  );
});

const ClaimPanel = observer(() => {
  const { poolStore } = useStore();
  const account = poolStore.account,
    pool = poolStore.pool;
  if (!account) return null;
  const request = poolStore.withdrawals[0];
  return (
    <section
      aria-labelledby="claim-title"
      className="surface-panel rounded-[24px] p-6 sm:p-8"
    >
      <h2 id="claim-title" className="text-base font-medium text-white/90">
        Ready to claim
      </h2>
      <p className="font-numeric mt-2 break-all text-[2.75rem] font-semibold leading-none tracking-tight">
        {formatHeld(account.claimable)}
      </p>
      <p className="mt-2 text-white/90">{NATIVE_UNIT}</p>
      <Button
        className="mt-6 w-full"
        variant="onPanel"
        size="lg"
        disabled={!poolStore.canTransact || account.claimable === 0n}
        onClick={() => void poolStore.claim()}
      >
        {account.claimable > 0n ? "Claim to my wallet" : "Nothing to claim yet"}
      </Button>
      {request && (
        <div className="mt-6 rounded-2xl bg-white/8 p-5">
          <h3 className="font-sans text-base font-semibold tracking-normal">
            In line: request {request.id.toString()}
          </h3>
          <Rows
            onPanel
            className="mt-1"
            rows={[
              [
                request.rewardsOnly ? "Rewards" : "From your stake",
                request.amount === MAX_NATIVE_REQUEST ? (
                  "Everything"
                ) : (
                  <Quanta value={request.amount} />
                ),
              ],
              [
                "Asked in block",
                <span className="font-numeric">
                  {request.requestBlock.toLocaleString("en-US")}
                </span>,
              ],
              ...(pool && request.id >= pool.queueHead
                ? ([
                    [
                      "Before yours, at most",
                      <span className="font-numeric">
                        {(request.id - pool.queueHead).toString()}
                      </span>,
                    ],
                    ["Ready in the pool", <Quanta value={pool.freeCash} />],
                  ] as const)
                : []),
            ]}
          />
          <p className="mt-2 text-sm leading-relaxed text-white/90">
            The line is paid from the cash in the pool. When that is short, a
            validator has to stop first. Your request still shares in rewards
            and losses until it is set aside.
          </p>
          <button
            type="button"
            disabled={!poolStore.normalOpen}
            onClick={() => void poolStore.cancelRequest()}
            className="mt-3 inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4 disabled:cursor-default disabled:no-underline disabled:opacity-60"
          >
            Cancel this request
          </button>
        </div>
      )}
    </section>
  );
});

/** Shown only when the pool closes for good, or can be closed. */
const RecoveryCard = observer(() => {
  const { poolStore } = useStore();
  const account = poolStore.account,
    pool = poolStore.pool;
  if (!account || !pool) return null;
  if (pool.recovering)
    return (
      <section
        aria-labelledby="recovery-title"
        className="surface rounded-[24px] p-6 sm:p-8"
      >
        <h2 id="recovery-title" className="text-xl font-semibold">
          The pool is closing
        </h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">
          Your share was fixed when closing started. You get that share of the
          cash that is here now and of what validators still return. That can
          take several payouts. No new fees are taken.
        </p>
        <Rows
          className="mt-4"
          rows={[
            [
              "You can collect now",
              <Quanta value={account.recoveryClaimable} />,
            ],
            ["Paid to you so far", <Quanta value={account.recoveryClaimed} />],
            ["Last value before closing", <Quanta value={account.qrlValue} />],
          ]}
        />
        <Button
          className="mt-5 w-full"
          size="lg"
          disabled={!poolStore.canTransact || account.recoveryClaimable === 0n}
          onClick={() => void poolStore.claimRecovery()}
        >
          Collect my share
        </Button>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Validators may still have to be stopped, and the network then has its
          own waiting times. No date or full repayment can be promised.
        </p>
      </section>
    );
  if (pool.poolStatus !== 2n) return null;
  return (
    <section
      aria-labelledby="recovery-title"
      className="surface rounded-[24px] p-6 sm:p-8"
    >
      <h2 id="recovery-title" className="text-xl font-semibold">
        This pool can be closed
      </h2>
      <p className="mt-2 leading-relaxed text-muted-foreground">
        The pool missed its accounting deadline, so anyone may close it now.
        Claims and refunds stay as they are. The rest of the cash, and what
        validators return later, is then shared by stake.
      </p>
      <Notice tone="warning" className="mt-4">
        Closing cannot be undone. Staking never restarts in this pool.
      </Notice>
      <Button
        className="mt-5 w-full"
        size="lg"
        disabled={!poolStore.canTransact}
        onClick={() => void poolStore.beginRecovery()}
      >
        Close the pool for good
      </Button>
    </section>
  );
});

/** Deposits that have not joined the pool can go straight back. */
const PendingDeposits = observer(({ card }: { card?: boolean }) => {
  const { poolStore } = useStore();
  const [depositId, setDepositId] = useState("");
  const account = poolStore.account,
    pool = poolStore.pool;
  if (!account || account.pending === 0n) return null;
  const open = poolStore.canTransact && pool?.stage === 0n;
  return (
    <section
      aria-labelledby="pending-title"
      className={card ? "surface rounded-[24px] p-6 sm:p-8" : "shell"}
    >
      <h2
        id="pending-title"
        className={
          card
            ? "text-xl font-semibold"
            : "text-[1.5rem] font-semibold leading-tight sm:text-[1.875rem]"
        }
      >
        Take back a deposit
      </h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        <Quanta value={account.pending} /> is waiting for the next checkpoint.
        Until then you can take it back in full.
        {!open &&
          " Taking it back is paused while the pool works through a checkpoint."}
      </p>
      <ul className="mt-5 divide-y divide-border border-y border-border">
        {poolStore.pendingDeposits.map((item) => (
          <li
            key={item.id.toString()}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <span>
              <span className="block font-medium">
                <Quanta value={item.amount} />
              </span>
              <span className="text-sm text-muted-foreground">
                Deposit{" "}
                <span className="font-numeric">{item.id.toString()}</span>
              </span>
            </span>
            <Button
              variant="outline"
              disabled={!open}
              onClick={() => void poolStore.cancelPending(item.id)}
            >
              Take it back
            </Button>
          </li>
        ))}
      </ul>
      <details className="fold mt-3">
        <summary className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-medium text-primary">
          A deposit is missing from this list
          <ChevronDown
            aria-hidden
            className="fold-mark h-4 w-4 transition-transform"
          />
        </summary>
        <div className="max-w-xl pb-2 pt-1">
          <label
            htmlFor="pending-id"
            className="block text-[0.9375rem] text-muted-foreground"
          >
            Enter its number. You find it as the deposit ID in the transaction
            you made (event DepositQueued).
          </label>
          <div className="mt-3 flex gap-3">
            <Input
              id="pending-id"
              className="min-w-0"
              inputMode="numeric"
              value={depositId}
              onChange={(event) => {
                setDepositId(event.target.value.replace(/[^0-9]/g, ""));
              }}
              placeholder="Deposit number"
            />
            <Button
              variant="outline"
              className="shrink-0"
              disabled={!open || !/^\d+$/.test(depositId)}
              onClick={() => void poolStore.cancelPending(BigInt(depositId))}
            >
              Take it back
            </Button>
          </div>
        </div>
      </details>
    </section>
  );
});

export const WithdrawalsPage = observer(() => {
  const { poolStore } = useStore();
  const { account, pool } = poolStore;
  if (!account)
    return (
      <div className="space-y-16 pb-24 sm:space-y-20">
        <div className="hero">
          <div className="shell page-enter grid items-center gap-x-16 gap-y-8 pb-16 pt-10 [grid-template-columns:minmax(0,1fr)] sm:pt-14 lg:pb-20 lg:[grid-template-columns:minmax(0,1fr)_minmax(0,1.05fr)]">
            <div>
              <h1 className="text-[2.125rem] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">
                {TITLE}
              </h1>
              <p className="mt-3 max-w-md text-[1.0625rem] leading-relaxed text-muted-foreground">
                Connect the wallet you deposited from to see your stake, your
                rewards and what is ready for you.
              </p>
              <Button
                className="mt-7"
                size="lg"
                disabled={
                  !poolStore.network.configured || poolStore.isConnecting
                }
                onClick={() => {
                  poolStore.connect();
                }}
              >
                {poolStore.isConnecting ? "Connecting…" : "Connect wallet"}
              </Button>
              <div className="mt-6 max-w-md empty:hidden">
                {!poolStore.network.configured && <PoolNotices />}
              </div>
            </div>
            <QueueScene className="mx-auto w-full max-w-xl" />
          </div>
        </div>
        <Explain />
      </div>
    );
  // Nothing to withdraw yet: the refund is what this wallet came for.
  const onlyWaiting =
    account.pending > 0n &&
    !account.hasPosition &&
    poolStore.withdrawals.length === 0;
  const claimFirst =
    !pool?.recovering &&
    (account.claimable > 0n || poolStore.withdrawals.length > 0);
  return (
    <div className="space-y-16 pb-24 sm:space-y-20">
      <div className="hero">
        <div className="shell page-enter pb-24 pt-8 sm:pt-10">
          <h1 className="text-[1.75rem] font-semibold leading-tight sm:text-[2rem]">
            {TITLE}
          </h1>
          <div className="mt-6 grid items-start gap-6 [grid-template-columns:minmax(0,1fr)] lg:[grid-template-columns:minmax(0,1.1fr)_minmax(0,1fr)]">
            {/* On a phone the claim comes first when there is one to make. */}
            <div className={cn("space-y-6", claimFirst && "max-lg:order-last")}>
              <RecoveryCard />
              {onlyWaiting ? (
                <PendingDeposits card />
              ) : (
                !pool?.recovering && pool?.poolStatus !== 2n && <RequestCard />
              )}
            </div>
            <ClaimPanel />
          </div>
        </div>
      </div>
      {!onlyWaiting && <PendingDeposits />}
      {!pool?.recovering && <Explain />}
    </div>
  );
});
