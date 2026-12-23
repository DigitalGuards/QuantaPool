// Command localnet exports live witnesses from a private QuantaPool test
// chain's beacon REST API and prepares its one disposable validator key. All
// proofs are rebuilt and checked with the pinned Qrysm SSZ code; the beacon
// node is only a data source.
//
//	localnet key       -dir D
//	localnet deposits  -dir D -recipient Q... -config config.yaml
//	localnet exit      -dir D -index N -gvr 0x.. -config config.yaml
//	localnet bootstrap -beacon URL -config config.yaml [-slot finalized]
//	localnet update    -beacon URL -config config.yaml -slot S
//	localnet state     -beacon URL -config config.yaml -slot S -indices 64,65
//	localnet flow      -beacon URL -config config.yaml -from A -to B
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	proofs "github.com/DigitalGuards/QuantaPool/native/proofs"
	"github.com/theQRL/go-qrl/common"
	"github.com/theQRL/qrysm/beacon-chain/core/signing"
	statenative "github.com/theQRL/qrysm/beacon-chain/state/state-native"
	"github.com/theQRL/qrysm/cmd/staking-deposit-cli/stakingdeposit/keyhandling"
	fieldparams "github.com/theQRL/qrysm/config/fieldparams"
	"github.com/theQRL/qrysm/config/params"
	"github.com/theQRL/qrysm/consensus-types/primitives"
	"github.com/theQRL/qrysm/contracts/deposit"
	"github.com/theQRL/qrysm/crypto/ml_dsa_87"
	"github.com/theQRL/qrysm/crypto/randao"
	pb "github.com/theQRL/qrysm/proto/qrysm/v1alpha1"
)

var (
	must    = proofs.Must
	require = proofs.Require
	beacon  string
)

func unhex(v string) []byte {
	b, err := hex.DecodeString(strings.TrimPrefix(v, "0x"))
	must(err)
	return b
}
func get(path, accept string) ([]byte, bool) {
	req, err := http.NewRequest("GET", beacon+path, nil)
	must(err)
	req.Header.Set("Accept", accept)
	resp, err := http.DefaultClient.Do(req)
	must(err)
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	must(err)
	if resp.StatusCode == 404 {
		return nil, false
	}
	require(resp.StatusCode == 200, fmt.Sprintf("GET %s: %d %s", path, resp.StatusCode, string(body[:min(len(body), 200)])))
	return body, true
}

type restHeader struct {
	Slot          string `json:"slot"`
	ProposerIndex string `json:"proposer_index"`
	ParentRoot    string `json:"parent_root"`
	StateRoot     string `json:"state_root"`
	BodyRoot      string `json:"body_root"`
}

func (h restHeader) proto() *pb.BeaconBlockHeader {
	s, _ := strconv.ParseUint(h.Slot, 10, 64)
	p, _ := strconv.ParseUint(h.ProposerIndex, 10, 64)
	return &pb.BeaconBlockHeader{Slot: primitives.Slot(s), ProposerIndex: primitives.ValidatorIndex(p),
		ParentRoot: unhex(h.ParentRoot), StateRoot: unhex(h.StateRoot), BodyRoot: unhex(h.BodyRoot)}
}

// header returns the canonical header at id (slot or root) and whether it exists.
func header(id string) (restHeader, bool) {
	raw, ok := get("/qrl/v1/beacon/headers/"+id, "application/json")
	if !ok {
		return restHeader{}, false
	}
	var r struct {
		Data struct {
			Root      string `json:"root"`
			Canonical bool   `json:"canonical"`
			Header    struct {
				Message restHeader `json:"message"`
			} `json:"header"`
		} `json:"data"`
	}
	must(json.Unmarshal(raw, &r))
	h := r.Data.Header.Message
	require(proofs.Hex(proofs.Root(h.proto())) == r.Data.Root, "header root mismatch")
	return h, true
}
func state(slot string) *statenative.BeaconState {
	raw, ok := get("/qrl/v1/debug/beacon/states/"+slot, "application/octet-stream")
	require(ok, "state unavailable at "+slot)
	p := new(pb.BeaconStateZond)
	must(p.UnmarshalSSZ(raw))
	s, err := statenative.InitializeFromProtoZond(p)
	must(err)
	return s.(*statenative.BeaconState)
}
func block(slot uint64) (*pb.BeaconBlockZond, bool) {
	raw, ok := get(fmt.Sprintf("/qrl/v1/beacon/blocks/%d", slot), "application/octet-stream")
	if !ok {
		return nil, false
	}
	b := new(pb.SignedBeaconBlockZond)
	must(b.UnmarshalSSZ(raw))
	return b.Block, true
}
func stateRootOf(s *statenative.BeaconState) []byte {
	r, err := s.HashTreeRoot(context.Background())
	must(err)
	return r[:]
}
func fields(s *statenative.BeaconState) [][]byte {
	f, err := statenative.ComputeFieldRootsWithHasher(context.Background(), s)
	must(err)
	root, _ := proofs.Tree(f, 5, 0)
	require(bytes.Equal(root, stateRootOf(s)), "native state field roots mismatch")
	return f
}

