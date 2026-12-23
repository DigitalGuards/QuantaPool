#!/usr/bin/env node
'use strict';
// Deploys the unmodified native graph to the private chain with the RC1
// deployment's freshness (768) and recovery (8,192) windows and the private
// chain's own clock. Same order and address prediction as scripts/deploy-rc1.js.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const L = require('./lib');
const { GRAPH, predict } = require('../../scripts/deploy-rc1');
const { validateBootstrap } = require('../../scripts/lib/rc1Deploy');
const deployment = L.read(path.join(L.root, 'config/rc1-deployment.json'));

async function main() {
    const out = path.join(L.runDir, 'deployment.json');
    if (fs.existsSync(out)) return L.log('already deployed');
    await L.checkChain();
    const code = await L.rpc('qrl_getCode', [L.network.canonicalDepositAddress, 'latest']);
    assert.equal(createHash('sha256').update(Buffer.from(code.slice(2), 'hex')).digest('hex'),
        '281ca3dc41bf5de17586716bfc92bf25fa7f86e20426939d16a395938d73d885', 'canonical deposit runtime');
    const bootstrap = L.tool(['bootstrap', '-slot', 'finalized']);
    fs.writeFileSync(path.join(L.runDir, 'bootstrap.json'), `${JSON.stringify(bootstrap, null, 1)}\n`);
    const bootstrapRoot = validateBootstrap(bootstrap);
    const deployer = L.address('actor');
    const nonce = BigInt(await L.rpc('qrl_getTransactionCount', [deployer, 'pending']));
    const addresses = predict(deployer, nonce);
    const h = bootstrap.bootstrapHeader;
    const header = { slot: h.slot, proposerIndex: h.proposer_index, parentRoot: h.parent_root, stateRoot: h.state_root, bodyRoot: h.body_root };
    const net = L.network;
    const args = {
        NativeFinalityVerifier: [header, bootstrapRoot, bootstrap.bootstrapCurrentCommittee.root, bootstrap.bootstrapCurrentCommittee.branch,
            bootstrap.bootstrapNextCommittee.root, bootstrap.bootstrapNextCommittee.branch, bootstrap.genesisValidatorsRoot, bootstrap.forkVersion,
            String(net.genesisTime), String(net.secondsPerSlot), String(net.slotsPerEpoch),
            String(deployment.finality.freshnessSlots), String(deployment.finality.recoverySlots)],
        NativePortfolioVerifier: [addresses.NativeFinalityVerifier, addresses.NativeQrlPool, addresses.NativeValidatorGate],
        NativeValidatorGate: [addresses.NativeFinalityVerifier, addresses.NativePortfolioVerifier, addresses.NativeQrlPool,
            net.canonicalDepositAddress, bootstrap.genesisValidatorsRoot, bootstrap.forkVersion, L.address('operator')],
        NativeQrlPool: [addresses.NativeFinalityVerifier, addresses.NativePortfolioVerifier, addresses.NativeValidatorGate,
            L.address('fee'), deployment.pool.minimumDepositPlanck],
        NativeCheckpointExecutor: [addresses.NativePortfolioVerifier, addresses.NativeQrlPool],
    };
    const record = { chainId: net.chainId, deployer, startNonce: nonce.toString(), addresses, bootstrapSlot: h.slot, bootstrapRoot,
        freshnessSlots: deployment.finality.freshnessSlots, recoverySlots: deployment.finality.recoverySlots,
        operator: L.address('operator'), feeRecipient: L.address('fee'), minimumDeposit: deployment.pool.minimumDepositPlanck,
        artifacts: {}, transactions: {} };
    const manifest = L.read(path.join(L.root, 'build/native/manifest.json'));
    for (const name of GRAPH) {
        const a = L.artifact(name);
        const data = new L.web3.qrl.Contract(a.abi).deploy({ data: a.bytecode, arguments: args[name] }).encodeABI();
        const receipt = await L.send(`deploy ${name}`, 'actor', { data, gas: 19_000_000n });
        assert.equal(receipt.contractAddress.toLowerCase(), addresses[name].toLowerCase(), `${name} address`);
        record.transactions[name] = { hash: receipt.hash, block: receipt.block, gasUsed: receipt.gasUsed };
        record.artifacts[name] = manifest.contracts.find(c => c.contractName === name)?.creationSha256 || null;
        L.log(name, addresses[name], 'block', receipt.block, 'gas', receipt.gasUsed);
    }
    record.deploymentBlock = record.transactions.NativeFinalityVerifier.block;
    const gate = L.contract('NativeValidatorGate', addresses.NativeValidatorGate);
    assert.equal((await gate.methods.validatorOperator().call()).toLowerCase(), L.address('operator').toLowerCase());
    fs.writeFileSync(out, `${L.json(record)}\n`);
    L.milestone(`(b) pool deployed: pool ${addresses.NativeQrlPool}, finality ${addresses.NativeFinalityVerifier}, gate ${addresses.NativeValidatorGate}, portfolio ${addresses.NativePortfolioVerifier}, executor ${addresses.NativeCheckpointExecutor}; first deploy block ${record.deploymentBlock}; bootstrap finalized slot ${h.slot}; windows 768/8192 (RC1 values); run/deployment.json`);
}
main().catch(error => { console.error(error); process.exit(1); });
