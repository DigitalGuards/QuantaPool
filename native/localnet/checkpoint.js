#!/usr/bin/env node
'use strict';
// One complete portfolio checkpoint at the finality verifier's current root,
// then ledger settlement (admissions, FIFO) through the immutable executor.
//   checkpoint.js [--hold] [--admit] [--label TEXT]
// --hold keeps the finality keeper paused afterwards (admission needs the
// settled root to stay current); --admit then funds the prepared validator.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const L = require('./lib');

const pauseFile = path.join(L.runDir, 'keeper.pause');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const header = h => ({ slot: h.slot, proposerIndex: h.proposerIndex, parentRoot: h.parentRoot, stateRoot: h.stateRoot, bodyRoot: h.bodyRoot });
const witness = v => Object.fromEntries(Object.entries(v).filter(([k]) => !['publicKey', 'balanceShor'].includes(k)));
const hex = n => `0x${BigInt(n).toString(16)}`;

async function pauseKeeper() {
    fs.writeFileSync(pauseFile, new Date().toISOString());
    const since = Date.now();
    for (let i = 0; i < 120; i++) {
        try {
            const s = L.read(path.join(L.runDir, 'keeper-status.json'));
            if (s.action === 'paused' && Date.parse(s.time) > since) return;
        } catch { /* keeper writes atomically enough */ }
        await sleep(1000);
    }
    throw new Error('keeper did not pause');
}
const resumeKeeper = () => { if (fs.existsSync(pauseFile)) fs.unlinkSync(pauseFile); };

// Waits until the verifier's finalized slot is past the newest journaled user or
// operator transaction, so the checkpoint covers it (the keeper trails beacon finality).
async function waitCovered() {
    let newest = 0;
    for (const line of fs.readFileSync(path.join(L.runDir, 'transactions.jsonl'), 'utf8').split('\n')) {
        if (!line) continue;
        const r = JSON.parse(line);
        if (r.block && !['keeper', 'actor'].includes(r.actor)) newest = Math.max(newest, Number(r.block));
    }
    const portfolio = L.contract('NativePortfolioVerifier');
    const snapshots = Number(await portfolio.methods.snapshotId().call());
    const previous = snapshots === 0 ? Number(await portfolio.methods.initialSlot().call())
        : await portfolio.methods.latestSnapshot().call().then(v => Number(v.slot ?? v[0]));
    let slot = previous;
    // Transactions from outside the journal (a wallet page) are covered by waiting past the head at start.
    newest = Math.max(newest, Number(BigInt(await L.rpc('qrl_blockNumber'))));
    if (newest > 0) {
        const block = await L.rpc('qrl_getBlockByNumber', [`0x${newest.toString(16)}`, false]);
        slot = Math.max(slot, Math.floor((Number(BigInt(block.timestamp)) - L.network.genesisTime) / L.network.secondsPerSlot));
    }
    const finality = L.contract('NativeFinalityVerifier');
    for (let i = 0; Number(await finality.methods.finalizedSlot().call()) <= slot; i++) {
        if (i === 0) L.log(`waiting for verified finality past slot ${slot} (block ${newest})`);
        if (i > 200) throw new Error(`verified finality did not pass slot ${slot}`);
        await sleep(6000);
    }
}

async function drainStage(pool, label, records) {
    const d = L.deployment();
    for (let guard = 0; guard < 10 && Number(await pool.methods.stage().call()) !== 0; guard++) {
        const stage = Number(await pool.methods.stage().call());
        const method = stage === 1 ? 'activateDeposits' : 'processQueue';
        records.push(await L.send(`${label} ${method}`, 'actor', { to: d.addresses.NativeQrlPool, data: pool.methods[method](32).encodeABI() }));
    }
}

async function sendBatch(label, items) {
    // Pipelines up to three dependent executor calls with fixed gas, then confirms in order.
    const results = [];
    for (let i = 0; i < items.length; i += 3) {
        const sent = [];
        for (const item of items.slice(i, i + 3)) sent.push(await L.send(item.name, 'actor', { ...item.tx, wait: false }));
        for (const r of sent) results.push(await L.confirm({ ...r, name: `${label}` }));
    }
    return results;
}

// Walks the finalized blocks back to the previous snapshot and settles the pool.
async function appendBlocks(label, flows, records) {
    const executor = L.contract('NativeCheckpointExecutor');
    const blocks = flows.map(b => ({ ...b, header: header(b.header) }));
    const groups = [];
    for (let i = 0; i < blocks.length; i += 4) groups.push(blocks.slice(i, i + 4));
    const calls = [];
    for (let i = 0; i < Math.max(groups.length, 1); i += 3) {
        const chunk = groups.slice(i, i + 3);
        const finish = i + 3 >= groups.length;
        const data = executor.methods.appendAndSettle(chunk, finish).encodeABI();
        assert((data.length - 2) / 2 < 120000, 'executor calldata too large');
        calls.push({ name: `${label} appendAndSettle ${i}${finish ? ' finish' : ''}`, tx: { to: L.deployment().addresses.NativeCheckpointExecutor, data, gas: finish ? 14_000_000n : 6_000_000n } });
    }
    records.push(...await sendBatch(`${label} blocks`, calls));
}

