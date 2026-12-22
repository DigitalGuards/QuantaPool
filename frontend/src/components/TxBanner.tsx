import { observer } from "mobx-react-lite";
import { CheckCircle2, ExternalLink, Loader2, X, XCircle } from "lucide-react";
import { useStore } from "@/stores/store";
import { getExplorerTxUrl } from "@/config/networks";

/** Floating transaction status banner (pending / confirmed / failed). */
export const TxBanner = observer(() => {
  const { poolStore } = useStore();
  const { tx } = poolStore;

  if (tx.state === "idle") return null;

  return (
    <div
      className="surface-lift fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3.5 rounded-[20px] p-5 md:bottom-6"
      role="status"
    >
      {tx.state === "pending" && (
        <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
      )}
      {tx.state === "confirmed" && (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
      )}
      {tx.state === "failed" && (
        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
      )}

      <div className="min-w-0 flex-1 text-[0.9375rem]">
        <p className="font-semibold">
          {tx.label}
          {tx.state === "pending" && ", waiting for confirmation…"}
          {tx.state === "confirmed" && " confirmed"}
          {tx.state === "failed" && " failed"}
        </p>
        {tx.state === "pending" && !tx.txHash && (
          <p className="mt-0.5 text-muted-foreground">
            Confirm the transaction in your wallet.
          </p>
        )}
        {tx.error && (
          <p className="mt-0.5 break-words text-muted-foreground">{tx.error}</p>
        )}
        {tx.txHash && poolStore.network.explorer && (
          <a
            href={getExplorerTxUrl(tx.txHash)}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
          >
            View on explorer <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {tx.state !== "pending" && (
        <button
          type="button"
          onClick={() => {
            poolStore.clearTx();
          }}
          className="-m-2 grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
});
