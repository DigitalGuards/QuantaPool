#!/usr/bin/env node
'use strict';
// Independent exit relay: reads the public epoch-0 exit the gate stored for
// a funded validator and submits it to the beacon node. No validator or
// execution signing key is used.
//   relay-exit.js INDEX
const L = require('./lib');

async function main() {
    const index = process.argv[2];
    const gate = L.contract('NativeValidatorGate');
    const exit = await gate.methods.storedExit(index).call();
    if (!exit.funded) throw new Error(`validator ${index} has no stored exit`);
    const { status } = (await L.beacon(`/qrl/v1/beacon/states/head/validators/${index}`)).data;
    if (!/^active_ongoing/.test(status)) return L.milestone(`validator ${index} is already leaving (${status})`);
    const body = { message: { epoch: String(exit.epoch), validator_index: String(index) }, signature: exit.signature };
    const response = await fetch(`${L.network.beacon}/qrl/v1/beacon/pool/voluntary_exits`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const text = await response.text();
    L.log(`relay exit ${index}: HTTP ${response.status} ${text.slice(0, 300)} (requested on gate: ${exit.requested})`);
    if (!response.ok) process.exit(2);
    L.milestone(`public exit of validator ${index} relayed from gate storage (requested flag ${exit.requested}); beacon accepted HTTP ${response.status}; no signing key used`);
}
main().catch(error => { console.error(error.message); process.exit(1); });
