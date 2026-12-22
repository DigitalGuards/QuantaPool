import { observer } from "mobx-react-lite";
import { LogOut } from "lucide-react";
import { Button } from "@/components/UI/Button";
import { useStore } from "@/stores/store";
import { getExplorerAddressUrl } from "@/config/networks";
import { shortenAddress } from "@/utils/format";

/** The header's wallet control: connect, or the connected account. */
export const ConnectButton = observer(() => {
  const { poolStore } = useStore();

  if (poolStore.account) {
    const { address } = poolStore.account;
    const [start, , end] = shortenAddress(address).split("...");
    return (
      <div className="flex items-center rounded-full bg-accent">
        <a
          href={getExplorerAddressUrl(address)}
          target="_blank"
          rel="noreferrer"
          title={address}
          aria-label={`View wallet ${address} on explorer`}
          className="inline-flex h-11 items-center whitespace-nowrap rounded-full pl-3.5 pr-0.5 font-data text-[0.8125rem] text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span>{start}</span>
          <span className="hidden sm:inline md:max-lg:hidden">...{end}</span>
        </a>
        <button
          type="button"
          disabled={poolStore.isDisconnecting}
          onClick={() => void poolStore.disconnect()}
          aria-label="Disconnect wallet"
          title="Disconnect wallet"
          className="grid h-11 w-10 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <Button
      className="h-12 rounded-full px-5 sm:px-6"
      disabled={!poolStore.network.configured || poolStore.isConnecting}
      onClick={() => {
        poolStore.connect();
      }}
    >
      {poolStore.isConnecting ? (
        "Connecting…"
      ) : (
        <span>
          Connect
          <span className="hidden sm:inline md:max-lg:hidden"> wallet</span>
        </span>
      )}
    </Button>
  );
});
