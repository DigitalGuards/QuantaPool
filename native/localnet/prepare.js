#!/usr/bin/env node
'use strict';
// The operator's own 2,000 Quanta preparation through the immutable gate.
// Makes one fresh validator key in chain/validator (0700), signs the
// bootstrap and top-up deposit messages bound to the deployed pool, and
// sends gate.bootstrapValidator from the operator account.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const L = require('./lib');

async function main() {
    const d = L.deployment();
    const keyName = process.argv[2] || 'validator';
    assert(/^validator[0-9]*$/.test(keyName));
    const keyDir = path.join(L.state, 'chain', keyName);
    if (!fs.existsSync(keyDir)) L.tool(['key', '-dir', keyDir]);
    const deposits = L.tool(['deposits', '-dir', keyDir, '-recipient', d.addresses.NativeQrlPool]);
    fs.writeFileSync(path.join(L.runDir, `${keyName}-deposits.json`), `${JSON.stringify(deposits, null, 1)}\n`);
    const gate = L.contract('NativeValidatorGate');
    const data = gate.methods.bootstrapValidator(deposits.bootstrap).encodeABI();
    const value = 2000n * 10n ** 18n;
    const failure = await L.preflight('operator', d.addresses.NativeValidatorGate, data, value);
    assert.equal(failure, null, `bootstrap preflight: ${failure}`);
    const receipt = await L.send(`operator bootstrapValidator 2,000 (${keyName})`, 'operator', { to: d.addresses.NativeValidatorGate, data, value });
    L.milestone(`operator 2,000 Quanta preparation sent through the gate: tx ${receipt.hash} block ${receipt.block} gas ${receipt.gasUsed}; ${keyName} key ${deposits.bootstrap.publicKey.slice(0, 18)}...`);
}
main().catch(error => { console.error(error); process.exit(1); });
