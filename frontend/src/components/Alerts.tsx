import { observer } from "mobx-react-lite";
import { TriangleAlert, X } from "lucide-react";
import { useStore } from "@/stores/store";

const Alert = observer(
  ({
    title,
    text,
    onDismiss,
  }: {
    title: string;
    text: string;
    onDismiss?: () => void;
  }) => {
    return (
      <div className="surface flex items-start gap-3 rounded-2xl p-4 text-sm">
        <TriangleAlert
          aria-hidden
          className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 text-destructive"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="break-words text-muted-foreground">{text}</p>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="-m-2 grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  },
);

/** Problems reaching the network or the wallet, under the header. */
export const Alerts = observer(() => {
  const { poolStore } = useStore();
  const { connectError } = poolStore;
  // Without a pool the pages say so themselves.
  const rpcError = poolStore.network.configured ? poolStore.rpcError : null;
  if (!rpcError && !connectError) return null;
  return (
    <div className="alerts" role="alert">
      <div className="shell space-y-3">
        {rpcError && (
          <Alert title="The pool could not be read" text={rpcError} />
        )}
        {connectError && (
          <Alert
            title="The wallet did not connect"
            text={connectError}
            onDismiss={() => {
              poolStore.dismissConnectError();
            }}
          />
        )}
      </div>
    </div>
  );
});
