#!/usr/bin/env node
'use strict';
// Creates the throwaway accounts of one private QuantaPool test chain.
// Writes seeds only to the given 0600 file; prints names and addresses only.
const fs = require('node:fs');
const { MLDSA87 } = require('@theqrl/wallet.js');
const [out, ...names] = process.argv.slice(2);
if (!out || names.length === 0) throw new Error('usage: make-accounts.js OUT name...');
if (fs.existsSync(out)) throw new Error(`${out} exists`);
const accounts = names.map(name => {
    const wallet = MLDSA87.newWallet();
    return { name, address: wallet.getAddressStr(), seed: wallet.getHexExtendedSeed() };
});
fs.writeFileSync(out, `${JSON.stringify(accounts, null, 2)}\n`, { mode: 0o600 });
for (const a of accounts) console.log(a.name, a.address);
