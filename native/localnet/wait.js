#!/usr/bin/env node
'use strict';
// Waits for a chain condition, printing one line when it holds.
//   wait.js slot N                         head slot >= N
//   wait.js finalized-slot N               beacon finality >= N
//   wait.js validator KEYNAME STATUS [STATE]  pool key (chain/KEYNAME) reaches STATUS prefix (pending, active, exited, withdrawal_done) in STATE (head or finalized)
//   wait.js balance-above KEYNAME QUANTA [STATE]
const path = require('node:path');
const L = require('./lib');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function validator(keyName, state) {
    const keys = L.read(path.join(L.runDir, `${keyName}-deposits.json`));
    try { return (await L.beacon(`/qrl/v1/beacon/states/${state}/validators/${keys.bootstrap.publicKey}`)).data; } catch { return null; }
}

async function main() {
    const [what, a, b, c] = process.argv.slice(2);
    for (;;) {
        let done = null;
        if (what === 'slot') { const s = await L.headSlot(); if (s >= Number(a)) done = `head slot ${s}`; }
        else if (what === 'finalized-slot') {
            const f = await L.beacon('/qrl/v1/beacon/states/head/finality_checkpoints');
            const s = Number(f.data.finalized.epoch) * L.network.slotsPerEpoch;
            if (s >= Number(a)) done = `finalized slot ${s}`;
        } else if (what === 'validator') {
            const v = await validator(a, c || 'head');
            if (v && v.status.startsWith(b)) done = `${a} index ${v.index} ${v.status} balance ${v.balance} activation ${v.validator.activation_epoch} exit ${v.validator.exit_epoch} withdrawable ${v.validator.withdrawable_epoch}`;
        } else if (what === 'balance-above') {
            const v = await validator(a, c || 'head');
            const [whole, part = ''] = String(b).split('.');
            const limit = BigInt(whole) * 10n ** 9n + BigInt((part + '000000000').slice(0, 9));
            if (v && BigInt(v.balance) > limit) done = `${a} index ${v.index} balance ${v.balance} shor`;
        } else throw new Error(`unknown condition ${what}`);
        if (done) { L.log(`${what} ${a} ${b || ''}: ${done}`); return; }
        await sleep(3000);
    }
}
main().catch(error => { console.error(error.message); process.exit(1); });
