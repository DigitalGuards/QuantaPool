#!/usr/bin/env node
'use strict';
// Follows up every transaction that was signed but not yet confirmed when the
// last run stopped (run/sent). The same signed bytes are sent again, so none
// can run twice, and a confirmed one marks its step as done. The finality
// keeper is left out: it continues from the verifier's own state.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./lib');

async function main() {
    await L.checkChain();
    const open = fs.readdirSync(L.sentDir).filter(f => f.endsWith('.json') && !f.startsWith('keeper-')).map(f => ({ file: path.join(L.sentDir, f), ...L.read(path.join(L.sentDir, f)) }))
        .sort((a, b) => Number(a.record.nonce) - Number(b.record.nonce));
    for (const { file, record, raw } of open) {
        try { await L.rpc('qrl_sendRawTransaction', [raw]); } catch (error) {
            if (!/already known|nonce too low/.test(error.message)) {
                fs.unlinkSync(file);
                L.log(`${record.name}: never reached the chain (${error.message}); its step runs again`);
                continue;
            }
        }
        try {
            const r = await L.confirm(record);
            L.log(`${record.name}: confirmed in block ${r.block}, sent before the restart`);
        } catch (error) {
            if (!error.receipt) throw error;
            L.log(`${error.message}; its step runs again`);
        }
    }
}
main().catch(error => { console.error(error.message); process.exit(1); });
