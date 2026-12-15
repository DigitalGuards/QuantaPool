#!/usr/bin/env node
'use strict';
// Deploys the native graph to the QRL v2.0 RC1 Testnet.
//
//   node scripts/deploy-rc1.js --dry-run --deployer Q... [--bootstrap FILE]
//   node scripts/deploy-rc1.js --send --deployer Q... --bootstrap FILE \
//       --operator Q... --fee-recipient Q...        (seed in TESTNET_SEED)
//
// --dry-run reads RC1 through its public RPC (chain, genesis, canonical
// deposit runtime, fees, deployer nonce and balance), executes the whole
// graph's creation in the pinned RC1 QRVM to measure gas, and predicts every
// address. It never reads a seed and never signs.
//
// --send refuses while config/qrl-upstream-sources.json records that the RC1
// ML-DSA-87 precompile cannot verify Qrysm's 32-byte consensus signing roots:
// a graph deployed then could never authenticate finality or admit a
// validator. The bootstrap FILE holds a trusted finalized beacon header and
// its sync-committee proofs (see scripts/lib/rc1Deploy.js validateBootstrap);
// RC1's public endpoint has no beacon API, so it is captured from a beacon
// node the deployer trusts.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createAddress, validateBootstrap, deploymentCost, quanta, bootstrapFreshness, assertNoPartialDeployment,
    writeDeploymentRecord } = require('./lib/rc1Deploy');

const root = path.resolve(__dirname, '..');
const build = path.join(root, 'build/native');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const upstream = read(path.join(root, 'config/qrl-upstream-sources.json'));
const deployment = read(path.join(root, 'config/rc1-deployment.json'));
const toolchain = read(path.join(root, 'config/hyperion-toolchain.json'));
const network = upstream.network;

function options(argv) {
    const result = { rpc: deployment.rpc, mode: 'dry-run' };
    for (let i = 0; i < argv.length; i++) {
        const flag = argv[i];
        if (flag === '--dry-run') result.mode = 'dry-run';
        else if (flag === '--send') result.mode = 'send';
        else if (['--rpc', '--deployer', '--bootstrap', '--operator', '--fee-recipient', '--minimum-deposit'].includes(flag)) {
            if (argv[i + 1] === undefined) throw new Error(`${flag} needs a value`);
            result[flag.slice(2).replace(/-(.)/g, (_, c) => c.toUpperCase())] = argv[++i];
        } else throw new Error(`Unknown argument ${flag}`);
    }
    return result;
}

