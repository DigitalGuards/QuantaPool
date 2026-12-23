#!/usr/bin/env node
'use strict';
// Keeps the deployed NativeFinalityVerifier current with genuine sync-committee
// certificates from the private chain: 86 authenticated seats per update,
// at least one update per committee period. Account "keeper" pays the gas.
// A file run/keeper.pause holds it (the checkpoint driver uses that).
const fs = require('node:fs');
const path = require('node:path');
const L = require('./lib');

const PERIOD = 64;
const pauseFile = path.join(L.runDir, 'keeper.pause');
const statusFile = path.join(L.runDir, 'keeper-status.json');
const once = process.argv.includes('--once');
const header = h => ({ slot: h.slot, proposerIndex: h.proposer_index, parentRoot: h.parent_root, stateRoot: h.state_root, bodyRoot: h.body_root });

async function finalizedEpochAt(slot) {
    try { return Number((await L.beacon(`/qrl/v1/beacon/states/${slot}/finality_checkpoints`)).data.finalized.epoch); } catch { return null; }
}
async function occupied(slot) {
    try { const h = await L.beacon(`/qrl/v1/beacon/headers/${slot}`); return h.data.header.message.slot === String(slot); } catch { return false; }
}

async function candidate(contractSlot, contractPeriod) {
    const head = await L.headSlot();
    for (let s = head - 1; s > head - 2 * PERIOD && s > 0; s--) {
        const period = Math.floor((s + 1) / PERIOD);
        if (period !== contractPeriod && period !== contractPeriod + 1) continue;
        const epoch = await finalizedEpochAt(s);
        if (epoch === null) continue;
        const finalized = epoch * 8;
        if (finalized <= contractSlot || Math.floor(finalized / PERIOD) !== period) continue;
        if (!(await occupied(s)) || !(await occupied(s + 1)) || !(await occupied(finalized))) continue;
        return { slot: s, finalized, period };
    }
    return null;
}

async function step(verifier, address) {
    const contractSlot = Number(await verifier.methods.finalizedSlot().call());
    const contractPeriod = Number(await verifier.methods.currentPeriod().call());
    const head = await L.headSlot();
    const beaconFinal = Number((await L.beacon('/qrl/v1/beacon/states/head/finality_checkpoints')).data.finalized.epoch) * 8;
    // Update when finality moved 16+ slots, or when the period is about to roll.
    const due = beaconFinal - contractSlot >= 16 || Math.floor((head + 8) / PERIOD) > contractPeriod;
    if (!due) return { contractSlot, contractPeriod, head, beaconFinal, action: 'idle' };
    const c = await candidate(contractSlot, contractPeriod);
    if (!c) return { contractSlot, contractPeriod, head, beaconFinal, action: 'no candidate' };
    const u = L.tool(['update', '-slot', String(c.slot)]);
    if (u.votes.length < 86) return { action: `only ${u.votes.length} seats signed at ${c.slot}` };
    const args = [header(u.attestedHeader), header(u.finalizedHeader), u.finalityBranch, u.finalizedNextCommittee.root, u.finalizedNextCommittee.branch];
    const id = await verifier.methods.proposalId(args[0], args[1], args[3]).call();
    const records = [];
    records.push(await L.send(`finality begin ${c.slot}`, 'keeper', { to: address, data: verifier.methods.beginUpdate(...args).encodeABI(), gas: 2_500_000n, wait: false }));
    const votes = u.votes.slice(0, 86);
    for (let at = 0; at < votes.length; at += 12) {
        records.push(await L.send(`finality submit ${c.slot} ${at}`, 'keeper', { to: address, data: verifier.methods.submit(id, votes.slice(at, at + 12)).encodeABI(), gas: 7_000_000n, wait: false }));
    }
    records.push(await L.send(`finality finalize ${c.slot}`, 'keeper', { to: address, data: verifier.methods.finalize(id).encodeABI(), gas: 1_000_000n, wait: false }));
    const results = [];
    for (const r of records) {
        try { results.push(await L.confirm({ ...r, name: `finality ${c.slot}`, actor: 'keeper' })); }
        catch (error) { results.push({ hash: r.hash, error: error.message }); }
    }
    const after = Number(await verifier.methods.finalizedSlot().call());
    const gas = results.reduce((sum, r) => sum + BigInt(r.gasUsed || 0), 0n);
    return { contractSlot: after, period: c.period, attested: c.slot, finalized: c.finalized, txs: results.length,
        failed: results.filter(r => r.error || r.status !== '1').length, gas: gas.toString(), action: after === c.finalized ? 'updated' : 'update failed' };
}

async function main() {
    const address = L.deployment().addresses.NativeFinalityVerifier;
    const verifier = L.contract('NativeFinalityVerifier', address);
    for (;;) {
        let result;
        // A pause older than 15 minutes is a checkpoint run that was killed; finality must not stall for it.
        const paused = fs.existsSync(pauseFile) && Date.now() - fs.statSync(pauseFile).mtimeMs < 15 * 60 * 1000;
        if (paused) result = { action: 'paused' };
        else {
            try { result = await step(verifier, address); }
            catch (error) { result = { action: 'error', error: error.message.slice(0, 300) }; L.signer('keeper').nonce = null; }
        }
        result.time = new Date().toISOString();
        fs.writeFileSync(statusFile, `${JSON.stringify(result)}\n`);
        if (result.action !== 'idle' && result.action !== 'paused') L.log(JSON.stringify(result));
        if (once) return;
        await new Promise(r => setTimeout(r, 6000));
    }
}
main().catch(error => { console.error(error); process.exit(1); });