type committeeProof struct {
	Root   string   `json:"root"`
	Branch []string `json:"branch"`
}

func committeeLeaves(c *pb.SyncCommittee) [][]byte {
	leaves := make([][]byte, len(c.Pubkeys))
	for i, k := range c.Pubkeys {
		leaves[i] = proofs.Vector(k)
	}
	return leaves
}
func committee(s *statenative.BeaconState, next bool) committeeProof {
	f := fields(s)
	c, err := s.CurrentSyncCommittee()
	index := uint64(22)
	if next {
		c, err = s.NextSyncCommittee()
		index = 23
	}
	must(err)
	root, _ := proofs.Tree(committeeLeaves(c), 7, 0)
	require(bytes.Equal(root, proofs.Root(c)) && bytes.Equal(root, f[index]), "committee root mismatch")
	_, branch := proofs.Tree(f, 5, index)
	return committeeProof{proofs.Hex(root), proofs.HexList(branch)}
}

func out(v any) {
	enc := json.NewEncoder(os.Stdout)
	must(enc.Encode(v))
}

func loadConfig(path string) {
	require(path != "", "-config required")
	cfg, err := params.UnmarshalConfigFile(path, nil)
	must(err)
	params.OverrideBeaconConfig(cfg)
}

type vote struct {
	Seat          int      `json:"seat"`
	PublicKeyRoot string   `json:"publicKeyRoot"`
	PublicKey     string   `json:"publicKey"`
	Signature     string   `json:"signature"`
	Branch        []string `json:"branch"`
}

