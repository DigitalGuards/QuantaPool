import assert from "node:assert/strict";
import test from "node:test";
import { Web3 } from "@theqrl/web3";
import { nativeEventTopics, matchesNativeTopics } from "./nativeLogs.ts";
import { NativeQrlPoolABI } from "../abi/NativeQrlPool.ts";

// keccak256("DepositQueued(address,uint256,uint256)"), the bare hash of
// @theqrl/web3 1.x, and its 2.0.0 VM64 layout (high half, zeros below).
const hash =
  "0xff465791f48805b0254fc0e26cc605e27ef7706d8ee0cf018f8696f58db83679";
const legacySignature = hash + "00".repeat(32);
// keccak512 of the same text: the topic Hyperion 0.4.0 contracts emit on
// QRL v2.0 RC1 and the one @theqrl/web3 6 computes.
const signature =
  "0x96ef5dbc2d2654531532e4e2ea911ed82384df9bf16915a8c8e2d96008fe0c22" +
  "d3bff820aa46d9868812dc419106e9bbd45742f91d42df63055d37fc3cd72389";
const beneficiary = "Q" + "12".repeat(32) + "ab".repeat(32);

void test("native event filters retain complete 64-byte addresses and Keccak-512 signature topics", () => {
  const topics = nativeEventTopics(signature, beneficiary);
  assert.equal(topics[0], signature);
  assert.equal(topics[1], "0x" + "12".repeat(32) + "ab".repeat(32));
  assert.deepEqual(
    nativeEventTopics(
      signature.toUpperCase().replace(/^0X/, "0x"),
      beneficiary,
    ),
    topics,
  );
  assert(!matchesNativeTopics([hash, topics[1]], topics));
  assert(
    !matchesNativeTopics(
      ["0x" + "00".repeat(32) + hash.slice(2), topics[1]],
      topics,
    ),
  );
  assert(
    !matchesNativeTopics(
      [topics[0], "0x" + "34".repeat(32) + "ab".repeat(32)],
      topics,
    ),
  );
  assert(matchesNativeTopics([...topics, "0x" + "00".repeat(64)], topics));
});

void test("native ABI decoder reads the deployed DepositQueued word layout without narrowing topics", () => {
  const web3 = new Web3();
  const event = NativeQrlPoolABI.find(
    (item) => item.type === "event" && item.name === "DepositQueued",
  );
  assert(event);
  // @theqrl/web3 6 returns the Keccak-512 topic; 2.0.0 returned the
  // high-aligned Keccak-256 word and 1.x the bare hash, both refused below.
  assert.equal(
    web3.qrl.abi.encodeEventSignature("DepositQueued(address,uint256,uint256)"),
    signature,
  );
  assert.equal(
    web3.utils.keccak256("DepositQueued(address,uint256,uint256)"),
    hash,
  );
  const words = nativeEventTopics(signature, beneficiary);
  const data = "0x" + (20000n * 10n ** 18n).toString(16).padStart(128, "0");
  const decoded = web3.qrl.abi.decodeLog([...event.inputs], data, [
    words[1],
    "0x" + "0".repeat(127) + "7",
  ]);
  assert.equal(
    String(decoded.beneficiary).toLowerCase(),
    beneficiary.toLowerCase(),
  );
  assert.equal(decoded.id, 7n);
  assert.equal(decoded.amount, 20000n * 10n ** 18n);
});

void test("legacy-width and malformed native log filters reject before RPC", () => {
  assert.throws(() => nativeEventTopics(signature, "Q" + "11".repeat(20)));
  assert.throws(() =>
    nativeEventTopics(signature + "00", "Q" + "11".repeat(64)),
  );
  // The bare 32-byte hash that @theqrl/web3 1.x returned.
  assert.throws(() => nativeEventTopics(hash, beneficiary), {
    message: "Invalid native event filter",
  });
  // The high-aligned Keccak-256 word that @theqrl/web3 2.0.0 returned.
  assert.throws(() => nativeEventTopics(legacySignature, beneficiary), {
    message: "Invalid native event filter",
  });
  assert.throws(() =>
    nativeEventTopics("0X" + signature.slice(2), beneficiary),
  );
  assert(!matchesNativeTopics(null, []));
  assert(!matchesNativeTopics(["0x"], []));
});