async function appendValidators(label, validators, from, records) {
    const portfolio = L.contract('NativePortfolioVerifier');
    for (let i = from; i < validators.length; i += 4) {
        records.push(await L.send(`${label} appendValidators ${i}`, 'actor', { to: L.deployment().addresses.NativePortfolioVerifier,
            data: portfolio.methods.appendValidators(validators.slice(i, i + 4).map(witness)).encodeABI(), gas: 3_000_000n }));
    }
}

// A run that stopped in the middle of a checkpoint left it open on chain, and the
// verifier takes no new one until it is complete. Continues from its own progress.
async function finishOpen(stopSlot, indices) {
    const portfolio = L.contract('NativePortfolioVerifier');
    const open = await portfolio.methods.checkpointProgress().call();
    if (!open.active) return;
    const to = L.deployment().addresses.NativePortfolioVerifier;
    const abort = portfolio.methods.abortStaleCheckpoint().encodeABI();
    if (await L.preflight('actor', to, abort) === null) {
        await L.send('abortStaleCheckpoint', 'actor', { to, data: abort });
        L.milestone(`checkpoint ${open.slot} was too old after a restart and is dropped`);
        return;
    }
    const slot = Number(open.slot);
    const flows = L.tool(['flow', '-from', String(stopSlot + 1), '-to', String(slot)]).reverse();
    const done = flows.findIndex(b => b.header.parentRoot.toLowerCase() === open.nextHeaderRoot.toLowerCase()) + 1;
    L.log(`finishing the open checkpoint ${slot}: ${open.validatorCursor} of ${open.registeredCount} validators, ${done} of ${flows.length} blocks were in`);
    const records = [];
    if (Number(open.validatorCursor) < Number(open.registeredCount)) {
        const w = L.tool(['state', '-slot', String(slot), '-indices', indices.slice(0, Number(open.registeredCount)).join(',')]).witness;
        await appendValidators('reopened', w.validators, Number(open.validatorCursor), records);
    }
    await appendBlocks('reopened', flows.slice(done), records);
    await drainStage(L.contract('NativeQrlPool'), 'reopened', records);
    L.milestone(`checkpoint ${slot} finished after a restart in ${records.length} transactions`);
}

