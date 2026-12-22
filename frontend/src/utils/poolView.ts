/**
 * What the pages show about the pool, worked out from its own numbers.
 * The validator rule is NativeQrlPool.adoptAndReleaseBootstrap: the operator
 * brings 2,000, the pool adds 38,000 and keeps 5% of everything as cash.
 */
const QUANTA = 10n ** 18n;
export const VALIDATOR_SIZE = 40_000n * QUANTA;
const TOP_UP = 38_000n * QUANTA;
const OPERATOR_PART = 2_000n * QUANTA;
const BUFFER_BPS = 500n;
const BPS = 10_000n;

export interface PoolNumbers {
  riskAssets: bigint;
  freeCash: bigint;
  pendingTotal: bigint;
}

function ceilDiv(value: bigint, by: bigint): bigint {
  return (value + by - 1n) / by;
}

/** Deposits still missing before the next validator can start. */
export function missingForValidator(pool: PoolNumbers): bigint {
  const staked = pool.riskAssets + pool.pendingTotal;
  const have = pool.freeCash + pool.pendingTotal;
  const need = TOP_UP + ceilDiv((staked + OPERATOR_PART) * BUFFER_BPS, BPS);
  if (have >= need) return 0n;
  // Every new deposit also raises the 5% that stays in the pool.
  return ceilDiv((need - have) * BPS, BPS - BUFFER_BPS);
}

/** The same in whole Quanta, rounded up so the number shown is enough. */
export function wholeQuantaMissing(pool: PoolNumbers): bigint {
  return ceilDiv(missingForValidator(pool), QUANTA);
}

/** How far the pool is on the way to its next validator, 0 to 1. */
export function validatorProgress(pool: PoolNumbers): number {
  const have = pool.freeCash + pool.pendingTotal;
  const missing = missingForValidator(pool);
  if (missing === 0n) return 1;
  return Number((have * 10_000n) / (have + missing)) / 10_000;
}

export interface PoolPart {
  key: "validators" | "cash" | "waiting" | "reserved";
  label: string;
  help: string;
  value: bigint;
}

/** Where the pool's Quanta is. The parts add up to everything it holds. */
export function poolParts(
  pool: PoolNumbers & { claimReserve: bigint; feeReserve: bigint },
): PoolPart[] {
  const working =
    pool.riskAssets > pool.freeCash ? pool.riskAssets - pool.freeCash : 0n;
  return [
    {
      key: "validators",
      label: "With validators",
      help: "Staked, earns once started",
      value: working,
    },
    {
      key: "waiting",
      label: "New deposits",
      help: "Join at the next checkpoint",
      value: pool.pendingTotal,
    },
    {
      key: "cash",
      label: "Ready in the pool",
      help: "Pays withdrawals, then the next validator",
      value: pool.freeCash,
    },
    {
      key: "reserved",
      label: "Set aside to be claimed",
      help: "Belongs to people who withdrew, and the earned fee",
      value: pool.claimReserve + pool.feeReserve,
    },
  ];
}

/** Whether any stake is out with a validator; without one nothing is earned. */
export function hasValidators(
  pool: Pick<PoolNumbers, "riskAssets" | "freeCash">,
): boolean {
  return pool.riskAssets > pool.freeCash;
}

/** Whether a wallet has anything in the pool, in any state. */
export function holdsSomething(account: {
  hasPosition: boolean;
  pending: bigint;
  claimable: bigint;
  recoveryClaimable: bigint;
  recoveryClaimed: bigint;
}): boolean {
  return (
    account.hasPosition ||
    account.pending > 0n ||
    account.claimable > 0n ||
    account.recoveryClaimable > 0n ||
    account.recoveryClaimed > 0n
  );
}