func update(slot uint64) map[string]any {
	cfg := params.BeaconConfig()
	periodSlots := uint64(cfg.SlotsPerEpoch) * uint64(cfg.EpochsPerSyncCommitteePeriod)
	attested, ok := header(fmt.Sprint(slot))
	require(ok && attested.Slot == fmt.Sprint(slot), "attested slot empty")
	signatureBlock, ok := block(slot + 1)
	require(ok, "signature slot empty")
	attestedRoot := proofs.Root(attested.proto())
	require(bytes.Equal(signatureBlock.ParentRoot, attestedRoot), "signature block does not follow attested header")
	attestedState := state(fmt.Sprint(slot))
	require(bytes.Equal(stateRootOf(attestedState), unhex(attested.StateRoot)), "attested state root mismatch")
	checkpoint := attestedState.FinalizedCheckpoint()
	finalized, ok := header(proofs.Hex(checkpoint.Root))
	require(ok, "finalized header unavailable")
	finalizedSlot, _ := strconv.ParseUint(finalized.Slot, 10, 64)
	require(finalizedSlot == uint64(checkpoint.Epoch)*uint64(cfg.SlotsPerEpoch), "finalized checkpoint is not an occupied epoch boundary")
	require(finalizedSlot/periodSlots == (slot+1)/periodSlots, "finalized period differs from signature period")
	af := fields(attestedState)
	_, cpBranch := proofs.Tree(af, 5, 20)
	finalityBranch := append([][]byte{proofs.Uint(uint64(checkpoint.Epoch))}, cpBranch...)
	finalizedState := state(finalized.Slot)
	require(bytes.Equal(stateRootOf(finalizedState), unhex(finalized.StateRoot)), "finalized state root mismatch")
	next := committee(finalizedState, true)
	signatureState := state(fmt.Sprint(slot + 1))
	current, err := signatureState.CurrentSyncCommittee()
	must(err)
	leaves := committeeLeaves(current)
	committeeRoot, _ := proofs.Tree(leaves, 7, 0)
	domain, err := signing.Domain(signatureState.Fork(), primitives.Epoch(slot/uint64(cfg.SlotsPerEpoch)), cfg.DomainSyncCommittee, signatureState.GenesisValidatorsRoot())
	must(err)
	signingRoot, err := (&pb.SigningData{ObjectRoot: attestedRoot, Domain: domain}).HashTreeRoot()
	must(err)
	agg := signatureBlock.Body.SyncAggregate
	votes := []vote{}
	n := 0
	for seat := 0; seat < len(current.Pubkeys); seat++ {
		if agg.SyncCommitteeBits[seat/8]&(1<<uint(seat%8)) == 0 {
			continue
		}
		sig := agg.SyncCommitteeSignatures[n]
		n++
		key, err := ml_dsa_87.PublicKeyFromBytes(current.Pubkeys[seat])
		must(err)
		s, err := ml_dsa_87.SignatureFromBytes(sig)
		must(err)
		require(s.Verify(key, signingRoot[:]), "native sync signature does not verify")
		_, branch := proofs.Tree(leaves, 7, uint64(seat))
		votes = append(votes, vote{seat, proofs.Hex(leaves[seat]), proofs.Hex(current.Pubkeys[seat]), proofs.Hex(sig), proofs.HexList(branch)})
	}
	require(n == len(agg.SyncCommitteeSignatures), "signature count differs from participation bits")
	return map[string]any{"attestedHeader": attested, "finalizedHeader": finalized, "finalityBranch": proofs.HexList(finalityBranch),
		"finalizedNextCommittee": next, "votes": votes, "signatureSlot": fmt.Sprint(slot + 1),
		"signaturePeriod": fmt.Sprint((slot + 1) / periodSlots), "signatureCommitteeRoot": proofs.Hex(committeeRoot),
		"attestedRoot": proofs.Hex(attestedRoot), "finalizedRoot": proofs.Hex(proofs.Root(finalized.proto())),
		"signingRoot": proofs.Hex(signingRoot[:]), "participants": len(votes)}
}

type keyFile struct {
	Seed string `json:"seed"`
}

func readKey(dir string) ml_dsa_87.MLDSA87Key {
	raw, err := os.ReadFile(filepath.Join(dir, "seed.json"))
	must(err)
	var k keyFile
	must(json.Unmarshal(raw, &k))
	key, err := ml_dsa_87.SecretKeyFromSeed(unhex(k.Seed))
	must(err)
	return key
}

