'use strict';
// Real QRL v2.0 RC1 account proofs through the deployed account-proof verifier.
// rc1_account_proof_test.go authenticates the fixture against its block hash.
const fs = require('node:fs');
const path = require('node:path');

const flip = (hex, at = 2) =>
  `${hex.slice(0, at)}${(parseInt(hex.slice(at, at + 2), 16) ^ 1).toString(16).padStart(2, '0')}${hex.slice(at + 2)}`;

function build(fixture) {
  const root = fixture.header.stateRoot;
  const [first, second] = fixture.accounts;
  const origin = `Q${'11'.repeat(64)}`;
  const steps = [{ name: 'deploy stateless account-proof verifier', op: 'deploy', id: 'proofs', artifact: 'NativeAccountProofVerifier', args: [] }];
  const call = (name, args, extra) => steps.push({ name, op: 'call', target: '@proofs', method: 'accountBalance', args, ...extra });
  for (const account of fixture.accounts) {
    call(`RC1 block ${BigInt(fixture.header.number)} proves ${account.address.slice(0, 10)}...`,
      [root, account.address, account.accountProof], { want: [BigInt(account.balance).toString()] });
  }
  call('wrong state root', [flip(root), first.address, first.accountProof], { revert: 'wrong trie node' });
  call('zero state root', [`0x${'00'.repeat(64)}`, first.address, first.accountProof], { revert: 'proof bound' });
  call('empty proof', [root, first.address, []], { revert: 'proof bound' });
  call('another address cannot reuse a proof', [root, second.address, first.accountProof], { revert: '*' });
  call('one changed address byte', [root, `Q${flip(first.address.slice(1), 40)}`, first.accountProof], { revert: '*' });
  call('missing leaf', [root, first.address, first.accountProof.slice(0, -1)], { revert: 'missing trie node' });
  call('trailing node', [root, first.address, [...first.accountProof, first.accountProof.at(-1)]], { revert: 'incomplete leaf' });
  call('altered inner node', [root, first.address, [first.accountProof[0], flip(first.accountProof[1], 10), ...first.accountProof.slice(2)]], { revert: 'wrong trie node' });
  call('truncated root node', [root, first.address, [first.accountProof[0].slice(0, -2), ...first.accountProof.slice(1)]], { revert: 'wrong trie node' });
  return { origin, accounts: { [origin]: '0' }, time: Number(BigInt(fixture.header.timestamp)), steps };
}

module.exports = { build };

if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  fs.writeFileSync(path.resolve(output), `${JSON.stringify(build(JSON.parse(fs.readFileSync(input))), null, 2)}\n`);
}
