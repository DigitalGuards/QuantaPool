'use strict';
// Shared helpers for the private QuantaPool lifecycle chain. Every helper
// refuses any chain other than the one named in QP_LOCALNET_STATE/network.json
// and any RPC that is not on 127.0.0.1. Keys come only from that state
// folder's throwaway accounts.json; no ambient seed is read.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { Web3 } = require('@theqrl/web3');

const root = path.resolve(__dirname, '../..');
const state = process.env.QP_LOCALNET_STATE;
assert(state && fs.existsSync(path.join(state, 'network.json')), 'set QP_LOCALNET_STATE to the chain state folder');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const json = value => JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v);
const network = read(path.join(state, 'network.json'));
assert(network.chainId !== 32382 && /^http:\/\/127\.0\.0\.1:\d+$/.test(network.rpc) && /^http:\/\/127\.0\.0\.1:\d+$/.test(network.beacon),
    'private loopback chain only');
const web3 = new Web3(new Web3.providers.HttpProvider(network.rpc));
const runDir = path.join(state, 'run');
fs.mkdirSync(runDir, { recursive: true });
const journal = path.join(runDir, 'transactions.jsonl');
// Signed transactions wait here from before they are sent until they are
// confirmed; run/steps holds the finished steps of run.sh (see settle.js).
const sentDir = path.join(runDir, 'sent');
const stepsDir = path.join(runDir, 'steps');
fs.mkdirSync(sentDir, { recursive: true });
fs.mkdirSync(stepsDir, { recursive: true });
const sentFile = record => path.join(sentDir, `${record.actor}-${record.nonce}.json`);
const log = (...args) => console.log(new Date().toISOString().slice(11, 19), ...args);

