package proofs

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"testing"

	"github.com/theQRL/qrysm/beacon-chain/core/signing"
	statenative "github.com/theQRL/qrysm/beacon-chain/state/state-native"
	"github.com/theQRL/qrysm/config/params"
	"github.com/theQRL/qrysm/consensus-types/primitives"
	"github.com/theQRL/qrysm/crypto/ml_dsa_87"
	"github.com/theQRL/qrysm/crypto/ml_dsa_87/common"
	pb "github.com/theQRL/qrysm/proto/qrysm/v1alpha1"
	"github.com/theQRL/qrysm/testing/util"
)

// RC1 consensus timing: 128-slot epochs and 8-epoch sync-committee periods.
const (
	finalitySlotsPerEpoch = 128
	finalityPeriodSlots   = 8 * finalitySlotsPerEpoch
	finalitySeats         = 128
	finalityDistinctKeys  = 24
)

type finalityHeader struct {
	Slot          string `json:"slot"`
	ProposerIndex string `json:"proposer_index"`
	ParentRoot    string `json:"parent_root"`
	StateRoot     string `json:"state_root"`
	BodyRoot      string `json:"body_root"`
}

type committeeProof struct {
	Root   string   `json:"root"`
	Branch []string `json:"branch"`
}

type finalityVote struct {
	Seat      int      `json:"seat"`
	Key       int      `json:"key"`
	Signature int      `json:"signature"`
	Branch    []string `json:"branch"`
}

type finalityUpdate struct {
	AttestedHeader         finalityHeader `json:"attestedHeader"`
	FinalizedHeader        finalityHeader `json:"finalizedHeader"`
	FinalityBranch         []string       `json:"finalityBranch"`
	FinalizedNextCommittee committeeProof `json:"finalizedNextCommittee"`
	Votes                  []finalityVote `json:"votes"`
	Signatures             []string       `json:"signatures"`
	AttestedRoot           string         `json:"attestedRoot"`
	FinalizedRoot          string         `json:"finalizedRoot"`
	SignatureSlot          string         `json:"signatureSlot"`
	SignatureCommitteeRoot string         `json:"signatureCommitteeRoot"`
	SignaturePeriod        string         `json:"signaturePeriod"`
}

type finalityCommittee struct {
	keys  []common.SecretKey
	seats []int
	proto *pb.SyncCommittee
	root  []byte
}

func newFinalityCommittee(keys []common.SecretKey, offset int) finalityCommittee {
	c := finalityCommittee{keys: keys, seats: make([]int, finalitySeats), proto: &pb.SyncCommittee{}}
	leaves := make([][]byte, finalitySeats)
	for seat := range finalitySeats {
		// Rotating reuse: a key fills several seats, as small networks do.
		c.seats[seat] = (seat + offset) % len(keys)
		key := keys[c.seats[seat]].PublicKey().Marshal()
		c.proto.Pubkeys = append(c.proto.Pubkeys, key)
		leaves[seat] = Vector(key)
	}
	c.root, _ = Tree(leaves, 7, 0)
	Require(bytes.Equal(c.root, Root(c.proto)), "committee root differs from native SSZ")
	return c
}

func (c finalityCommittee) branch(seat int) []string {
	leaves := make([][]byte, finalitySeats)
	for i, key := range c.proto.Pubkeys {
		leaves[i] = Vector(key)
	}
	_, branch := Tree(leaves, 7, uint64(seat))
	return HexList(branch)
}

func finalityState(slot uint64, current, next finalityCommittee, finalized *pb.Checkpoint) (*statenative.BeaconState, []byte, [][]byte) {
	s, err := util.NewBeaconStateZond()
	Must(err)
	Must(s.SetSlot(primitives.Slot(slot)))
	Must(s.SetCurrentSyncCommittee(current.proto))
	Must(s.SetNextSyncCommittee(next.proto))
	if finalized != nil {
		Must(s.SetFinalizedCheckpoint(finalized))
	}
	state := s.(*statenative.BeaconState)
	root, err := state.HashTreeRoot(context.Background())
	Must(err)
	fields, err := statenative.ComputeFieldRootsWithHasher(context.Background(), state)
	Must(err)
	computed, _ := Tree(fields, 5, 0)
	Require(bytes.Equal(computed, root[:]), "state field roots differ from native root")
	return state, root[:], fields
}

func finalityHeaderOf(slot uint64, stateRoot []byte, tag byte) (*pb.BeaconBlockHeader, finalityHeader) {
	h := &pb.BeaconBlockHeader{Slot: primitives.Slot(slot), ProposerIndex: primitives.ValidatorIndex(slot % 512),
		ParentRoot: bytes.Repeat([]byte{tag}, 32), StateRoot: stateRoot, BodyRoot: bytes.Repeat([]byte{tag ^ 0xff}, 32)}
	return h, finalityHeader{fmt.Sprint(slot), fmt.Sprint(uint64(h.ProposerIndex)), Hex(h.ParentRoot), Hex(stateRoot), Hex(h.BodyRoot)}
}

