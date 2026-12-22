import { isQrlAddress } from "../utils/qrlAddress";
import { readChainId } from "../utils/nativePosition";

export type NetworkId = "TEST_NET" | "MAIN_NET";
export interface NetworkConfig {
  id: NetworkId;
  name: string;
  shortName: string;
  rpcUrl: string;
  chainId: bigint | null;
  explorer: string;
  deploymentBlock: bigint;
  contracts: { nativePool: string };
  configured: boolean;
}

/**
 * The QRL v2.0 RC1 Testnet, the only public QRL 2.0 network: chain 32382
 * (0x7e7e), 64-byte block and transaction hashes. Its RPC is the wallet
 * proxy route, which answers the QuantaPool origins. No pool address is
 * provided: a build without VITE_NATIVE_POOL_ADDRESS stays unconfigured and
 * cannot send.
 */
export const RC1_TESTNET = {
  rpcUrl: "https://qrlwallet.com/api/qrl-rpc/rc1",
  chainId: "32382",
  name: "QRL v2.0 RC1 Testnet",
  shortName: "RC1 Testnet",
} as const;

const env = import.meta.env;
const rpcUrl = env.VITE_RPC_URL || RC1_TESTNET.rpcUrl;
const nativePool = env.VITE_NATIVE_POOL_ADDRESS || "";
let chainId: bigint | null = null;
try {
  chainId = readChainId(env.VITE_CHAIN_ID || RC1_TESTNET.chainId);
} catch {
  /* Unconfigured builds cannot send. */
}
function httpUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
const explorer = httpUrl(env.VITE_EXPLORER_URL || "")
  ? (env.VITE_EXPLORER_URL || "").replace(/\/$/, "")
  : "";
export const ACTIVE_NETWORK: NetworkConfig = {
  id: env.VITE_NETWORK === "MAIN_NET" ? "MAIN_NET" : "TEST_NET",
  name: env.VITE_NETWORK_NAME || RC1_TESTNET.name,
  shortName: env.VITE_NETWORK_LABEL || RC1_TESTNET.shortName,
  rpcUrl,
  chainId,
  explorer,
  deploymentBlock: /^\d+$/.test(env.VITE_DEPLOYMENT_BLOCK || "")
    ? BigInt(env.VITE_DEPLOYMENT_BLOCK || "0")
    : 0n,
  contracts: { nativePool },
  configured: httpUrl(rpcUrl) && chainId !== null && isQrlAddress(nativePool),
};
export const getExplorerTxUrl = (hash: string): string | undefined =>
  explorer ? `${explorer}/tx/${encodeURIComponent(hash)}` : undefined;
export const getExplorerAddressUrl = (address: string): string | undefined =>
  explorer ? `${explorer}/address/${encodeURIComponent(address)}` : undefined;
/** Amounts are in Quanta; QRL is the name of the network. */
export const NATIVE_UNIT = "Quanta";