async function checkpoint({ hold = false, admit = false, label = 'checkpoint', key = 'validator' } = {}) {
    const d = L.deployment();
    const finality = L.contract('NativeFinalityVerifier');
    const portfolio = L.contract('NativePortfolioVerifier');
    const pool = L.contract('NativeQrlPool');
    const registered = async () => {
        const count = Number(await portfolio.methods.registryCount().call());
        const indices = [];
        for (let i = 0; i < count; i++) indices.push(Number((await portfolio.methods.registeredValidator(i).call()).index));
        return indices;
    };
    const previousSlot = async () => Number(Number(await portfolio.methods.snapshotId().call()) === 0
        ? await portfolio.methods.initialSlot().call() : (await portfolio.methods.latestSnapshot().call()).slot);
    resumeKeeper();
    await finishOpen(await previousSlot(), await registered());
    await waitCovered();
    await pauseKeeper();
    const started = Date.now();
    try {
        const slot = Number(await finality.methods.finalizedSlot().call());
        const stateRoot = await finality.methods.finalizedStateRoot().call();
        const stopSlot = await previousSlot();
        assert(slot > stopSlot, `finality ${slot} has not advanced past ${stopSlot}`);
        const indices = await registered();
        let candidate = null;
        if (admit) {
            const keys = L.read(path.join(L.runDir, `${key}-deposits.json`));
            const v = await L.beacon(`/qrl/v1/beacon/states/${slot}/validators/${keys.bootstrap.publicKey}`);
            candidate = Number(v.data.index);
        }
        const exported = L.tool(['state', '-slot', String(slot), '-indices', [...indices, ...(candidate === null ? [] : [candidate])].join(',')]);
        const w = exported.witness;
        assert.equal(w.stateRoot.toLowerCase(), stateRoot.toLowerCase(), 'exported state differs from the authenticated root');
        const proof = await L.rpc('qrl_getProof', [d.addresses.NativeQrlPool, [], hex(w.executionBlock)]);
        const cash = { executionStateRoot: w.executionStateRoot, executionBlock: w.executionBlock, executionDepositIndex: w.executionDepositIndex,
            executionStateRootBranch: w.executionStateRootBranch, executionBlockBranch: w.executionBlockBranch,
            executionDepositIndexBranch: w.executionDepositIndexBranch, accountProof: proof.accountProof };
        const flows = L.tool(['flow', '-from', String(stopSlot + 1), '-to', String(slot)]).reverse();
        assert.equal(flows[0].header.slot, String(slot), 'finalized header must be occupied');
        L.log(`${label}: finalized ${slot}, cutoff block ${w.executionBlock}, ${indices.length} validators, ${flows.length} blocks back to ${stopSlot}`);
        const records = [];
        await drainStage(pool, `${label} leftover`, records);
        records.push(await L.send(`${label} beginCheckpoint ${slot}`, 'actor', { to: d.addresses.NativePortfolioVerifier,
            data: portfolio.methods.beginCheckpoint(cash).encodeABI(), gas: 3_000_000n }));
        await appendValidators(label, w.validators.slice(0, indices.length), 0, records);
        await appendBlocks(label, flows, records);
        await drainStage(pool, label, records);
        const gas = records.reduce((s, r) => s + BigInt(r.gasUsed || 0), 0n);
        const snapshot = await portfolio.methods.latestSnapshot().call();
        const summary = { label, finalizedSlot: slot, executionBlock: w.executionBlock, blocks: flows.length, validators: indices.length,
            txs: records.length, gas: gas.toString(), seconds: Math.round((Date.now() - started) / 1000),
            snapshotId: String(await portfolio.methods.snapshotId().call()), cash: String(snapshot.cash ?? snapshot[3]),
            validatorBalance: String(snapshot.validatorBalance ?? snapshot[4]), cumulativeWithdrawals: String(snapshot.cumulativeWithdrawals ?? snapshot[5]),
            riskAssets: String(await pool.methods.riskAssets().call()), pendingTotal: String(await pool.methods.pendingTotal().call()),
            claimReserve: String(await pool.methods.claimReserve().call()), feeReserve: String(await pool.methods.feeReserve().call()),
            queueHead: String(await pool.methods.queueHead().call()), requestCount: String(await pool.methods.requestCount().call()),
            freeCash: String(await pool.methods.freeCash().call()), lastHash: records.at(-1).hash, lastBlock: records.at(-1).block };
        fs.appendFileSync(path.join(L.runDir, 'checkpoints.jsonl'), `${JSON.stringify(summary)}\n`);
        L.log(JSON.stringify(summary));
        if (admit) await admitValidator(candidate, slot, w.validators[indices.length], key);
        return summary;
    } finally {
        if (!hold) resumeKeeper();
    }
}

async function admitValidator(index, slot, validatorWitness, key) {
    const d = L.deployment();
    const gate = L.contract('NativeValidatorGate');
    const keys = L.read(path.join(L.runDir, `${key}-deposits.json`));
    const bootstrap = L.read(path.join(L.runDir, 'bootstrap.json'));
    const exit = L.tool(['exit', '-dir', path.join(L.state, 'chain', key), '-index', String(index), '-gvr', bootstrap.genesisValidatorsRoot]);
    fs.writeFileSync(path.join(L.runDir, `${key}-public-exit.json`), `${JSON.stringify({ ...exit, exportedAt: new Date().toISOString(), finalizedSlot: slot })}\n`);
    const data = gate.methods.admitAndFundValidator(witness(validatorWitness), keys.topup, exit.signature).encodeABI();
    const failure = await L.preflight('actor', d.addresses.NativeValidatorGate, data);
    if (failure) { L.milestone(`admission preflight at finalized ${slot} REVERTS (read-only qrl_call): ${failure}`); throw new Error(`validator ${index} not funded: ${failure}`); }
    const r = await L.send('admitAndFundValidator', 'actor', { to: d.addresses.NativeValidatorGate, data, gas: 15_000_000n });
    L.milestone(`(c) validator ${index} admitted and funded: tx ${r.hash} block ${r.block} gas ${r.gasUsed}; 2,000 operator capital adopted, 38,000 Quanta sent from the pool to the canonical deposit contract; public epoch-0 exit stored (run/${key}-public-exit.json)`);
    return r;
}

if (require.main === module) {
    const args = process.argv.slice(2);
    if (args.includes('--resume')) { resumeKeeper(); process.exit(0); }
    const label = args.includes('--label') ? args[args.indexOf('--label') + 1] : 'checkpoint';
    const key = args.includes('--key') ? args[args.indexOf('--key') + 1] : 'validator';
    checkpoint({ hold: args.includes('--hold'), admit: args.includes('--admit'), label, key })
        .then(() => process.exit(0)).catch(error => { console.error(error); resumeKeeper(); process.exit(1); });
}
module.exports = { checkpoint, pauseKeeper, resumeKeeper };
