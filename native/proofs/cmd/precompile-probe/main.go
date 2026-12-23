// Command precompile-probe writes precompile 0x03 inputs for a live check of a
// private test chain: a genuine Qrysm voluntary-exit signature over its 32-byte
// signing root as root || 32 zero bytes, the same input with one signature
// byte flipped, and a 64-byte wallet-layer control. The keys are fresh and
// discarded. It prints JSON with hex inputs only.
package main

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"os"

	"github.com/theQRL/go-qrllib/wallet/ml_dsa_87"
	"github.com/theQRL/qrysm/beacon-chain/core/signing"
	"github.com/theQRL/qrysm/config/params"
	mldsa "github.com/theQRL/qrysm/crypto/ml_dsa_87"
	pb "github.com/theQRL/qrysm/proto/qrysm/v1alpha1"
)

var signingContext = []byte{'Z', 'O', 'N', 'D', 0x01, 0x01, 0x00, 0x00}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func input(digest, key, signature []byte) string {
	value := append(append(append(append([]byte(nil), digest...), key...), signature...), byte(len(signingContext)))
	return "0x" + hex.EncodeToString(append(value, signingContext...))
}

func main() {
	key, err := mldsa.RandKey()
	must(err)
	domain, err := signing.ComputeDomain(params.BeaconConfig().DomainVoluntaryExit, []byte{0x10, 0, 0, 0x38}, bytes.Repeat([]byte{0x19}, 32))
	must(err)
	exit := &pb.VoluntaryExit{Epoch: 0, ValidatorIndex: 7}
	root, err := signing.ComputeSigningRoot(exit, domain)
	must(err)
	signed, err := key.Sign(root[:])
	must(err)
	signature := signed.Marshal()
	public := key.PublicKey().Marshal()
	must(signing.VerifySigningRoot(exit, public, signature, domain))
	digest := append(append([]byte(nil), root[:]...), make([]byte, 32)...)
	tampered := append([]byte(nil), signature...)
	tampered[100] ^= 0x01
	wallet, err := ml_dsa_87.NewWallet()
	must(err)
	message := bytes.Repeat([]byte{0x5a}, 64)
	walletSignature, err := wallet.Sign(message)
	must(err)
	walletKey := wallet.GetPK()
	must(json.NewEncoder(os.Stdout).Encode(map[string]string{
		"rootGenuine":   input(digest, public, signature),
		"rootTampered":  input(digest, public, tampered),
		"wallet64":      input(message, walletKey[:], walletSignature[:]),
		"rootLeftPad":   input(append(make([]byte, 32), root[:]...), public, signature),
		"signingRoot":   "0x" + hex.EncodeToString(root[:]),
	}))
}
