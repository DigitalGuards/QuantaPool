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

The state folder holds accounts, chain data, logs, the transaction journal (`run/transactions.jsonl`) and every checkpoint summary (`run/checkpoints.jsonl`). The runner marks each finished phase in `run/phases/`, so a rerun continues after the last finished phase. Contracts must be compiled first with the pinned compiler (`npm run compile`). The beacon, validator and genesis-generator images are local builds of Qrysm `4224177a` and genesis-generator `463406f`; `chain/chain.sh` names their tags.

Single steps:

| Script | Does |
| --- | --- |
| `chain/chain.sh image\|genesis\|up\|pool-vc NAME` | fixture gqrl image, genesis with the throwaway premine, clients, a validator client for one pool key |
| `deploy.js` | the five-contract graph in the order of `scripts/deploy-rc1.js`, bootstrapped from the private chain's finalized state |
| `prepare.js [KEY]` | new validator key and the operator's 2,000 Quanta preparation through the gate |
| `finality-keeper.js` | sync-committee certificates (86 of 128 seats) for every new finalized slot |
| `checkpoint.js [--admit] [--hold]` | one complete portfolio checkpoint and ledger settlement; `--admit` then funds the prepared validator |
| `pool.js` | user actions: deposit, cancel, withdraw, rewards, claim, claim-fees, status |
| `gate.js request-exit` | marks the next funded validator for exit |
| `relay-exit.js INDEX` | submits the stored public exit to the beacon node, without any key |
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
