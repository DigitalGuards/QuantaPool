# Private-chain lifecycle run

These scripts run the whole QuantaPool staking lifecycle on a private, fast QRL chain with real clients: the unmodified contracts, Qrysm `4224177a` beacon and validator clients, and go-qrl `e5709759` with one local fixture patch (below). Stakers deposit, the pool admits them, a 40,000 Quanta validator is funded through the immutable gate, the validator attests and earns, rewards reach every staker through authenticated portfolio checkpoints, requests are served in FIFO order, the validator exits through its stored public exit and its balance returns to the pool. `report.js` reconciles every account to the base unit from chain state only.

Nothing here can reach a public network. The chain id is 3151917, every endpoint is on `127.0.0.1`, the clients run without discovery or peers, and `lib.js` refuses to start when the chain id is 32382 or an endpoint is not loopback. All keys are throwaway keys made for one chain and kept in the state folder.

## Command

```sh
QP_LOCALNET_STATE=/path/to/state \
QRYSM_SOURCE=/path/to/qrysm-4224177a \
GO_QRL_SOURCE=/path/to/go-qrl-e5709759 \
native/localnet/run.sh
```

The state folder holds accounts, chain data, logs, the transaction journal (`run/transactions.jsonl`) and every checkpoint summary (`run/checkpoints.jsonl`). A rerun continues where a crash stopped it, and no transaction runs twice: every signed transaction is kept in `run/sent/` from before it is sent until it is confirmed, `settle.js` sends the same bytes again after a restart, and a confirmed one marks its step in `run/steps/`. A checkpoint that was half done is finished from its progress on chain before a new one starts. Complete phases are marked in `run/phases/`. Contracts must be compiled first with the pinned compiler (`npm run compile`); the runner builds its Go helper itself. The beacon, validator and genesis-generator images are local builds of Qrysm `4224177a` and genesis-generator `463406f`; `chain/chain.sh` names their tags.

Single steps:

| Script | Does |
| --- | --- |
| `chain/chain.sh image\|genesis\|up\|down\|pool-vc NAME` | fixture gqrl image, genesis with the throwaway premine, clients, removal of the containers (chain data stays), a validator client for one pool key |
| `deploy.js` | the five-contract graph in the order of `scripts/deploy-rc1.js`, bootstrapped from the private chain's finalized state |
| `prepare.js [KEY]` | new validator key and the operator's 2,000 Quanta preparation through the gate |
| `finality-keeper.js` | sync-committee certificates (86 of 128 seats) for every new finalized slot |
| `checkpoint.js [--admit] [--hold]` | one complete portfolio checkpoint and ledger settlement; `--admit` then funds the prepared validator |
| `pool.js` | user actions: deposit, cancel, withdraw, rewards, claim, claim-fees, status |
| `gate.js request-exit` | marks the next funded validator for exit |
| `relay-exit.js INDEX` | submits the stored public exit to the beacon node, without any key |
| `settle.js` | follows up the transactions that were in the air when a run stopped |
| `wait.js` | waits for a slot, finality or validator state |
| `report.js` | reconciliation table from chain state only |

## Distance from RC1

| Setting | This chain | RC1 |
| --- | --- | --- |
| Slot | 3 s | 60 s |
| Epoch | 8 slots | 128 slots |
| Execution voting period | 64 epochs, 512 slots | 4 epochs, 512 slots |
| Execution follow distance | 16 blocks | 512 blocks |
| Sync committee period | 8 epochs, 64 slots | 8 epochs, 1,024 slots |
| Shard committee period | 16 epochs, 128 slots | 16 epochs, 2,048 slots |
| Withdrawability delay | 16 epochs, 128 slots | 16 epochs, 2,048 slots |
| Validators at genesis | 64 | Foundation set |
| Contract freshness and recovery windows | 768 and 8,192 slots | 768 and 8,192 slots |

