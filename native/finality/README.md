# Native finality regression evidence

Run `npm run compile && npm run test:finality` from the QuantaPool cell with the compiler in `config/hyperion-toolchain.json`. The default `npm test` includes this suite. The runner builds the unmodified go-qrl execution VM pinned in `config/qrl-upstream-sources.json` (the QRL v2.0 RC1 Testnet) and checks compiled source hashes before execution.

## Fixture

`native/proofs/finality_fixture_test.go` generates the certificates at run time with Qrysm 4224177a's own beacon state, SSZ, sync-committee domain and ML-DSA-87 signing code. The beacon states and the 24 keys are synthetic and discarded after the run; the layout is RC1's: 128-slot epochs, 1,024-slot committee periods, 128 committee seats and the generalized indices 54, 55 and 105. Nothing in the fixture comes from a network.

The suite executes 155 steps with 35 expected reverts: malformed initial anchoring, altered finalized roots, wrong committee proofs, wrong fork, invalid signatures, duplicate seats with atomic rollback, 85 versus 86 positions, replay, historical catch-up, deadline renewal only with fresh state, and irreversible expiry even when an old proposal has all signatures. Three certificates cover committee periods 10, 11 and 12, so the verifier crosses two committee transitions.

## RC1 signature gap

Qrysm signs 32-byte SSZ signing roots. The RC1 ML-DSA-87 precompile at address 3 accepts only a 64-byte digest, so it rejects every genuine consensus signature in every padding (`native/proofs/signature_rc1_test.go`). The main plan therefore sets `consensusRootSignatures`, which makes the test VM verify a digest whose last 32 bytes are zero over its first 32 bytes; the report records the emulation. A second plan (`finality-rc1-gap`) runs the unmodified RC1 precompile and shows a genuine committee vote rejected and no certificate able to finalize.

The verifier cannot authenticate RC1 finality until upstream closes this gap, either by a precompile that verifies 32-byte roots or by consensus messages signed as 64-byte digests. Deployment waits for that.

## Measured execution cost

Each certificate uses 719,020 calldata bytes across 11 transactions. The fixture draws fresh keys on every run, so gas varies slightly between runs. One measured run used 29,703,242 VM gas for the first certificate and 23,399,010 and 23,396,346 for the next two; its largest transaction used 6,388,256 gas. The batches deliberately split the 85th and 86th positions. Totals include native intrinsic calldata accounting and exclude the signed transaction envelope.

That run's uncached-key premium of 256,642 gas gives a conservative 45,467,558 VM-gas projection for 86 uncached keys. This is an extrapolation. Signature count and certificate size depend on committee positions; proof work for owned validators and every intervening occupied header grows with portfolio size and checkpoint interval. See [checkpoint batching measurements](../proofs/CHECKPOINT-EXECUTION.md).

The fixture uses RC1 timing: 60-second slots, 128-slot epochs, 768-slot freshness and an 8,192-slot recovery window. Production windows, committee risk, occupied-slot support and gas funding need separate qualification.
