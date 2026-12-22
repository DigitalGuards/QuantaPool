# QuantaPool

QuantaPool is a native-QRL pooled staking implementation. Users deposit and claim QRL directly through immutable contracts. Their principal, loss exposure, pending deposits, withdrawal requests and reserved rewards are recorded on chain. No transferable staking receipt token exists.

The native contracts, accounting model, proof tools and application checks are implemented and target the QRL v2.0 RC1 Testnet (Hyperion 0.4.0, Keccak-512, 64-byte hashes and roots, 512-bit words). Their bytecode runs in the pinned RC1 QRVM in every test. The contracts are not deployed yet: on RC1 the ML-DSA-87 precompile cannot verify Qrysm's 32-byte consensus signing roots, so the finality verifier and validator gate cannot authenticate consensus signatures until RC1 gains a verifier for 32-byte messages (proposed in [theQRL/go-qrl#146](https://github.com/theQRL/go-qrl/issues/146)). [Implementation evidence](native/IMPLEMENTATION.md) records the exact versions, checks and boundaries. Public launch remains subject to review of the trust anchor, committee assumptions, expiry policy, public exits, transaction-tip control and substantial proof cost described in the [architecture](docs/architecture.md).

The [final security review](native/FINAL-SECURITY-REVIEW.md) records the resolved findings, release-candidate checks and remaining launch gates.

The [deployment transparency template](native/DEPLOYMENT-TRANSPARENCY.md) defines the addresses, bytecode hashes, immutable roles and remaining operator powers that should be published for every public deployment.

![The Stake page in light and dark, with sample numbers](docs/ui/stake.jpg)

## Economic rules

- Native validators use the unchanged 40,000 QRL protocol amount. The immutable validator operator first risks its own 2,000 QRL preparation deposit; contracts authenticate the canonical pool recipient before atomically adopting that principal and releasing the 38,000 QRL pooled top-up.
- Internal nontransferable stake units allocate verified gains and losses. Deposits and withdrawal requests settle against a later authenticated checkpoint. No user iteration occurs on reward receipt or loss recognition.
- A global FIFO serves withdrawal and reward requests from available cash. Reserved claims are cash-backed and payable only to their original beneficiaries.
- The operator earns a fixed **10%** of eligible realized net consensus gains, with deterministic loss recovery and rounding. Principal, gifts and unclassified receipts are fee-exempt. The fee destination is immutable.
- Public signed exits are stored before pooled funding. Anyone can relay them under the supported native fork and eligibility rules. This also allows unwanted early exits.
- Expiry of verification or complete pool accounting permanently closes normal operation. Recovery preserves existing shares and pays actual present and later cash, with zero new fees.

Execution tips remain under validator-operator routing control in upstream QRL. Enforceable claims cover received authenticated assets. This implementation does not promise every proposer tip, a fixed return, guaranteed principal or a withdrawal deadline.

## Development

```sh
npm ci
npm run compile
npm test
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
```

Contracts are written in Hyperion only (`.hyp`, compiled with `hypc`). Earlier Solidity and token designs are removed; git history keeps them.

Compilation requires the Hyperion 0.4.0 release binary identified by SHA-256 in `config/hyperion-toolchain.json`. Put it on `PATH` as `hypc` or set `HYPERION_COMPILER` to its path. The executable tests build the pinned, unmodified go-qrl QRVM of RC1 (Go may download the pinned toolchain) and run the compiled bytecode with 64-byte addresses and 64-byte ABI words. [Ledger tests](native/testing/README.md) identify their synthetic economic inputs; [proof](native/proofs/README.md) and [finality](native/finality/README.md) suites record their own boundaries.

[Source pins](docs/QRL-UPSTREAM-BASELINE.md) list the RC1 revisions and protocol facts. [Implementation and validation](native/IMPLEMENTATION.md) records scope, invariants, privileges and current evidence.

## Networks

The contracts, the frontend and the monitoring exporter target the QRL v2.0 RC1 Testnet (chain 32382). The frontend uses `@theqrl/web3` 6 (64-byte hashes, Keccak-512 selectors and topics) and stays unconfigured until `VITE_NATIVE_POOL_ADDRESS` is set.

`npm run deploy:rc1 -- --dry-run --deployer Q...` reads RC1 through its public RPC, checks the chain, genesis hash and canonical deposit runtime, executes the whole graph's creation in the pinned QRVM to measure gas, and predicts every address. It never reads a seed or signs. `--send` deploys from `TESTNET_SEED` with a trusted beacon bootstrap file, and refuses while the signature gap above is open.

## Layout

| Path | Purpose |
|---|---|
| `native/contracts/` | Immutable finality verifier, portfolio proof verifier, validator gate and native pool |
| `native/testing/`, `native/accounting-model*` | Executable QRVM accounting checks and independent arithmetic model |
| `native/proofs/` | Native state, flow and signature fixtures, RC1 account proofs and proof tests |
| `native/finality/` | Sync-committee certificate suite |
| `scripts/deploy-rc1.js`, `config/rc1-deployment.json` | RC1 deployment (dry run and send) |
| `frontend/` | Native QRL deposits, positions, withdrawal requests and claims |
| `monitoring/` | Read-only native accounting and finality metrics |

Contracts and records of the removed networks (the old public testnet, chain 1337, and the local qualification networks) are gone from the tree with the RC1 port; git history keeps them. Their balances, validators, addresses and storage impose no migration requirement, and no old on-chain state is imported or modified.

License: GPL-3.0.
