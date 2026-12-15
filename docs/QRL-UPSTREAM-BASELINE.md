# QRL source baseline

QuantaPool targets unmodified QRL clients. `config/qrl-upstream-sources.json` pins the sources of the QRL v2.0 RC1 Testnet (chain 32382), their relevant fix ancestry, the QRVMC submodule revision and the network identity (execution genesis hash, genesis time, timing, canonical deposit address and runtime hash). Refresh these pins deliberately when upstream changes. A floating branch name or a published `latest` image does not identify the implementation tested.

| Source | Revision |
|---|---|
| go-qrl | `e57097591fdec52be683c37323c8daf36da1bfb3` |
| qrysm | `4224177a6c2df7015c1058e3c331c31b5bff81ab` |
| Hyperion | `52ac040998f45a9ddaf857d4898159b56de0bc93` (release 0.4.0) |
| qrvmone | `fb5e58703b0d4108485386cf74640681c6ae7e6c` |
| QRVMC, as pinned by qrvmone | `1447e14e5ff2c5eee17bf04e8948ca262d3694d6` |

The execution tests build the go-qrl QRVM from the pinned module version. The proof suites use the pinned Qrysm module for SSZ, domains, deposit data and ML-DSA-87 signing. The compiler is the published Hyperion 0.4.0 static binary identified by SHA-256 in `config/hyperion-toolchain.json`.

`scripts/check-qrl-upstream.js` checks clean clones of the four sources below one root against these revisions and against the protocol facts below. It performs no checkout, reset, patch or network deployment.

```sh
node scripts/check-qrl-upstream.js /path/to/source-root
node scripts/check-qrl-upstream.js /path/to/source-root --test
```

## Current protocol facts

- Addresses and QRVM words are 64 bytes. Bare `uint` in Hyperion 0.4.0 is `uint512`, and `msg.value` and account balances are `uint512`.
- Execution hashing is Keccak-512: function selectors, event topics, mapping slots, account and storage trie keys and trie node references. Block hashes and the state, transactions and receipts roots are 64 bytes.
- Beacon chain roots remain 32-byte SHA-256 SSZ roots. Execution payload roots carried in beacon state (parent hash, state root, receipts root, block hash, PREV_RANDAO) are 64-byte vectors and occupy two SSZ chunks.
- Deposit data includes a 64-byte `randao_commitment` with the 2,592-byte public key, 64-byte withdrawal recipient, amount and 4,627-byte signature. The canonical deposit contract at `Q` followed by 64 `0x42` bytes answers Keccak-512 selectors and checks the 64-byte commitment.
- A full validator has 40,000 QRL effective balance. The beacon contract enforces a 2,000 QRL minimum per deposit.
- 128 slots per epoch, 60 seconds per slot, a 128-position sync committee and eight epochs per committee period.
- Consensus messages are signed as 32-byte SSZ signing roots. The ML-DSA-87 precompile at address 3 verifies a 64-byte digest, so it cannot verify those signatures in any padding (`native/proofs/signature_rc1_test.go`). Until upstream closes this gap, no RC1 contract can authenticate sync-committee, deposit or exit signatures.
- A repeated public-key deposit increases the existing validator's balance and retains its original withdrawal recipient. Consensus withdrawals credit the execution account directly; the withdrawal tuple has no terminal flag.
- Voluntary exits require the validator's signature and at least 16 active epochs. The proposer chooses execution fee routing separately from the withdrawal recipient.

These facts come from the pinned `common/types.go`, `core/types/state_account.go`, `trie/`, `crypto/crypto.go`, `core/vm/contracts.go` and `params/protocol_params.go` in go-qrl, and `config/params/mainnet_config.go`, `contracts/deposit/deposit_contract.hyp`, `beacon-chain/core/signing/signing_root.go` and the execution payload SSZ definitions in Qrysm.
