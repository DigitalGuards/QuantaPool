import { useEffect } from "react";
import { observer } from "mobx-react-lite";
import { ChevronRight, X } from "lucide-react";
import { useStore } from "@/stores/store";

/**
 * EIP-6963 wallet picker. Lists the QRL-capable wallets the store discovered
 * and hands a click back to the store to run the right connect path.
 *
 * MyQRLWallet announces once per transport (browser extension and connect
 * relay), so the store folds the pair into a single row. Clicking that row
 * uses the extension when it is installed, and the "Use phone or desktop app"
 * button under it always starts relay pairing.
 */
export const WalletPickerModal = observer(() => {
  const { poolStore } = useStore();
  const open = poolStore.walletPickerOpen;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") poolStore.closeWalletPicker();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open, poolStore]);
  if (!open) return null;
  const wallets = poolStore.discoveredWallets;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto [grid-template-columns:minmax(0,1fr)] bg-[hsl(222_50%_8%/0.55)] p-4"
      onClick={() => {
        poolStore.closeWalletPicker();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        className="surface-lift w-full max-w-[26rem] rounded-[24px] p-6 sm:p-7"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="picker-title" className="text-xl font-semibold">
              Connect a wallet
            </h2>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
              {wallets.length === 0
                ? "No QRL wallet found in this browser."
                : "Your stake will belong to the wallet you pick."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              poolStore.closeWalletPicker();
            }}
            aria-label="Close"
            className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-[1.125rem] w-[1.125rem]" />
          </button>
        </div>
        <div className="mt-5 space-y-3">
          {wallets.length === 0 ? (
            <p className="rounded-2xl bg-accent p-4 text-[0.9375rem] leading-relaxed">
              Install a QRL browser extension, or use MyQRLWallet on your phone
              or computer.
            </p>
          ) : (
            wallets.map((w) => {
              // The merged MyQRLWallet row offers relay pairing as a second,
              // separately focusable button when the extension holds the
              // primary click.
              const relayUuid =
                w.kind === "myqrlwallet" ? w.secondaryUuid : null;
              const relayLabel =
                w.kind === "myqrlwallet" ? w.secondaryLabel : null;
              return (
                <div
                  key={w.uuid}
                  className="overflow-hidden rounded-2xl border border-border"
                >
                  <button
                    type="button"
                    onClick={() => void poolStore.connectWallet(w.uuid)}
                    className="flex w-full cursor-pointer items-center gap-4 p-4 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    {w.icon ? (
                      <img
                        src={w.icon}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-xl"
                      />
                    ) : (
                      <span className="h-11 w-11 shrink-0 rounded-xl bg-muted" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{w.name}</span>
                      <span className="truncate text-sm text-muted-foreground">
                        {w.kind === "myqrlwallet" ? w.primaryLabel : w.rdns}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="h-5 w-5 shrink-0 text-muted-foreground"
                    />
                  </button>
                  {relayUuid && relayLabel ? (
                    <button
                      type="button"
                      onClick={() => void poolStore.connectWallet(relayUuid)}
                      aria-label={`${relayLabel} to connect ${w.name}`}
                      className="flex min-h-12 w-full cursor-pointer items-center border-t border-border px-4 text-left text-[0.9375rem] font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      {relayLabel}
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
});
