import assert from "node:assert/strict";
import test from "node:test";
import {
  formatAmount,
  formatBasisPoints,
  formatHeld,
  shortenAddress,
  withoutRounding,
} from "./format.ts";

const Q128 = `Q11111111${"2".repeat(52)}33333333${"4".repeat(52)}55555555`;
const Q40 = `Q11111111${"2".repeat(8)}33333333${"4".repeat(8)}55555555`;

void test("QRL address fingerprints show first, middle, and final 8 hex characters", () => {
  assert.equal(shortenAddress(Q128), "Q11111111...33333333...55555555");
  assert.equal(shortenAddress(Q40), "Q11111111...33333333...55555555");
});

void test("QRL address fingerprints preserve checksum case", () => {
  const address = `QaBcDeF01${"2".repeat(52)}AbCdEf09${"4".repeat(52)}FfEeDdCc`;
  assert.equal(shortenAddress(address), "QaBcDeF01...AbCdEf09...FfEeDdCc");
});

void test("invalid, short, and unsupported-width values remain unchanged", () => {
  for (const address of [
    "",
    "not-an-address",
    "Q1234",
    `q${"1".repeat(128)}`,
    `Q${"1".repeat(127)}`,
    `Q${"1".repeat(129)}`,
  ]) {
    assert.equal(shortenAddress(address), address);
  }
});

void test("basis points format as exact percentages without floating-point conversion", () => {
  assert.equal(formatBasisPoints(1000n), "10%");
  assert.equal(formatBasisPoints(1250n), "12.5%");
  assert.equal(formatBasisPoints(100n), "1%");
  assert.equal(formatBasisPoints(1n), "0.01%");
  assert.equal(formatBasisPoints(0n), "0%");
});

void test("the contract rounding a deposit down is not shown as a loss", () => {
  const put = 2500_500000000000000000n;
  assert.equal(formatHeld(put - 1n), "2,500.5");
  // A wallet balance is a limit, so it never reads higher than it is.
  assert.equal(formatAmount(put - 1n), "2,500.4999");
  assert.equal(withoutRounding(put - 1n), put);
  // A real difference stays visible, and nothing else moves.
  assert.equal(formatHeld(put - 10n ** 14n), "2,500.4999");
  assert.equal(formatHeld(put - 1001n), "2,500.4999");
  assert.equal(withoutRounding(put - 1001n), put - 1001n);
  assert.equal(withoutRounding(put + 1n), put + 1n);
  assert.equal(withoutRounding(0n), 0n);
  assert.equal(formatHeld(0n), "0");
});
