import { NavLink, Link } from "react-router";
import { ArrowUpFromLine, BookOpen, ChartPie, Droplet } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ConnectButton } from "@/components/ConnectButton";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV = [
  { to: "/", label: "Stake", icon: Droplet },
  { to: "/withdrawals", label: "Withdraw", icon: ArrowUpFromLine },
  { to: "/stats", label: "Pool", icon: ChartPie },
  { to: "/how-it-works", label: "How it works", icon: BookOpen },
] as const;

export function Header() {
  return (
    <header className="topbar">
      <div className="shell grid min-h-16 grid-cols-[1fr_auto] items-center gap-2 rounded-full sm:gap-4 md:grid-cols-[1fr_auto_1fr] pl-3.5 pr-2 sm:pl-5">
        <Link
          to="/"
          aria-label="QuantaPool home"
          className="flex justify-self-start rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <Logo compact />
        </Link>
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-5 md:flex lg:gap-8"
        >
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end className="nav-link">
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <ThemeToggle />
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}

/** Phones: the same four pages. Has to stay the last part of the page. */
export function TabBar() {
  return (
    <nav aria-label="Main navigation" className="tabbar md:hidden">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end className="tab-link">
          <Icon className="h-5 w-5" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
