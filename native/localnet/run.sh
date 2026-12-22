#!/usr/bin/env bash
# One command for the whole private-chain lifecycle, in the order of the
# 22 Dec 2026 run. Each phase leaves a marker in run/phases, so a rerun
# after a crash continues where it stopped.
#   QP_LOCALNET_STATE=... QRYSM_SOURCE=... GO_QRL_SOURCE=... native/localnet/run.sh
set -eu
: "${QP_LOCALNET_STATE:?state folder (0700)}"
HERE=$(cd "$(dirname "$0")" && pwd)
cd "$HERE/../.."
S=$QP_LOCALNET_STATE
mkdir -p "$S/chain" "$S/run/phases" "$S/logs"; chmod 700 "$S" "$S/chain"
N="node native/localnet"
phase() { [ -e "$S/run/phases/$1" ] && return 1; echo "== $1 $(date +%T)"; return 0; }
# RUN_UNTIL=PHASE stops after that phase, so a run can be driven step by step.
done_() { date '+%F %T %Z' > "$S/run/phases/$1"; [ "${RUN_UNTIL:-}" = "$1" ] && { echo "stopped after $1"; exit 0; }; return 0; }
pool() { $N/pool.js "$@"; }
cp_() { flock "$S/run/checkpoint.lock" $N/checkpoint.js "$@"; }
js() { node -e "const L=require('./native/localnet/lib');$1"; }

if phase accounts; then
  [ -e "$S/chain/accounts.json" ] || $N/make-accounts.js "$S/chain/accounts.json" actor keeper operator fee A B s01 s02 s03 s04 s05 s06 s07 s08 s09 s10 L X late ui1 ui2 ui3 ui4 ui5 ui6 relay
  done_ accounts; fi
if phase chain; then
  docker image inspect qp-local/go-qrl:e5709759-rootsig > /dev/null 2>&1 || native/localnet/chain/chain.sh image
  native/localnet/chain/chain.sh genesis
  native/localnet/chain/chain.sh up
  done_ chain; fi
if phase deploy; then
  $N/wait.js finalized-slot 16
  $N/deploy.js
  $N/prepare.js validator
  done_ deploy; fi
# The finality keeper runs for the whole lifecycle and keeps the chain usable after it.
if ! pgrep -u "$(id -u)" -f "native/localnet/finality-keeper.js" > /dev/null; then
  nohup $N/finality-keeper.js >> "$S/logs/keeper.log" 2>&1 < /dev/null &
fi
if phase deposits; then
  # 40,000 Quanta exactly cannot fund a validator (5% buffer); s10's last 250 lifts it to 40,250.
  for p in A:10000 B:5000 s01:3900 s02:3650 s03:3400 s04:3100 s05:2850 s06:2600 s07:2250 s08:1800 s09:1350 s10:100 X:500; do
    pool deposit "${p%%:*}" "${p##*:}"; done
  pool cancel X "$(js "L.contract('NativeQrlPool').methods.pendingCount().call().then(n=>console.log(String(Number(n)-1)))")"
  pool deposit s10 250
  $N/prepare.js validator2
  for p in ui1:3000 ui2:3000 ui3:1000; do pool deposit "${p%%:*}" "${p##*:}"; done
  native/localnet/chain/chain.sh pool-vc validator
  native/localnet/chain/chain.sh pool-vc validator2
  done_ deposits; fi
if phase admit1; then
  $N/wait.js validator validator pending finalized
  $N/wait.js finalized-slot "$(( $(js "L.contract('NativeFinalityVerifier').methods.finalizedSlot().call().then(v=>console.log(String(v)))") + 16 ))"
  cp_ --hold --admit --label admit1
  $N/checkpoint.js --resume
  done_ admit1; fi
if phase rewards; then
  $N/wait.js validator validator active
  IDX=$(js "console.log(L.read(L.runDir+'/validator-public-exit.json').index)")
  ACT=$(js "L.beacon('/qrl/v1/beacon/states/head/validators/$IDX').then(v=>console.log(v.data.validator.activation_epoch))")
  $N/wait.js slot "$(( (ACT + 4) * 8 ))"
  until cp_ --label rewards && pool expect-reward A; do $N/wait.js slot "$(( $(js "L.headSlot().then(console.log)") + 64 ))"; done
  pool status > "$S/run/status-rewards.json"
  done_ rewards; fi
if phase late; then
  pool deposit late 5000
  pool deposit L 40000
  cp_ --label late
  pool expect-late late 5000
  pool expect-late L 40000
  done_ late; fi
if phase admit2; then
  # L's 40,000 with the free cash left funds a second validator when the buffer allows.
  cp_ --hold --admit --key validator2 --label admit2 || true
  $N/checkpoint.js --resume
  if [ "$(pool funded)" -lt 2 ]; then
    pool note "validator 2 not funded; L leaves so the FIFO scenario keeps its size"
    pool withdraw L
    cp_ --label L-leaves
    pool claim-all L
  fi
  done_ admit2; fi
if phase requests; then
  pool withdraw s03 1000
  pool expect-reward s05
  pool rewards s05
  cp_ --label partial
  pool claim-all s03 s05
  pool block-queue s07 100 A B s01 s02 s04 s06
  pool withdraw ui2 100
  cp_ --label blocked
  pool expect-blocked s07
  $N/gate.js request-exit
  done_ requests; fi
if phase exit1; then
  IDX=$(js "console.log(L.read(L.runDir+'/validator-public-exit.json').index)")
  ACT=$(js "L.beacon('/qrl/v1/beacon/states/head/validators/$IDX').then(v=>console.log(v.data.validator.activation_epoch))")
  $N/wait.js slot "$(( (ACT + 16) * 8 ))"
  until $N/relay-exit.js "$IDX"; do sleep 24; done
  $N/wait.js validator validator withdrawal_done
  $N/wait.js finalized-slot "$(( $(js "L.beacon('/qrl/v1/beacon/headers/head').then(h=>console.log(h.data.header.message.slot))") + 8 ))"
  pool withdraw ui3 500
  cp_ --label returned
  done_ exit1; fi
if phase drain; then
  ALL="A B s01 s02 s03 s04 s05 s06 s07 s08 s09 s10 late operator"
  pool claim-all $ALL ui2
  pool exit-all $ALL
  cp_ --label drain
  pool claim-all $ALL
  pool claim-fees fee
  done_ drain; fi
if phase ui-states; then
  # Left for the web app: ui1 active with rewards, ui3 claimable, ui4 pending until the next checkpoint.
  pool deposit ui4 1000
  done_ ui-states; fi
$N/report.js
