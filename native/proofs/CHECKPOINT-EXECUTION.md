# Bounded native checkpoint execution

> Measurements in this file marked as local or live come from the September 2026 local network (32-byte hashes, Keccak-256 hashing, three-second slots), whose harness was removed with the RC1 port. They predate the port and indicate orders of magnitude only. RC1 figures need fresh measurement; current VM figures come from `npm test`.

`NativeCheckpointExecutor` is an optional immutable mechanical caller bound to one portfolio and its pool. It accepts up to three typed groups of block witnesses. Each group still passes through the portfolio's existing four-block bound, canonical header ancestry, complete native withdrawal and deposit lists, and checkpoint freshness checks. It holds no QRL and exposes no authority, generic call, recipient change, accounting setter or upgrade.

The final group can atomically append its proofs, finalize the complete portfolio, settle the pool, activate at most 32 eligible deposits, and process at most 32 FIFO requests when the pool reaches that stage. Settlement can refresh an unfinished stage while preserving its cutoff, bounds and phase. The helper checks the phase before each batch, including a stage already processing withdrawals. If any step fails, the complete transaction reverts. Larger queues remain available through the existing bounded permissionless functions. A fresh checkpoint is still required; the helper cannot extend its age limit.

The initial local attempt authenticated all 552 occupied blocks but its separate finalization transaction arrived at age 66 against a 64-slot limit. No snapshot was committed and the 42,000 QRL of pending user deposits stayed reserved. The helper removes the final confirmation and submission gap. A later live checkpoint committed the complete 1,184-block interval and activated the pending 42,000 QRL in its final transaction at age 62; measured costs and capacity limits are in `SCALE.md`. Three ordinary four-block groups measured 106,564 calldata bytes and approximately 4.60 million gas in the pinned QRVM; the final group with completion used approximately 4.70 million gas with the isolated staging fixture. Deposits and withdrawals can increase encoded block size, so callers must enforce the native signed-transaction and gas limits when choosing groups.

Qualification runs separately from the primary contract compiler output:

```sh
npm run test:proofs
node native/proofs/run-executor.js
node native/proofs/run-executor.js "$GATE_FIXTURE" "$CAPTURE_INPUTS"
```

The second command exercises the real pool, gate, native deposit contract and portfolio with synthetic finalized-state fixtures. The optional third command additionally replays captured native SSZ and trie witnesses through the portfolio and helper, using an explicitly synthetic checkpoint authority and an isolated staging fixture; RC1 witnesses for it need a capture tool for the RC1 formats, which the port removed with the old network's tools. It checks complete ancestry, rejected malformed groups, rollback on premature completion, exactly-once commitment, immutable destinations and zero helper assets. These commands submit no network transactions.

The executor's separate artifact directory and provenance manifest preserve the four core deployment artifacts. Keep enough capture and submission throughput to stay within freshness limits; successful component execution alone does not establish that operational margin.