The voting period in slots must equal the compiled 512, so it is the same length in slots as RC1. Contracts, constructor values other than the clock and the client sources are the RC1 ones.

## The fixture patch

`chain/gqrl-rootsig.patch` changes precompile `0x03` in the local gqrl image only (tag `qp-local/go-qrl:e5709759-rootsig`, never pushed). Qrysm signs 32-byte signing roots; the contracts pass the root followed by 32 zero bytes. The patched precompile verifies such a 64-byte digest over the 32-byte root, exactly as `consensusRootMLDSA87` in `native/testing/execution/main.go`, and keeps every other input on the unmodified code path. Before the run it was checked with one genuine Qrysm exit signature (accepted) and the same signature with one byte changed (rejected). Every Qrysm signature the contracts verify in this run (deposits, exits, sync-committee votes) goes through this patch.

## Run of 22 and 23 December 2026

Twelve stakers brought 40,250 Quanta (A 10,000, B 5,000 and ten between 100 and 3,900, s10 in two deposits), and the operator prepared 2,000. A deposit of 500 Quanta was cancelled and refunded. Validator 64 was funded through the gate, activated and attested with its own client. The first checkpoint after activation proved 12.31 Quanta of consensus income, shared by every staker in proportion. A late depositor of 5,000 Quanta and a single wallet of 40,000 Quanta were then admitted at the proved value less one base unit, so neither received earlier income. The single wallet's deposit, together with the free cash of the other stakers, funded a second validator (65) with the operator's second preparation. A deposit of 40,000 alone is not enough, because 5% has to stay in the pool as cash. A partial withdrawal of 1,000 and a rewards-only claim were paid. Three full exits were requested against 15,310 Quanta of free cash, so the third (3,903 Quanta) headed the queue unpaid, and the 100 Quanta request behind it had nothing to claim. The gate marked validator 64 for exit, its stored public exit was relayed without any key, and its whole balance came back by native withdrawals. Every queued request was then served, everyone except the single wallet and the picture accounts exited and claimed, and the fee account claimed 5.095546196777087484 Quanta.

`report.js` at block 2130 reconciles every account exactly to the base unit (genesis balance, less value sent and gas, plus claims, refunds, fees and execution tips). The pool cash plus validator balances and the top-up in flight equal the ledger exactly. Consensus income of 84.186714903 Quanta equals net rewards plus fees within two base units of share rounding.

The phases from `rewards` onwards ran from `run.sh` with `RUN_UNTIL` stops. The earlier phases ran by hand with the same scripts, in the order `run.sh` now encodes. Every failure came from the harness and none from a contract. The first chain stalled after its beacon node was restarted, so the run moved to a fresh chain. The finality keeper first sent its transactions concurrently and lost a nonce race, so it now sends them in order. One early checkpoint started 18 seconds after a deposit and left that deposit pending, so checkpoints now wait until verified finality covers the newest transaction. One admission ran out of a fixed gas limit and reverted with nothing moved. One checkpoint started before finality had moved past the previous snapshot, and the runner's fallback then sent a withdrawal request, which was cancelled before any settlement. The runner now stops when an admission fails.

A second run on 23 December did the whole life cycle with `run.sh` alone, from an empty folder to the last claim in 1 hour and 43 minutes. The process was killed six times on purpose: at two deposits, at the start and in the middle of a checkpoint, after the admission of a validator and in the middle of the withdrawal queue. Each time the next start continued, no transaction ran twice and none reverted. The report at block 1994 is exact for every account again: the validator brought 77.059717425 Quanta of income, which equals net rewards plus fees within two base units, and the fee account claimed 4.697139371074675734.

Starting balances in the report come from the genesis file the execution client was initialised with, because the node keeps recent states only. Everything else in the report is read from the chain.

Only one private chain runs per machine: its containers and loopback ports are fixed, and `chain.sh` refuses `genesis` and `up` while a chain from another state folder runs.
