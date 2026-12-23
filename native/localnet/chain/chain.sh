#!/usr/bin/env bash
# Private QuantaPool lifecycle chain (chain id 3151917, loopback only, no peers).
#   chain.sh image     build the local fixture gqrl image from GO_QRL_SOURCE (go-qrl e5709759) + gqrl-rootsig.patch
#   chain.sh genesis   genesis with the throwaway premine of $QP_LOCALNET_STATE/chain/accounts.json
#   chain.sh up        start EL, beacon and the 64 genesis validators
#   chain.sh down      remove this folder's containers, keep the chain data
#   chain.sh pool-vc NAME   start a validator client for the pool key in chain/NAME
# Environment: QP_LOCALNET_STATE (state folder, 0700), QRYSM_SOURCE (Qrysm 4224177a checkout,
# for the canonical deposit bytecode), GO_QRL_SOURCE (for `image`), NET (default net).
# The beacon, validator and genesis-generator images are local builds of Qrysm 4224177a
# and genesis-generator 463406f (tags below). Nothing here can reach a public network.
set -eu
: "${QP_LOCALNET_STATE:?}"
S=$QP_LOCALNET_STATE
NET=${NET:-net}
C=$S/chain/$NET
HERE=$(cd "$(dirname "$0")" && pwd)
EL_IMAGE=qp-local/go-qrl:e5709759-rootsig
BEACON_IMAGE=${BEACON_IMAGE:-qrl512/qrysm-beacon:4224177a}
VC_IMAGE=${VC_IMAGE:-qrl512/qrysm-validator:4224177a}
GEN_IMAGE=${GEN_IMAGE:-qrl512/genesis-generator:463406f-q4224177a}
DEPOSIT_RUNTIME_SHA256=281ca3dc41bf5de17586716bfc92bf25fa7f86e20426939d16a395938d73d885
UGID="$(id -u):$(id -g)"
account() { python3 -c "import json,sys;print([a['address'] for a in json.load(open(sys.argv[1])) if a['name']==sys.argv[2]][0])" "$S/chain/accounts.json" "$1"; }

image() {
  : "${GO_QRL_SOURCE:?}"
  [ "$(git -C "$GO_QRL_SOURCE" rev-parse HEAD)" = "$(git -C "$GO_QRL_SOURCE" rev-parse e5709759)" ] || { echo "GO_QRL_SOURCE must be at e5709759"; exit 1; }
  git -C "$GO_QRL_SOURCE" diff --quiet || { echo "GO_QRL_SOURCE has local changes"; exit 1; }
  B=$S/build/gqrl-image; mkdir -p "$B/src" "$B/out"
  git -C "$GO_QRL_SOURCE" archive e5709759 | tar -x -C "$B/src"
  (cd "$B/src" && patch -p1 < "$HERE/gqrl-rootsig.patch")
  GO=golang:$(awk '/^go /{print $2; exit}' "$B/src/go.mod")-bookworm
  docker run --rm --cpus=4 --memory=6g --memory-swap=6g \
    -v qp-gomod:/go/pkg/mod -v qp-gobuild:/root/.cache/go-build -v "$B/src:/src:ro" -v "$B/out:/out" -w /src "$GO" \
    go build -p 4 -trimpath -buildvcs=false -o /out/gqrl ./cmd/gqrl
  printf 'FROM debian:bookworm-slim\nCOPY gqrl /usr/local/bin/gqrl\nENTRYPOINT ["gqrl"]\n' > "$B/out/Dockerfile"
  DOCKER_BUILDKIT=0 docker build -q -t $EL_IMAGE "$B/out"
  sha256sum "$B/out/gqrl" "$HERE/gqrl-rootsig.patch"
}