async function rpc(method, params = []) {
    const response = await fetch(network.rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    const value = await response.json();
    if (value.error) { const e = new Error(`${method}: ${value.error.message}`); e.data = value.error.data; e.refused = true; throw e; }
    return value.result;
}
async function beacon(p) {
    const response = await fetch(network.beacon + p);
    if (!response.ok) throw new Error(`beacon ${p}: ${response.status}`);
    return response.json();
}
const accounts = Object.fromEntries(read(path.join(state, 'chain/accounts.json')).map(a => [a.name, a]));
const signers = {};
function signer(name) {
    if (!signers[name]) {
        const entry = accounts[name];
        assert(entry, `unknown account ${name}`);
        const account = web3.qrl.accounts.seedToAccount(entry.seed);
        assert.equal(account.address.toLowerCase(), entry.address.toLowerCase());
        signers[name] = { address: entry.address, seed: entry.seed, nonce: null };
    }
    return signers[name];
}
const address = name => accounts[name].address;
const artifact = name => ({ abi: read(path.join(root, 'build/native', `${name}.abi`)),
    bytecode: `0x${fs.readFileSync(path.join(root, 'build/native', `${name}.bin`), 'utf8').trim()}` });
const deployment = () => read(path.join(state, 'run/deployment.json'));
const contract = (name, at) => new web3.qrl.Contract(artifact(name).abi, at || deployment().addresses[name]);

let chainChecked = false;
async function checkChain() {
    if (chainChecked) return;
    assert.equal(BigInt(await rpc('qrl_chainId')), BigInt(network.chainId));
    assert(network.executionGenesisHash, 'network.json has no genesis hash: start the chain with chain.sh up');
    const genesis = await rpc('qrl_getBlockByNumber', ['0x0', false]);
    assert.equal(genesis.hash.toLowerCase(), network.executionGenesisHash.toLowerCase());
    chainChecked = true;
}

// Signs and sends; returns the receipt. gas: explicit, else estimate*1.3+100k.
async function send(name, actor, { to = null, data = '0x', value = 0n, gas = null, wait = true }) {
    await checkChain();
    const s = signer(actor);
    if (s.nonce === null) s.nonce = BigInt(await rpc('qrl_getTransactionCount', [s.address, 'pending']));
    const tx = { from: s.address, data, value: `0x${BigInt(value).toString(16)}` };
    if (to) tx.to = to;
    let limit = gas;
    if (limit === null) {
        const estimate = BigInt(await rpc('qrl_estimateGas', [tx]));
        limit = estimate * 13n / 10n + 100000n;
    }
    const latest = await rpc('qrl_getBlockByNumber', ['latest', false]);
    if (BigInt(limit) > BigInt(latest.gasLimit)) limit = BigInt(latest.gasLimit) - 1000n;
    const tip = 1000000000n;
    const maxFee = BigInt(latest.baseFeePerGas) * 2n + tip;
    const nonce = s.nonce;
    const signed = await web3.qrl.accounts.signTransaction({ ...tx, gas: BigInt(limit), nonce, chainId: BigInt(network.chainId),
        maxFeePerGas: maxFee, maxPriorityFeePerGas: tip, type: '0x2' }, s.seed);
    const record = { name, actor, from: s.address, to, value: BigInt(value).toString(), hash: signed.transactionHash, nonce: nonce.toString(),
        gasLimit: String(limit), sent: new Date().toISOString(), ...(process.env.QP_STEP ? { step: process.env.QP_STEP } : {}) };
    const file = sentFile(record);
    fs.writeFileSync(`${file}.new`, json({ record, raw: signed.rawTransaction }));
    fs.renameSync(`${file}.new`, file);
    try {
        assert.equal(await rpc('qrl_sendRawTransaction', [signed.rawTransaction]), record.hash);
    } catch (error) {
        if (error.refused) fs.unlinkSync(file);
        throw error;
    }
    s.nonce += 1n;
    if (!wait) { fs.appendFileSync(journal, `${json({ ...record, pending: true })}\n`); return record; }
    return confirm(record);
}
async function confirm(record, timeoutMs = 180000) {
    const start = Date.now();
    for (;;) {
        const receipt = await rpc('qrl_getTransactionReceipt', [record.hash]);
        if (receipt) {
            const out = { ...record, block: BigInt(receipt.blockNumber).toString(), status: BigInt(receipt.status).toString(),
                gasUsed: BigInt(receipt.gasUsed).toString(), effectiveGasPrice: BigInt(receipt.effectiveGasPrice).toString(),
                fee: (BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice)).toString(), contractAddress: receipt.contractAddress || null };
            const known = fs.existsSync(journal) && fs.readFileSync(journal, 'utf8').split('\n').some(l => l.includes(record.hash) && l.includes('"gasUsed"'));
            if (!known) fs.appendFileSync(journal, `${json(out)}\n`);
            if (record.step && out.status === '1') fs.writeFileSync(path.join(stepsDir, record.step), `${record.hash}\n`);
            fs.rmSync(sentFile(record), { force: true });
            if (out.status !== '1') { const e = new Error(`${record.name} reverted in ${record.hash} (block ${out.block})`); e.receipt = out; throw e; }
            return out;
        }
        if (Date.now() - start > timeoutMs) throw new Error(`${record.name} not mined after ${timeoutMs} ms: ${record.hash}`);
        await new Promise(r => setTimeout(r, 500));
    }
}
// Read-only preflight: the error message of a reverting call, else null.
async function preflight(actor, to, data, value = 0n) {
    try {
        await rpc('qrl_call', [{ from: address(actor), to, data, value: `0x${BigInt(value).toString(16)}`, gas: '0x2faf080' }, 'latest']);
        return null;
    } catch (error) { return error.message; }
}
function tool(args) {
    return JSON.parse(execFileSync(path.join(state, 'bin/localnet'), [...args, '-beacon', network.beacon,
        '-config', path.join(state, network.config)], { encoding: 'utf8', maxBuffer: 256 << 20 }));
}
async function headSlot() { return Number((await beacon('/qrl/v1/beacon/headers/head')).data.header.message.slot); }
const nowSlot = () => Math.floor((Date.now() / 1000 - network.genesisTime) / network.secondsPerSlot);
function milestone(text) {
    const line = `- ${execFileSync('date', ['+%F %T %Z'], { encoding: 'utf8' }).trim()} ${text}\n`;
    fs.appendFileSync(path.join(state, 'LIFECYCLE.md'), line);
    log(text);
}
module.exports = { root, state, network, web3, rpc, beacon, read, json, log, send, confirm, preflight, tool, contract, artifact,
    address, accounts, signer, deployment, headSlot, nowSlot, milestone, checkChain, runDir, sentDir };
