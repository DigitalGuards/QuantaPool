package proofs

import (
	"bytes"
	"testing"

	"github.com/theQRL/go-qrl/common"
	"github.com/theQRL/go-qrl/core/vm"
	"github.com/theQRL/go-qrllib/wallet/ml_dsa_87"
	"github.com/theQRL/qrysm/beacon-chain/core/signing"
	"github.com/theQRL/qrysm/config/params"
	mldsa "github.com/theQRL/qrysm/crypto/ml_dsa_87"
	pb "github.com/theQRL/qrysm/proto/qrysm/v1alpha1"
)

// signingContext is the 8-byte ML-DSA-87 context of the wallet layer that
// Qrysm signs with: "ZOND", the signing context version and the descriptor.
var signingContext = []byte{'Z', 'O', 'N', 'D', 0x01, 0x01, 0x00, 0x00}

func precompileVerifies(t *testing.T, digest, publicKey, signature []byte) bool {
	t.Helper()
	input := append(append(append(append([]byte(nil), digest...), publicKey...), signature...), byte(len(signingContext)))
	input = append(input, signingContext...)
	out, err := vm.PrecompiledContractsZond[common.BytesToAddress([]byte{3})].Run(input)
	if err != nil {
		t.Fatalf("precompile error: %v", err)
	}
	return len(out) == 64 && out[63] == 1 && bytes.Count(out, []byte{0}) == 63
}

// The RC1 ML-DSA-87 precompile verifies a signature over exactly one 64-byte
// message. Qrysm signs 32-byte SSZ signing roots for voluntary exits,
// deposits and sync-committee messages. No 64-byte encoding of such a root
// verifies, so no contract on RC1 can authenticate a consensus signature.
// This test pins that incompatibility; it fails once upstream closes the gap.
func TestRC1PrecompileCannotVerifyConsensusSignatures(t *testing.T) {
	key, err := mldsa.RandKey()
	Must(err)
	fork := []byte{0x00, 0x00, 0x00, 0x01}
	genesis := bytes.Repeat([]byte{0x19}, 32)
	domain, err := signing.ComputeDomain(params.BeaconConfig().DomainVoluntaryExit, fork, genesis)
	Must(err)
	root, err := signing.ComputeSigningRoot(&pb.VoluntaryExit{Epoch: 0, ValidatorIndex: 7}, domain)
	Must(err)
	signed, err := key.Sign(root[:])
	Must(err)
	signature := signed.Marshal()
	publicKey := key.PublicKey().Marshal()
	Must(signing.VerifySigningRoot(&pb.VoluntaryExit{Epoch: 0, ValidatorIndex: 7}, publicKey, signature, domain))

	for name, digest := range map[string][]byte{
		"root, zero padded right": append(append([]byte(nil), root[:]...), make([]byte, 32)...),
		"root, zero padded left":  append(make([]byte, 32), root[:]...),
	} {
		if precompileVerifies(t, digest, publicKey, signature) {
			t.Fatalf("RC1 precompile accepted a 32-byte consensus root as %s: the port must use it", name)
		}
	}
	// The raw 32-byte root shifts every later field and is rejected as well.
	short := append(append(append(append([]byte(nil), root[:]...), publicKey...), signature...), byte(len(signingContext)))
	short = append(short, signingContext...)
	out, err := vm.PrecompiledContractsZond[common.BytesToAddress([]byte{3})].Run(short)
	Must(err)
	if len(out) != 0 {
		t.Fatal("RC1 precompile accepted a 32-byte digest")
	}

	// Positive control: the same precompile accepts a wallet-layer signature
	// over a 64-byte message with the same context, so the harness is sound.
	wallet, err := ml_dsa_87.NewWallet()
	Must(err)
	message := bytes.Repeat([]byte{0x5a}, 64)
	walletSignature, err := wallet.Sign(message)
	Must(err)
	walletKey := wallet.GetPK()
	if !precompileVerifies(t, message, walletKey[:], walletSignature[:]) {
		t.Fatal("positive control failed: the precompile rejected a 64-byte wallet signature")
	}
}