genesis() {
  : "${QRYSM_SOURCE:?}"
  refuse_other_chain
  [ -e "$C/gen/data/metadata/genesis.ssz" ] && { echo "genesis exists in $C"; exit 1; }
  mkdir -p "$C/gen/data"
  GT=$(( $(date +%s) + ${GENESIS_IN:-180} ))
  python3 "$HERE/genesis-values.py" "$S/chain/accounts.json" "$C/gen/values.env" "$GT"
  chmod 600 "$C/gen/values.env"
  run() { docker run --rm --network none --cpus=4 --memory=3g --memory-swap=3g --user "$UGID" -v "$C/gen/data:/data" \
    -v "$C/gen/values.env:/config/values.env:ro" "$GEN_IMAGE" "$@"; }
  run el > "$C/gen/gen-el.log" 2>&1
  python3 "$HERE/install-deposit-runtime.py" "$C/gen/data/metadata/genesis.json" "$QRYSM_SOURCE/contracts/deposit/bytecode.bin" $DEPOSIT_RUNTIME_SHA256
  run cl > "$C/gen/gen-cl.log" 2>&1
  M=$C/gen/data/metadata
  mkdir -p "$C/network-configs" "$C/jwt" "$C/validator-keys" "$C/data/el" "$C/data/cl"
  cp "$M/config.yaml" "$M/genesis.json" "$M/genesis.ssz" "$C/network-configs/"
  openssl rand -hex 32 | sed 's/^/0x/' | tr -d '\n' > "$C/jwt/jwtsecret"
  cp -r "$M/validator_keys" "$C/validator-keys/keys"; cp "$M/keystore_password.txt" "$C/validator-keys/password.txt"; chmod 700 "$C/validator-keys"
  docker run --rm --network none --user "$UGID" -v "$C/validator-keys:/vk" $VC_IMAGE accounts import --accept-terms-of-use \
    --wallet-dir=/vk/qrysm-wallet --keys-dir=/vk/keys --wallet-password-file=/vk/password.txt --account-password-file=/vk/password.txt > "$C/import.log" 2>&1
  RELAY=$(account relay)
  sed -e "s#@EL_IMAGE@#$EL_IMAGE#; s#@BEACON_IMAGE@#$BEACON_IMAGE#; s#@VC_IMAGE@#$VC_IMAGE#; s#@RELAY@#$RELAY#g" "$HERE/docker-compose.template.yml" > "$C/docker-compose.yml"
  python3 - "$S/network.json" "$C" "$GT" "$NET" <<'PY'
import json, sys
path, chain, genesis_time, net = sys.argv[1:]
json.dump({'name': 'QuantaPool private lifecycle chain', 'chainId': 3151917, 'rpc': 'http://127.0.0.1:38545',
  'beacon': 'http://127.0.0.1:33500', 'genesisTime': int(genesis_time), 'secondsPerSlot': 3, 'slotsPerEpoch': 8,
  'freshnessSlots': 768, 'recoverySlots': 8192, 'canonicalDepositAddress': 'Q' + '42' * 64, 'forkVersion': '0x10000038',
  'compose': f'chain/{net}/docker-compose.yml', 'config': f'chain/{net}/network-configs/config.yaml'}, open(path, 'w'), indent=1)
PY
  echo "genesis time $GT ($(date -d @"$GT" +%T))" | tee "$C/genesis-time.txt"
}

# One private chain per machine: the containers and loopback ports are fixed.
refuse_other_chain() {
  OWNER=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}' qplife-el 2>/dev/null || true)
  [ -z "$OWNER" ] || [ "$OWNER" = "$C" ] || { echo "a private chain from $OWNER is running; stop it first"; exit 1; }
}
up() { refuse_other_chain; docker compose -f "$C/docker-compose.yml" up -d; record_genesis; }
# Removes the containers of this state folder; the chain data stays in it.
down() { refuse_other_chain; docker ps -aq --filter "label=com.docker.compose.project.working_dir=$C" | xargs -r docker rm -f; }

# Binds every later transaction to this chain: block 0 as the client serves it.
record_genesis() {
  python3 - "$S/network.json" <<'PY'
import json, sys, time, urllib.request
path = sys.argv[1]
network = json.load(open(path))
body = json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': 'qrl_getBlockByNumber', 'params': ['0x0', False]}).encode()
for attempt in range(60):
    try:
        request = urllib.request.Request(network['rpc'], body, {'content-type': 'application/json'})
        found = json.load(urllib.request.urlopen(request, timeout=5))['result']['hash']
        break
    except (OSError, KeyError, TypeError, ValueError):
        time.sleep(2)
else:
    sys.exit('the execution client did not answer')
if network.setdefault('executionGenesisHash', found) != found:
    sys.exit(f'block 0 is {found}, network.json names another chain')
json.dump(network, open(path, 'w'), indent=1)
PY
}

pool_vc() {
  K=$S/chain/$1; [ -d "$K/qrysm-wallet" ] || docker run --rm --network none --user "$UGID" -v "$K:/vk" $VC_IMAGE accounts import --accept-terms-of-use \
    --wallet-dir=/vk/qrysm-wallet --keys-dir=/vk/keys --wallet-password-file=/vk/password.txt --account-password-file=/vk/password.txt > "$K/import.log" 2>&1
  OPERATOR=$(account operator)
  sed -e "s#@VC_IMAGE@#$VC_IMAGE#; s#@NAME@#$1#g; s#@OPERATOR@#$OPERATOR#" "$HERE/docker-compose.pool-vc.template.yml" > "$C/docker-compose.$1.yml"
  docker compose -f "$C/docker-compose.yml" -f "$C/docker-compose.$1.yml" up -d "vc-$1"
}

case "${1:-}" in
  image) image ;;
  genesis) genesis ;;
  up) up ;;
  down) down ;;
  pool-vc) pool_vc "${2:?key folder name}" ;;
  *) echo "usage: chain.sh image|genesis|up|down|pool-vc NAME"; exit 2 ;;
esac