// TestFinalityFixture builds sync-committee certificates in the RC1 layout
// with Qrysm 4224177a's own state, SSZ, domain and ML-DSA-87 signing code.
// The beacon states and keys are synthetic; the signatures are genuine Qrysm
// signatures over 32-byte signing roots. RC1's precompile cannot verify them
// (TestRC1PrecompileCannotVerifyConsensusSignatures); the finality VM plan
// therefore runs the labelled consensus-root emulation.
func TestFinalityFixture(t *testing.T) {
	keys := make([]common.SecretKey, finalityDistinctKeys)
	publicKeys := make([]map[string]string, finalityDistinctKeys)
	for i := range keys {
		key, err := ml_dsa_87.RandKey()
		Must(err)
		keys[i] = key
		public := key.PublicKey().Marshal()
		publicKeys[i] = map[string]string{"root": Hex(Vector(public)), "publicKey": Hex(public)}
	}
	committees := map[uint64]finalityCommittee{}
	for period := uint64(10); period <= 13; period++ {
		committees[period] = newFinalityCommittee(keys, int(period)*5)
	}
	fork := []byte{0x52, 0x43, 0x31, 0x01}
	genesis := bytes.Repeat([]byte{0x7e}, 32)
	domain, err := signing.ComputeDomain(params.BeaconConfig().DomainSyncCommittee, fork, genesis)
	Must(err)

	bootstrapSlot := uint64(10 * finalityPeriodSlots)
	_, bootstrapRoot, bootstrapFields := finalityState(bootstrapSlot, committees[10], committees[11], nil)
	_, bootstrap := finalityHeaderOf(bootstrapSlot, bootstrapRoot, 0x10)
	_, currentBranch := Tree(bootstrapFields, 5, 22)
	_, nextBranch := Tree(bootstrapFields, 5, 23)

	updates := []finalityUpdate{}
	for _, spec := range []struct{ finalized, attested uint64 }{
		{bootstrapSlot + 2*finalitySlotsPerEpoch, bootstrapSlot + 4*finalitySlotsPerEpoch + 5},
		{11*finalityPeriodSlots + finalitySlotsPerEpoch, 11*finalityPeriodSlots + 3*finalitySlotsPerEpoch + 3},
		{12*finalityPeriodSlots + finalitySlotsPerEpoch, 12*finalityPeriodSlots + 3*finalitySlotsPerEpoch + 3},
	} {
		period := spec.finalized / finalityPeriodSlots
		Require((spec.attested+1)/finalityPeriodSlots == period, "fixture update crosses a period")
		_, finalizedStateRoot, finalizedFields := finalityState(spec.finalized, committees[period], committees[period+1], nil)
		finalizedHeader, finalized := finalityHeaderOf(spec.finalized, finalizedStateRoot, byte(0x20+period))
		finalizedRoot := Root(finalizedHeader)
		checkpoint := &pb.Checkpoint{Epoch: primitives.Epoch(spec.finalized / finalitySlotsPerEpoch), Root: finalizedRoot}
		_, attestedStateRoot, attestedFields := finalityState(spec.attested, committees[period], committees[period+1], checkpoint)
		attestedHeader, attested := finalityHeaderOf(spec.attested, attestedStateRoot, byte(0x40+period))
		_, checkpointBranch := Tree(attestedFields, 5, 20)
		finalityBranch := append([][]byte{Uint(uint64(checkpoint.Epoch))}, checkpointBranch...)
		_, finalizedNextBranch := Tree(finalizedFields, 5, 23)

		signingRoot, err := signing.ComputeSigningRoot(attestedHeader, domain)
		Must(err)
		committee := committees[period]
		signatures := []string{}
		byKey := map[int]int{}
		votes := []finalityVote{}
		for seat := 0; seat < 86; seat++ {
			key := committee.seats[seat]
			index, ok := byKey[key]
			if !ok {
				signed, err := keys[key].Sign(signingRoot[:])
				Must(err)
				Require(signed.Verify(keys[key].PublicKey(), signingRoot[:]), "Qrysm signature does not verify")
				index = len(signatures)
				byKey[key] = index
				signatures = append(signatures, Hex(signed.Marshal()))
			}
			votes = append(votes, finalityVote{Seat: seat, Key: key, Signature: index, Branch: committee.branch(seat)})
		}
		updates = append(updates, finalityUpdate{
			AttestedHeader: attested, FinalizedHeader: finalized, FinalityBranch: HexList(finalityBranch),
			FinalizedNextCommittee: committeeProof{Hex(committees[period+1].root), HexList(finalizedNextBranch)},
			Votes:                  votes, Signatures: signatures, AttestedRoot: Hex(Root(attestedHeader)), FinalizedRoot: Hex(finalizedRoot),
			SignatureSlot: fmt.Sprint(spec.attested + 1), SignatureCommitteeRoot: Hex(committee.root), SignaturePeriod: fmt.Sprint(period),
		})
	}
	out := map[string]any{
		"boundary": "Synthetic RC1-layout beacon states and discarded keys; genuine Qrysm 4224177a SSZ roots, sync-committee domain and ML-DSA-87 signatures over 32-byte signing roots.",
		"timing":   map[string]uint64{"secondsPerSlot": 60, "slotsPerEpoch": finalitySlotsPerEpoch, "periodSlots": finalityPeriodSlots},
		"genesis":  map[string]string{"forkVersion": Hex(fork), "genesisValidatorsRoot": Hex(genesis), "syncDomain": Hex(domain)},
		"witness": map[string]any{
			"bootstrapHeader":           bootstrap,
			"bootstrapCurrentCommittee": committeeProof{Hex(committees[10].root), HexList(currentBranch)},
			"bootstrapNextCommittee":    committeeProof{Hex(committees[11].root), HexList(nextBranch)},
			"keys":                      publicKeys,
			"updates":                   updates,
		},
	}
	if output := os.Getenv("QUANTAPOOL_FINALITY_FIXTURE"); output != "" {
		raw, err := json.Marshal(out)
		Must(err)
		Must(os.WriteFile(output, append(raw, '\n'), 0644))
	}
	if len(currentBranch) != 5 || len(updates[0].FinalityBranch) != 6 || len(updates[0].Votes[0].Branch) != 7 {
		t.Fatal("canonical finality branch shape changed")
	}
}