async function rpc(url, method, params = []) {
    const response = await fetch(url, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
    const value = await response.json();
    if (value.error) throw new Error(`${method}: ${value.error.message}`);
    return value.result;
}

function artifacts() {
    const manifest = read(path.join(build, 'manifest.json'));
    for (const [file, expected] of Object.entries(manifest.sourceHashes)) {
        const actual = createHash('sha256').update(fs.readFileSync(path.join(root, 'native/contracts', file))).digest('hex');
        if (actual !== expected) throw new Error(`Recompile: ${file} changed since build/native/manifest.json`);
    }
    if (manifest.compiler.sha256 !== toolchain.compilerSha256) throw new Error('Artifacts were built with an unreviewed compiler');
    return manifest;
}

// The graph in deployment order. Portfolio creates its account-proof
// verifier as its own first CREATE.
const GRAPH = ['NativeFinalityVerifier', 'NativePortfolioVerifier', 'NativeValidatorGate', 'NativeQrlPool', 'NativeCheckpointExecutor'];

function constructors(addresses, bootstrap, config) {
    const header = value => ({ slot: value.slot, proposerIndex: value.proposer_index,
        parentRoot: value.parent_root, stateRoot: value.state_root, bodyRoot: value.body_root });
    return {
        NativeFinalityVerifier: [header(bootstrap.bootstrapHeader), config.bootstrapRoot,
            bootstrap.bootstrapCurrentCommittee.root, bootstrap.bootstrapCurrentCommittee.branch,
            bootstrap.bootstrapNextCommittee.root, bootstrap.bootstrapNextCommittee.branch,
            bootstrap.genesisValidatorsRoot, bootstrap.forkVersion, String(network.genesisTime),
            String(network.secondsPerSlot), String(network.slotsPerEpoch),
            String(deployment.finality.freshnessSlots), String(deployment.finality.recoverySlots)],
        NativePortfolioVerifier: [addresses.NativeFinalityVerifier, addresses.NativeQrlPool, addresses.NativeValidatorGate],
        NativeValidatorGate: [addresses.NativeFinalityVerifier, addresses.NativePortfolioVerifier, addresses.NativeQrlPool,
            network.canonicalDepositAddress, bootstrap.genesisValidatorsRoot, bootstrap.forkVersion, config.operator],
        NativeQrlPool: [addresses.NativeFinalityVerifier, addresses.NativePortfolioVerifier, addresses.NativeValidatorGate,
            config.feeRecipient, config.minimumDeposit],
        NativeCheckpointExecutor: [addresses.NativePortfolioVerifier, addresses.NativeQrlPool],
    };
}

function predict(deployer, nonce) {
    const addresses = Object.fromEntries(GRAPH.map((name, index) => [name, createAddress(deployer, BigInt(nonce) + BigInt(index))]));
    addresses.NativeAccountProofVerifier = createAddress(addresses.NativePortfolioVerifier, 1);
    return addresses;
}

// Executes the graph's creation in the pinned RC1 QRVM. The canonical deposit
// runtime is installed at its RC1 address from Qrysm's own constructor, as in
// the proof suites; the gate checks its SHA-256 against the RC1 runtime.
function measureGas(bootstrap, config, time) {
    const origin = `Q${'11'.repeat(64)}`;
    const addresses = predict(origin, 1);
    const args = constructors(addresses, bootstrap, { ...config, operator: config.operator || origin,
        feeRecipient: config.feeRecipient || origin });
    const steps = [
        { name: 'canonical deposit constructor', op: 'deploy', id: 'depositCopy', artifact: 'CanonicalDeposit', args: [], captureAllocation: true },
        { name: 'canonical deposit at its RC1 address', op: 'fixture-predeploy', id: 'deposit', source: '@depositCopy', target: network.canonicalDepositAddress },
        ...GRAPH.map(name => ({ name, op: 'deploy', id: name, artifact: name, args: args[name] })),
        { name: 'predicted pool', op: 'call', target: '@NativeValidatorGate', method: 'pool', args: [], want: [addresses.NativeQrlPool] },
        { name: 'predicted account-proof verifier', op: 'call', target: '@NativePortfolioVerifier', method: 'accountProofs', args: [],
            want: [addresses.NativeAccountProofVerifier] },
    ];
    const plan = { origin, accounts: { [origin]: '1000000000000000000000000' }, time: Number(time), steps };
    const planPath = path.join(build, 'rc1-deploy-gas-plan.json');
    const reportPath = path.join(build, 'rc1-deploy-gas-report.json');
    fs.writeFileSync(planPath, `${JSON.stringify(plan, null, 2)}\n`);
    if (!fs.existsSync(path.join(build, 'CanonicalDeposit.bin')) || !fs.existsSync(path.join(build, 'execution'))) {
        throw new Error('Run npm test first: the gas plan needs build/native/execution and the canonical deposit artifact');
    }
    execFileSync(path.join(build, 'execution'), ['-plan', planPath, '-report', reportPath], { encoding: 'utf8' });
    const report = read(reportPath);
    return Object.fromEntries(GRAPH.map(name => [name, report.steps.find(step => step.name === name).gasBeforeRefund]));
}

async function main() {
    const opts = options(process.argv.slice(2));
    const recordPath = path.join(build, 'rc1-deployment.json');
    if (opts.mode === 'send') assertNoPartialDeployment(recordPath);
    const manifest = artifacts();
    const bytes = (name, suffix) => fs.readFileSync(path.join(build, `${name}.${suffix}`), 'utf8').trim().length / 2;
    const sizes = Object.fromEntries([...GRAPH, 'NativeAccountProofVerifier'].map(name => {
        if (name !== 'NativeAccountProofVerifier' && !manifest.contracts.some(contract => contract.contractName === name)) {
            throw new Error(`Missing artifact ${name}`);
        }
        const size = { runtime: bytes(name, 'bin-runtime'), creation: bytes(name, 'bin') };
        if (size.runtime > toolchain.maximumRuntimeBytes) throw new Error(`${name} runtime exceeds the RC1 limit`);
        if (size.creation > 2 * toolchain.maximumRuntimeBytes) throw new Error(`${name} init code exceeds the RC1 limit`);
        return [name, size];
    }));

    const chainId = BigInt(await rpc(opts.rpc, 'qrl_chainId'));
    if (chainId !== BigInt(network.chainId)) throw new Error(`RPC serves chain ${chainId}, expected ${network.chainId}`);
    const genesis = await rpc(opts.rpc, 'qrl_getBlockByNumber', ['0x0', false]);
    if (genesis.hash.toLowerCase() !== network.executionGenesisHash) throw new Error('RPC serves another RC1 genesis');
    const depositCode = await rpc(opts.rpc, 'qrl_getCode', [network.canonicalDepositAddress, 'latest']);
    const depositSha = createHash('sha256').update(Buffer.from(depositCode.slice(2), 'hex')).digest('hex');
    if (depositSha !== network.canonicalDepositRuntimeSha256) throw new Error('Canonical deposit runtime differs from the reviewed RC1 runtime');
    const latest = await rpc(opts.rpc, 'qrl_getBlockByNumber', ['latest', false]);
    const baseFee = BigInt(latest.baseFeePerGas);
    const priorityFee = BigInt(await rpc(opts.rpc, 'qrl_maxPriorityFeePerGas'));

    const bootstrap = opts.bootstrap ? read(path.resolve(opts.bootstrap))
        : (() => {
            const fixture = path.join(build, 'finality-fixture.json');
            if (!fs.existsSync(fixture)) throw new Error('Run npm test first, or pass --bootstrap');
            const { witness, genesis: fork } = read(fixture);
            return { ...witness, genesisValidatorsRoot: fork.genesisValidatorsRoot, forkVersion: fork.forkVersion };
        })();
    const config = { bootstrapRoot: validateBootstrap(bootstrap), operator: opts.operator, feeRecipient: opts.feeRecipient,
        minimumDeposit: opts.minimumDeposit || deployment.pool.minimumDepositPlanck };
    // A supplied bootstrap must be usable now; the VM then runs at the latest
    // block's time. The sizing fixture is not an RC1 checkpoint, so its gas
    // plan runs one slot after its own bootstrap.
    const freshness = opts.bootstrap ? bootstrapFreshness({ bootstrapSlot: bootstrap.bootstrapHeader.slot,
        latestTimestamp: latest.timestamp, genesisTime: network.genesisTime, secondsPerSlot: network.secondsPerSlot,
        freshnessSlots: deployment.finality.freshnessSlots }) : null;
    const vmTime = opts.bootstrap ? BigInt(latest.timestamp)
        : BigInt(network.genesisTime) + (BigInt(bootstrap.bootstrapHeader.slot) + 1n) * BigInt(network.secondsPerSlot);
    const gas = measureGas(bootstrap, config, vmTime);
    const blockGasLimit = BigInt(latest.gasLimit);
    for (const [name, value] of Object.entries(gas)) {
        if (BigInt(value) * 12n / 10n > blockGasLimit) throw new Error(`${name} creation does not fit an RC1 block`);
    }
    const cost = deploymentCost(Object.values(gas), baseFee, priorityFee);

    const report = {
        mode: opts.mode, network: network.name, chainId: network.chainId, block: BigInt(latest.number).toString(),
        rpc: opts.rpc, canonicalDepositRuntime: 'matches', bootstrap: opts.bootstrap ? 'supplied and self-consistent' : 'test fixture (sizing only)',
        bootstrapFreshness: freshness || 'not checked: sizing fixture',
        sizes, creationGas: gas, totalGas: cost.gas.toString(), blockGasLimit: blockGasLimit.toString(),
        baseFeePerGas: baseFee.toString(), maxPriorityFeePerGas: priorityFee.toString(),
        expectedCostQuanta: quanta(cost.expected), worstCaseCostQuanta: quanta(cost.worstCase),
        validatorBootstrapQuanta: deployment.validator.operatorPreparationQuanta,
        pooledTopUpQuanta: deployment.validator.pooledTopUpQuanta,
        blocked: upstream.reviewedProtocol.mldsa87PrecompileMessageBytes !== upstream.reviewedProtocol.consensusSigningRootBytes
            ? deployment.blockedBy : null,
    };
    if (opts.deployer) {
        const nonce = BigInt(await rpc(opts.rpc, 'qrl_getTransactionCount', [opts.deployer, 'pending']));
        const balance = BigInt(await rpc(opts.rpc, 'qrl_getBalance', [opts.deployer, 'latest']));
        Object.assign(report, { deployer: opts.deployer, nonce: nonce.toString(), balanceQuanta: quanta(balance),
            coversWorstCase: balance >= cost.worstCase, predictedAddresses: predict(opts.deployer, nonce) });
    }
    console.log(JSON.stringify(report, null, 2));
    if (opts.mode !== 'send') return;

    if (report.blocked) throw new Error(`Refusing to send: ${report.blocked}`);
    for (const flag of ['deployer', 'bootstrap', 'operator', 'feeRecipient']) {
        if (!opts[flag]) throw new Error(`--send needs --${flag.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`);
    }
    if (!report.coversWorstCase) throw new Error('Deployer balance does not cover the worst-case cost');
    const { Web3 } = require('@theqrl/web3');
    const { loadDeployer } = require('./lib/loadDeployer');
    const web3 = new Web3(new Web3.providers.HttpProvider(opts.rpc, { providerOptions: { redirect: 'error' } }));
    const account = loadDeployer(web3, process.env.TESTNET_SEED);
    if (account.address.toLowerCase() !== opts.deployer.toLowerCase()) throw new Error('TESTNET_SEED belongs to another address');
    const addresses = report.predictedAddresses;
    const args = constructors(addresses, bootstrap, config);
    let nonce = BigInt(report.nonce);
    const record = { status: 'partial', network: network.name, chainId: network.chainId, deployer: opts.deployer, addresses,
        startNonce: nonce.toString(), nextNonce: nonce.toString(), transactions: {} };
    for (const name of GRAPH) {
        const artifact = { abi: read(path.join(build, `${name}.abi`)), bytecode: `0x${fs.readFileSync(path.join(build, `${name}.bin`), 'utf8').trim()}` };
        const data = new web3.qrl.Contract(artifact.abi).deploy({ data: artifact.bytecode, arguments: args[name] }).encodeABI();
        const signed = await web3.qrl.accounts.signTransaction({ from: account.address, data, nonce, chainId: chainId,
            gas: BigInt(gas[name]) * 12n / 10n, maxFeePerGas: cost.maxFeePerGas, maxPriorityFeePerGas: priorityFee, type: '0x2' }, account.seed);
        let receipt;
        try {
            receipt = await web3.qrl.sendSignedTransaction(signed.rawTransaction);
        } catch (error) {
            record.failed = { name, hash: signed.transactionHash, error: error.message };
            writeDeploymentRecord(recordPath, record);
            throw error;
        }
        const failure = BigInt(receipt.status) !== 1n ? `${name} creation reverted in ${receipt.transactionHash}`
            : receipt.contractAddress.toLowerCase() !== addresses[name].toLowerCase() ? `${name} landed at an unpredicted address` : null;
        record.nextNonce = (nonce + 1n).toString();
        if (failure) {
            record.failed = { name, hash: receipt.transactionHash, error: failure };
            writeDeploymentRecord(recordPath, record);
            throw new Error(failure);
        }
        record.transactions[name] = { hash: receipt.transactionHash, block: BigInt(receipt.blockNumber).toString(), gasUsed: BigInt(receipt.gasUsed).toString() };
        if (name === GRAPH.at(-1)) record.status = 'complete';
        writeDeploymentRecord(recordPath, record);
        console.log(`${name} ${addresses[name]} ${receipt.transactionHash}`);
        nonce += 1n;
    }
}

if (require.main === module) {
    main().catch(error => { console.error(error.message); process.exit(1); });
}

module.exports = { GRAPH, predict, constructors };
