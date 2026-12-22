import type { ReactNode } from "react";
import { Link } from "react-router";
import { Logo } from "@/components/Logo";
import { useStore } from "@/stores/store";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-9 items-center text-muted-foreground hover:text-foreground"
    >
      {children}
    </a>
  );
}

export function Footer() {
  const { poolStore } = useStore();

  return (
    <footer className="mt-auto border-t border-border bg-card pb-20 md:pb-0">
      <div className="shell flex flex-col gap-8 py-10 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted-foreground">
            Pooled staking for QRL. Made by DigitalGuards.
          </p>
        </div>
        <nav
          aria-label="More"
          className="grid grid-cols-2 gap-x-10 gap-y-1 text-[0.9375rem] sm:flex sm:flex-wrap"
        >
          <Out href="https://qrlwallet.com">MyQRLWallet</Out>
          <Out href="https://quantaswap.io">QuantaSwap</Out>
          {poolStore.network.explorer && (
            <Out href={poolStore.network.explorer}>Explorer</Out>
          )}
          <Out href="https://myqrlwallet.com">All apps</Out>
          <Out href="https://github.com/DigitalGuards/QuantaPool">GitHub</Out>
          <Link
            to="/legal"
            className="inline-flex min-h-9 items-center text-muted-foreground hover:text-foreground"
          >
            Legal
          </Link>
        </nav>
      </div>
    </footer>
  );
}
