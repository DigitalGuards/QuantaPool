#!/usr/bin/env node
'use strict';
// gate.js request-exit [ACTOR]: asks the immutable gate to mark the next funded
// validator for exit (allowed only while the FIFO has unserved requests or in recovery).
const L = require('./lib');

async function main() {
    const [cmd, actor = 'actor'] = process.argv.slice(2);
    if (cmd !== 'request-exit') throw new Error('usage: gate.js request-exit [ACTOR]');
    const d = L.deployment();
    const gate = L.contract('NativeValidatorGate');
    const data = gate.methods.requestNextExit().encodeABI();
    const failure = await L.preflight(actor, d.addresses.NativeValidatorGate, data);
    if (failure) throw new Error(`requestNextExit preflight: ${failure}`);
    const r = await L.send('gate requestNextExit', actor, { to: d.addresses.NativeValidatorGate, data });
    const events = await gate.getPastEvents('ValidatorExitRequested', { fromBlock: Number(r.block), toBlock: Number(r.block) });
    const index = events.map(e => String(e.returnValues.validatorIndex)).join(',');
    L.milestone(`gate.requestNextExit: validator ${index} marked for exit, tx ${r.hash} block ${r.block} gas ${r.gasUsed}`);
}
main().catch(error => { console.error(error.message); process.exit(1); });
