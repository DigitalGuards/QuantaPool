const assert = require('node:assert/strict');
const test = require('node:test');

const { loadDeployer } = require('./lib/loadDeployer');

function fakeWeb3() {
    const added = [];
    return {
        added,
        qrl: {
            accounts: {
                seedToAccount: (seed) => ({ address: 'Q' + '11'.repeat(64), seed }),
                wallet: { add: (value) => added.push(['accounts', value]) }
            },
            wallet: { add: (value) => added.push(['qrl', value]) }
        }
    };
}

test('loads a 51-byte extended seed into both QRL wallet registries', () => {
    const web3 = fakeWeb3();
    const seed = 'ab'.repeat(51);
    const account = loadDeployer(web3, seed);
    assert.equal(account.seed, `0x${seed}`);
    assert.deepEqual(web3.added, [
        ['accounts', account],
        ['qrl', `0x${seed}`]
    ]);
});

test('hands the installed QRL web3 client a 0x seed for every accepted spelling', () => {
    // @theqrl/web3 2.0.0 refuses a seed without a lowercase 0x prefix
    // (InvalidSeedError); 1.0.3 accepted the bare hex. loadDeployer accepts the
    // bare, 0x and 0X spellings and must keep giving web3 the 0x form.
    const { InvalidSeedError, Web3 } = require('@theqrl/web3');
    const expected = new Web3().qrl.accounts.create();
    const bare = expected.seed.slice(2);
    assert.throws(() => new Web3().qrl.accounts.seedToAccount(bare), InvalidSeedError);
    for (const secret of [bare, `0X${bare}`, ` ${expected.seed}\n`]) {
        const web3 = new Web3();
        const account = loadDeployer(web3, secret);
        assert.equal(account.seed, expected.seed);
        assert.equal(account.address, expected.address);
        assert.equal(web3.qrl.wallet.get(account.address)?.address, expected.address);
    }
});

test('rejects a value that is neither an extended seed nor a mnemonic', () => {
    assert.throws(() => loadDeployer(fakeWeb3(), 'ab'.repeat(50)), /Deployer seed must be/);
});
