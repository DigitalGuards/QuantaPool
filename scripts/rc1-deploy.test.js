const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const test = require('node:test');
const { createAddress, validateBootstrap, deploymentCost, quanta } = require('./lib/rc1Deploy');

// Vectors printed by the pinned go-qrl e5709759 runner (`execution -predict`).
const ORIGIN = `Q${'11'.repeat(64)}`;
const GO_QRL_CREATE = {
    0: 'Q5e25bc10c70aba4ed4850e7ad40531442ce6fb0199d2311e29d3a47045972ba348173fbf94c9cd00b7634e0821d7a2668c4dd7c0f5fdc191fbb9c3854e824efa',
    1: 'Q0ae17021beabedbbaaf9bae0afd12b2581a8c0b3d8a96e179f7fa6aba0013bfeaa2a090c543f8d1e7dad3ca4a63e7c4aed2aa6247c67be4b5bc472e8ce7e10b3',
    4: 'Q8f907de32a0e88c97fed8831a882ff9084983cc017a548874a1aa5e631874ef118e248f55d370fe3f739b0b302a4cbe58c520370203ebba3e6b6425757f5b589',
};

test('CREATE addresses match go-qrl RC1 derivation', () => {
    for (const [nonce, address] of Object.entries(GO_QRL_CREATE)) assert.equal(createAddress(ORIGIN, Number(nonce)), address);
    assert.throws(() => createAddress(`Q${'11'.repeat(20)}`, 0), /64-byte Q address/);
});

const sha = data => createHash('sha256').update(data).digest();
function stateWith(fields) {
    let level = fields;
    const layers = [level];
    while (level.length > 1) {
        level = Array.from({ length: level.length / 2 }, (_, i) => sha(Buffer.concat([level[2 * i], level[2 * i + 1]])));
        layers.push(level);
    }
    const branch = index => layers.slice(0, -1).map((layer, depth) => `0x${layer[(index >> depth) ^ 1].toString('hex')}`);
    return { root: `0x${level[0].toString('hex')}`, branch };
}

function bootstrap() {
    const fields = Array.from({ length: 32 }, (_, i) => sha(Buffer.from([i])));
    const state = stateWith(fields);
    return {
        bootstrapHeader: { slot: '10240', proposer_index: '7', parent_root: `0x${'01'.repeat(32)}`,
            state_root: state.root, body_root: `0x${'02'.repeat(32)}` },
        bootstrapCurrentCommittee: { root: `0x${fields[22].toString('hex')}`, branch: state.branch(22) },
        bootstrapNextCommittee: { root: `0x${fields[23].toString('hex')}`, branch: state.branch(23) },
        genesisValidatorsRoot: `0x${'7e'.repeat(32)}`,
        forkVersion: '0x10000038',
    };
}

test('a bootstrap must prove both committees into its own state root', () => {
    assert.match(validateBootstrap(bootstrap()), /^0x[0-9a-f]{64}$/);
    const swapped = bootstrap();
    [swapped.bootstrapCurrentCommittee, swapped.bootstrapNextCommittee] = [swapped.bootstrapNextCommittee, swapped.bootstrapCurrentCommittee];
    assert.throws(() => validateBootstrap(swapped), /does not prove/);
    const short = bootstrap();
    short.bootstrapNextCommittee.branch.pop();
    assert.throws(() => validateBootstrap(short), /5-node branch/);
    const fork = bootstrap();
    fork.forkVersion = '0x1000';
    assert.throws(() => validateBootstrap(fork), /forkVersion/);
});

test('deployment cost bounds and Quanta formatting', () => {
    const cost = deploymentCost([1000n, 2000n], 7n, 3n);
    assert.equal(cost.gas, 3000n);
    assert.equal(cost.expected, 30000n);
    assert.equal(cost.maxFeePerGas, 17n);
    assert.equal(cost.worstCase, 51000n);
    assert.equal(quanta(42_321_270_118_499_556n), '0.042321270118499556');
    assert.equal(quanta(2000n * 10n ** 18n), '2000');
});
