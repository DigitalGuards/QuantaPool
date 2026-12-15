# Receipt-token dependency inventory

The repository-wide scan includes `stQRL`, `share price`, `exchange rate`, `sharesToQrl`, `qrlToShares`, `mint`, `burn`, `receipt token` and `liquid staking`, case-insensitively. It covers source and hidden configuration, excluding dependencies, generated builds, ignored local evidence, PDFs and lockfiles. Matches in vendored test interfaces and unrelated protocol terminology are classified below. The active package compiler selects only native contracts.

## Removed executable dependencies

The [complete removed-path record](RETIRED-FILES.json) covers the token contract, old pool and manager, Solidity mirrors, token-specific tests, legacy deploy/fund/recovery commands, token ABIs and old address configuration. No native import, runtime call or user flow needs those files. The unused Foundry `lib/forge-std` submodule and a stale `vendor/rocketpool` submodule entry were removed later, and the Solidity-era Slither report moved to `docs/legacy/`, so the repository holds no Solidity tooling. Internal nontransferable accounting units remain because they allocate rewards and losses efficiently.

## Refactored consumers

| Consumer | Native replacement |
|---|---|
| Contract compiler, package commands and CI | Compile current immutable native contracts; execute actual native-VM suites |
| Frontend state, actions, activity and ABI | On-chain native positions, future-cutoff requests, native claims and cash recovery |
| Frontend copy and social metadata | Pooled staking, variable returns, explicit proof and exit assumptions |
| Exporter, dashboards, alerts and provisioning inputs | Read-only native cash, reserves, finality and pool-accounting status |
| README and architecture | Fresh state, complete authenticated accounting, fixed native fee and privilege inventory |
| Ecosystem landing card and QuantaPool page | Native pooled staking in local qualification; prior token examples removed |

No legacy balance importer or migration contract exists. The RC1 port of 15 December 2026 removed the archived token designs, the prototype evidence, the old local network and lifecycle harnesses and the retired-testnet records from the tree; git history keeps them. Old on-chain state remains untouched.

## Residual textual matches at the scan

Rows for files removed by the RC1 port are dropped; the remaining rows keep their original line numbers.

These are file locations, not evidence of a runtime token dependency. Counts include all requested search terms, so generic `mint`/`burn` matches can occur in vendored interfaces or unrelated words.

| Path | Classification | Matching lines |
|---|---|---|
| `README.md` | Explicit removal statement, inventory or internal accounting terminology | 3 |
| `docs/QUANTAPOOL-FEE-SECURITY-REVIEW-2026-08-28.md` | Explicitly historical record | 13, 15, 24, 25, 45, 63, 65, 79, 91, 126, 164, 175, 176, 189, 192 |
| `docs/architecture.md` | Explicit removal statement, inventory or internal accounting terminology | 90 |
| `native/RETIRED-FILES.json` | Explicit removal statement, inventory or internal accounting terminology | 11, 14, 19, 29, 30, 33 |
| `native/proofs/go.mod` | Explicit removal statement, inventory or internal accounting terminology | 12 |
