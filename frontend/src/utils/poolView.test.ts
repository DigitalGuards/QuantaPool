import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasValidators,
  missingForValidator,
  poolParts,
  validatorProgress,
  wholeQuantaMissing,
} from "./poolView.ts";

const Q = 10n ** 18n;
const pool = (riskAssets: bigint, freeCash: bigint, pendingTotal: bigint) => ({
  riskAssets: riskAssets * Q,
  freeCash: freeCash * Q,
  pendingTotal: pendingTotal * Q,
});

/** The contract's own check, for a pool whose deposits were all admitted. */
function starts(riskAssets: bigint, freeCash: bigint): boolean {
  const buffer = ((riskAssets + 2_000n * Q) * 500n + 9_999n) / 10_000n;
  return freeCash >= 38_000n * Q + buffer;
}

void test("exactly 40,000 pooled falls just short of the first validator", () => {
  assert.equal(starts(40_000n * Q, 40_000n * Q), false);
  const missing = missingForValidator(pool(0n, 0n, 40_000n));
  assert.equal(missing / Q, 105n);
  const total = 40_000n * Q + missing;
  assert.equal(starts(total, total), true);
  assert.equal(starts(total - 2n, total - 2n), false);
});

void test("an empty pool needs the same total", () => {
  assert.equal(missingForValidator(pool(0n, 0n, 0n)) / Q, 40_105n);
  assert.equal(validatorProgress(pool(0n, 0n, 0n)), 0);
});

void test("the next validator counts the 5% of the first one", () => {
  const current = pool(44_000n, 4_000n, 0n);
  const missing = missingForValidator(current);
  assert.equal(
    starts(current.riskAssets + missing, current.freeCash + missing),
    true,
  );
  assert.equal(
    starts(current.riskAssets + missing - 2n, current.freeCash + missing - 2n),
    false,
  );
});

void test("progress is full when a validator can start", () => {
  assert.equal(validatorProgress(pool(0n, 0n, 41_000n)), 1);
  const half = validatorProgress(pool(20_000n, 20_000n, 0n));
  assert.ok(half > 0.49 && half < 0.5);
});

void test("the parts add up to everything the pool holds", () => {
  const parts = poolParts({
    ...pool(44_000n, 4_000n, 500n),
    claimReserve: 20n * Q,
    feeReserve: 3n * Q,
  });
  assert.equal(
    parts.reduce((sum, part) => sum + part.value, 0n),
    44_523n * Q,
  );
  assert.equal(parts[0]?.value, 40_000n * Q);
});

void test("depositing the number shown is enough", () => {
  const current = pool(0n, 0n, 40_000n);
  const shown = wholeQuantaMissing(current);
  assert.equal(shown, 106n);
  assert.equal(starts((40_000n + shown) * Q, (40_000n + shown) * Q), true);
});

void test("nothing is earned while all stake is still cash", () => {
  assert.equal(
    hasValidators({ riskAssets: 40_250n * Q, freeCash: 40_250n * Q }),
    false,
  );
  assert.equal(
    hasValidators({ riskAssets: 42_250n * Q, freeCash: 2_250n * Q }),
    true,
  );
});
