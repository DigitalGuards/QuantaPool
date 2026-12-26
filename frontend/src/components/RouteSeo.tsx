import { useEffect } from "react";
import { useLocation } from "react-router";

const CANONICAL_ORIGIN = "https://quantapool.com";

const DEFAULT_META = {
  title: "QuantaPool | Pooled Staking for QRL",
  description:
    "Stake any amount of Quanta and share a QRL validator with others. Rewards and losses are shared by stake, and payouts go to your own wallet.",
};
const ROUTE_META: Record<string, { title: string; description: string }> = {
  "/": DEFAULT_META,
  "/withdrawals": {
    title: "Withdraw and Claim | QuantaPool",
    description:
      "Take out your stake or rewards, claim what is ready and take back a deposit that has not joined yet.",
  },
  "/stats": {
    title: "The Pool in Numbers | QuantaPool",
    description:
      "What the pool holds, where it is, the last checkpoint and the fee.",
  },
  "/how-it-works": {
    title: "How It Works | QuantaPool",
    description:
      "How deposits fund QRL validators, how rewards and losses are shared, and how you get your Quanta back.",
  },
  "/legal": {
    title: "Project Status and Legal Notice | QuantaPool",
    description:
      "Development status, protocol risks, trust assumptions and project information.",
  },
};

/**
 * Keeps document.title, meta description, canonical, and og:url in sync with
 * the active route. The canonical always points at quantapool.com, so the
 * quantapool.io mirror (same build, same host) self-identifies as a duplicate.
 */
export function RouteSeo() {
  const { pathname, hash, key } = useLocation();

  // The key is new on every tap, also on the link of the page itself.
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView({ behavior: "smooth" });
    else window.scrollTo(0, 0);
  }, [pathname, hash, key]);

  useEffect(() => {
    const meta = ROUTE_META[pathname] ?? DEFAULT_META;
    const canonicalPath = pathname in ROUTE_META ? pathname : "/";
    const canonicalUrl =
      canonicalPath === "/"
        ? `${CANONICAL_ORIGIN}/`
        : `${CANONICAL_ORIGIN}${canonicalPath}`;

    document.title = meta.title;

    const setMeta = (selector: string, attr: string, value: string) => {
      const el = document.head.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };

    setMeta('meta[name="description"]', "content", meta.description);
    setMeta('link[rel="canonical"]', "href", canonicalUrl);
    setMeta('meta[property="og:url"]', "content", canonicalUrl);
    setMeta('meta[property="og:title"]', "content", meta.title);
    setMeta('meta[property="og:description"]', "content", meta.description);
    setMeta('meta[name="twitter:title"]', "content", meta.title);
    setMeta('meta[name="twitter:description"]', "content", meta.description);
  }, [pathname]);

  return null;
}
