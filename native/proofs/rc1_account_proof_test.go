package proofs

import (
	"encoding/json"
	"math/big"
	"os"
	"strings"
	"testing"

	"github.com/theQRL/go-qrl/common"
	"github.com/theQRL/go-qrl/common/hexutil"
	"github.com/theQRL/go-qrl/core/types"
	"github.com/theQRL/go-qrl/crypto"
	"github.com/theQRL/go-qrl/qrldb/memorydb"
	"github.com/theQRL/go-qrl/rlp"
	"github.com/theQRL/go-qrl/trie"
)

type rc1AccountFixture struct {
	ChainID  uint64          `json:"chainId"`
	Header   json.RawMessage `json:"header"`
	Accounts []struct {
		Address      string   `json:"address"`
		Balance      string   `json:"balance"`
		Nonce        string   `json:"nonce"`
		StorageHash  string   `json:"storageHash"`
		CodeHash     string   `json:"codeHash"`
		AccountProof []string `json:"accountProof"`
	} `json:"accounts"`
}

// The committed account proofs come from the public RC1 RPC. This test
// authenticates them independently of that RPC: the header must hash to its
// 64-byte Keccak-512 block hash, and go-qrl's own Keccak-512 trie must prove
// each account against that header's state root. The contract plan then runs
// the same proofs through NativeAccountProofVerifier.
func TestRC1AccountProofFixtureIsGenuine(t *testing.T) {
	raw, err := os.ReadFile("testdata/rc1-account-proofs.json")
	Must(err)
	var fixture rc1AccountFixture
	Must(json.Unmarshal(raw, &fixture))
	if fixture.ChainID != 32382 {
		t.Fatal("fixture is not from RC1")
	}
	var header types.Header
	Must(json.Unmarshal(fixture.Header, &header))
	var claimed struct {
		Hash string `json:"hash"`
	}
	Must(json.Unmarshal(fixture.Header, &claimed))
	if header.Hash().Hex() != claimed.Hash {
		t.Fatalf("header hash %s does not match block hash %s", header.Hash().Hex(), claimed.Hash)
	}
	sawLargeRoot := false
	for _, account := range fixture.Accounts {
		db := memorydb.New()
		for i, node := range account.AccountProof {
			encoded := hexutil.MustDecode(node)
			if i == 0 && len(encoded) > 1024 {
				sawLargeRoot = true
			}
			Must(db.Put(crypto.Keccak512(encoded), encoded))
		}
		address := common.MustParseAddress(account.Address)
		value, err := trie.VerifyProof(header.Root, crypto.Keccak512(address.Bytes()), db)
		Must(err)
		var state types.StateAccount
		Must(rlp.DecodeBytes(value, &state))
		balance, ok := new(big.Int).SetString(strings.TrimPrefix(account.Balance, "0x"), 16)
		if !ok || balance.Cmp(state.Balance) != 0 || hexutil.EncodeUint64(state.Nonce) != account.Nonce ||
			state.Root.Hex() != account.StorageHash || hexutil.Encode(state.CodeHash) != account.CodeHash {
			t.Fatalf("RPC account fields differ from the proven account of %s", account.Address)
		}
	}
	if !sawLargeRoot {
		t.Fatal("fixture should carry a full branch root node above the old 1,024-byte bound")
	}
}
