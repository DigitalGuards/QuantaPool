import { useState } from "react";
import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { Button } from "@/components/UI/Button";
import { AmountInput } from "@/components/AmountInput";
import { PoolNotices } from "@/components/PoolNotices";
import { Rows } from "@/components/Rows";
import { NATIVE_UNIT } from "@/config/networks";
import { useStore } from "@/stores/store";
import { AMOUNT_FORMAT_HINT, readTypedAmount } from "@/utils/amountInput";
import { formatAmount } from "@/utils/format";

export const StakeCard = observer(() => {
  const { poolStore } = useStore();
  const [amount, setAmount] = useState("");
  const account = poolStore.account,
    pool = poolStore.pool;
  const typed = readTypedAmount(amount);
  const parsed = typed.value;
  const error = typed.unreadable
    ? AMOUNT_FORMAT_HINT
    : parsed === null
      ? null
      : pool && parsed < pool.minDeposit
        ? `The smallest deposit is ${formatAmount(pool.minDeposit)} ${NATIVE_UNIT}`
        : account && parsed > account.qrlBalance
          ? `You have ${formatAmount(account.qrlBalance)} ${NATIVE_UNIT}`
          : poolStore.stakeableBalance !== null &&
              parsed > poolStore.stakeableBalance
            ? "Keep a little in your wallet for the network fee"
            : null;
  const ready = !!account && poolStore.normalOpen && parsed !== null && !error;

  return (
    <section
      aria-label="Deposit"
      className="surface-lift rounded-[24px] p-4 sm:p-6"
    >
      <AmountInput
        id="deposit-amount"
        label="You deposit"
        value={amount}
        onChange={setAmount}
        balance={poolStore.stakeableBalance}
        balanceLabel="Available"
        disabled={!!account && !poolStore.normalOpen}
        error={error}
      />
      <Rows
        className="mt-2 px-1"
        rows={[
          ["Joins the pool", "After the next checkpoint"],
          ["Fee", "10% of your rewards"],
        ]}
      />
      <div className="mb-4 mt-2 empty:mb-0">
        <PoolNotices />
      </div>
      {account ? (
        <Button
          className="w-full"
          size="lg"
          disabled={!ready}
          onClick={() => {
            if (ready)
              void poolStore.stake(typed.text).then((ok) => {
                if (ok) setAmount("");
              });
          }}
        >
          {ready ? `Deposit ${formatAmount(parsed)} ${NATIVE_UNIT}` : "Deposit"}
        </Button>
      ) : (
        <Button
          className="w-full"
          size="lg"
          disabled={!poolStore.network.configured || poolStore.isConnecting}
          onClick={() => {
            poolStore.connect();
          }}
        >
          {poolStore.isConnecting ? "Connecting…" : "Connect wallet"}
        </Button>
      )}
      <p className="mt-4 px-1 text-sm leading-relaxed text-muted-foreground">
        Rewards vary, and validator losses can reduce your deposit.{" "}
        <Link
          to="/#before-you-stake"
          className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-current"
        >
          Before you stake
        </Link>
      </p>
    </section>
  );
});
