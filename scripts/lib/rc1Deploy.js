'use strict';
// Pure helpers for the RC1 deployment script: CREATE address prediction,
// bootstrap validation and fee arithmetic. No network access, no signing.
const { createHash } = require('node:crypto');
const { keccak512 } = require('@theqrl/web3-utils');

const ADDRESS_DOMAIN = Buffer.from('QRL-ADDR-v1');

function addressBytes(address, label = 'address') {
    if (typeof address !== 'string' || !/^Q[0-9a-fA-F]{128}$/.test(address)) {
        throw new Error(`${label} must be a 64-byte Q address`);
    }
    return Buffer.from(address.slice(1), 'hex');
}

function rlpUint(value) {
    const n = BigInt(value);
    if (n < 0n) throw new Error('nonce must be non-negative');
    if (n === 0n) return Buffer.from([0x80]);
    let hex = n.toString(16);
    if (hex.length % 2) hex = `0${hex}`;
    const bytes = Buffer.from(hex, 'hex');
    return bytes.length === 1 && bytes[0] < 0x80 ? bytes : Buffer.concat([Buffer.from([0x80 + bytes.length]), bytes]);
}

/** go-qrl e5709759 crypto.CreateAddress: Keccak-512("QRL-ADDR-v1" || rlp([sender, nonce])). */
function createAddress(sender, nonce) {
    const body = Buffer.concat([Buffer.from([0xb8, 64]), addressBytes(sender, 'sender'), rlpUint(nonce)]);
    const list = Buffer.concat([Buffer.from([0xf8, body.length]), body]);
    const digest = keccak512(Buffer.concat([ADDRESS_DOMAIN, list]));
    return `Q${digest.slice(2).toLowerCase()}`;
}

const sha256 = data => createHash('sha256').update(data).digest();
const hex32 = (value, label) => {
    if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(value)) throw new Error(`${label} must be 32 bytes`);
    return Buffer.from(value.slice(2), 'hex');
};

function uint64Leaf(value) {
    const leaf = Buffer.alloc(32);
    leaf.writeBigUInt64LE(BigInt(value));
    return leaf;
}

function headerRoot(header) {
    let nodes = [uint64Leaf(header.slot), uint64Leaf(header.proposer_index),
        hex32(header.parent_root, 'parent_root'), hex32(header.state_root, 'state_root'), hex32(header.body_root, 'body_root'),
        Buffer.alloc(32), Buffer.alloc(32), Buffer.alloc(32)];
    while (nodes.length > 1) {
        nodes = Array.from({ length: nodes.length / 2 }, (_, i) => sha256(Buffer.concat([nodes[2 * i], nodes[2 * i + 1]])));
    }
    return nodes[0];
}

function branchRoot(leaf, branch, index) {
    let node = leaf;
    branch.forEach((sibling, depth) => {
        const value = hex32(sibling, 'branch node');
        node = (index >> depth) & 1 ? sha256(Buffer.concat([value, node])) : sha256(Buffer.concat([node, value]));
    });
    return node;
}

/**
 * Checks a finality bootstrap against its own header before any use: the
 * current (field 22) and next (field 23) sync-committee roots must prove into
 * the header's state root with five-node branches. This authenticates shape
 * and internal consistency only; the header itself must come from a trusted
 * finalized beacon checkpoint.
 */
function validateBootstrap(bootstrap) {
    const header = bootstrap.bootstrapHeader;
    const stateRoot = hex32(header.state_root, 'state_root');
    for (const [name, field] of [['bootstrapCurrentCommittee', 22], ['bootstrapNextCommittee', 23]]) {
        const proof = bootstrap[name];
        if (!proof || !Array.isArray(proof.branch) || proof.branch.length !== 5) throw new Error(`${name} needs a 5-node branch`);
        if (!branchRoot(hex32(proof.root, `${name}.root`), proof.branch, field).equals(stateRoot)) {
            throw new Error(`${name} does not prove into the bootstrap state root`);
        }
    }
    hex32(bootstrap.genesisValidatorsRoot, 'genesisValidatorsRoot');
    if (!/^0x[0-9a-fA-F]{8}$/.test(bootstrap.forkVersion || '')) throw new Error('forkVersion must be 4 bytes');
    return `0x${headerRoot(header).toString('hex')}`;
}

/** Cost bounds in planck (10^-18 Quanta) for a set of creation gas amounts. */
function deploymentCost(gasAmounts, baseFee, priorityFee) {
    const gas = gasAmounts.reduce((sum, value) => sum + BigInt(value), 0n);
    const expected = gas * (BigInt(baseFee) + BigInt(priorityFee));
    const maxFeePerGas = 2n * BigInt(baseFee) + BigInt(priorityFee);
    return { gas, expected, maxFeePerGas, worstCase: gas * maxFeePerGas };
}

const quanta = planck => {
    const value = BigInt(planck);
    const whole = value / 10n ** 18n;
    const fraction = (value % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : `${whole}`;
};

module.exports = { createAddress, validateBootstrap, headerRoot, deploymentCost, quanta };