func main() {
	require(len(os.Args) > 1, "subcommand required")
	f := flag.NewFlagSet(os.Args[1], flag.ExitOnError)
	dir := f.String("dir", "", "")
	recipient := f.String("recipient", "", "")
	config := f.String("config", "", "")
	gvr := f.String("gvr", "", "")
	index := f.Uint64("index", 0, "")
	slot := f.String("slot", "finalized", "")
	indices := f.String("indices", "", "")
	from := f.Uint64("from", 0, "")
	to := f.Uint64("to", 0, "")
	f.StringVar(&beacon, "beacon", "http://127.0.0.1:33500", "")
	must(f.Parse(os.Args[2:]))
	switch os.Args[1] {
	case "key":
		must(os.Mkdir(*dir, 0700))
		key, err := ml_dsa_87.RandKey()
		must(err)
		seed := key.Marshal()
		require(len(seed) == fieldparams.MLDSA87SeedLength, "seed length")
		raw, _ := json.Marshal(keyFile{proofs.Hex(seed)})
		must(os.WriteFile(filepath.Join(*dir, "seed.json"), raw, 0600))
		pw := make([]byte, 24)
		_, err = rand.Read(pw)
		must(err)
		password := hex.EncodeToString(pw)
		must(os.WriteFile(filepath.Join(*dir, "password.txt"), []byte(password), 0600))
		var s [fieldparams.MLDSA87SeedLength]uint8
		copy(s[:], seed)
		ks, err := keyhandling.Encrypt(s, password, "m/12381/238/0/0", true, nil, nil)
		must(err)
		must(os.Mkdir(filepath.Join(*dir, "keys"), 0700))
		must(ks.Save(filepath.Join(*dir, "keys", "keystore-pool-validator.json")))
		out(map[string]string{"publicKey": proofs.Hex(key.PublicKey().Marshal())})
	case "deposits":
		loadConfig(*config)
		key := readKey(*dir)
		pool, err := common.NewAddressFromString(*recipient)
		must(err)
		fork := params.BeaconConfig().GenesisForkVersion
		commitment := randao.Commitment(key.Marshal(), randao.DefaultLayers)
		domain, err := signing.ComputeDomain(params.BeaconConfig().DomainDeposit, fork, nil)
		must(err)
		result := map[string]any{}
		for name, amount := range map[string]uint64{"bootstrap": 2000_000_000_000, "topup": 38000_000_000_000} {
			d, _, err := deposit.DepositInputWithRandaoCommitment(key, pool, amount, fork, commitment)
			must(err)
			must(deposit.VerifyDepositSignature(d, domain))
			result[name] = map[string]string{"publicKey": proofs.Hex(d.PublicKey), "randaoCommitment": proofs.Hex(d.RandaoCommitment),
				"signature": proofs.Hex(d.Signature), "dataRoot": proofs.Hex(proofs.Root(d))}
		}
		result["forkVersion"] = proofs.Hex(fork)
		out(result)
	case "exit":
		loadConfig(*config)
		key := readKey(*dir)
		domain, err := signing.ComputeDomain(params.BeaconConfig().DomainVoluntaryExit, params.BeaconConfig().GenesisForkVersion, unhex(*gvr))
		must(err)
		exit := &pb.VoluntaryExit{Epoch: 0, ValidatorIndex: primitives.ValidatorIndex(*index)}
		root, err := signing.ComputeSigningRoot(exit, domain)
		must(err)
		sig, err := key.Sign(root[:])
		must(err)
		must(signing.VerifySigningRoot(exit, key.PublicKey().Marshal(), sig.Marshal(), domain))
		out(map[string]string{"index": fmt.Sprint(*index), "epoch": "0", "signature": proofs.Hex(sig.Marshal()), "signingRoot": proofs.Hex(root[:])})
	case "bootstrap":
		loadConfig(*config)
		h, ok := header(*slot)
		require(ok, "bootstrap header unavailable")
		s := state(h.Slot)
		require(bytes.Equal(stateRootOf(s), unhex(h.StateRoot)), "bootstrap state root mismatch")
		out(map[string]any{"bootstrapHeader": h, "bootstrapCurrentCommittee": committee(s, false), "bootstrapNextCommittee": committee(s, true),
			"genesisValidatorsRoot": proofs.Hex(s.GenesisValidatorsRoot()), "forkVersion": proofs.Hex(s.Fork().CurrentVersion)})
	case "update":
		loadConfig(*config)
		n, err := strconv.ParseUint(*slot, 10, 64)
		must(err)
		out(update(n))
	case "state":
		loadConfig(*config)
		h, ok := header(*slot)
		require(ok, "state header unavailable")
		s := state(h.Slot)
		require(bytes.Equal(stateRootOf(s), unhex(h.StateRoot)), "state root mismatch")
		list := []uint64{}
		for _, v := range strings.Split(*indices, ",") {
			if v == "" {
				continue
			}
			n, err := strconv.ParseUint(v, 10, 64)
			must(err)
			list = append(list, n)
		}
		w := proofs.State(s, list)
		out(map[string]any{"header": h, "headerRoot": proofs.Hex(proofs.Root(h.proto())), "witness": w})
	case "flow":
		loadConfig(*config)
		blocks := []proofs.BlockWitness{}
		for n := *from; n <= *to; n++ {
			b, ok := block(n)
			if !ok {
				continue
			}
			w := proofs.Flow(b)
			require(proofs.CheckedFlowRoot(w) == proofs.Hex(proofs.Root(b)), "flow witness root mismatch")
			blocks = append(blocks, w)
		}
		out(blocks)
	default:
		panic("unknown subcommand")
	}
}
