#!/usr/bin/env node
'use strict';
// User actions on the deployed pool, one named throwaway account each.
//   pool.js deposit NAME QUANTA | cancel NAME ID | withdraw NAME [QUANTA] | rewards NAME [QUANTA]
//   pool.js claim NAME | claim-fees | request-exit NAME | status
const L = require('./lib');
const Q = 10n ** 18n;
const quanta = v => { const [i, f = ''] = String(v).split('.'); return BigInt(i) * Q + BigInt((f + '0'.repeat(18)).slice(0, 18)); };
const fmt = v => { const n = BigInt(v); const s = n < 0n ? '-' : ''; const a = n < 0n ? -n : n; return `${s}${a / Q}.${(a % Q).toString().padStart(18, '0')}`; };

async function status() {
    const d = L.deployment();
    const pool = L.contract('NativeQrlPool');
    const fields = ['riskAssets', 'totalShares', 'pendingTotal', 'claimReserve', 'feeReserve', 'orphanCash', 'stage', 'queueHead',
        'pendingHead', 'lastCheckpointId', 'lastCheckpointBlock', 'appliedSlot', 'poolStatus', 'poolRecoveryDeadlineSlot', 'freeCash', 'requestCount', 'pendingCount'];
    const out = {};
    for (const f of fields) { try { out[f] = String(await pool.methods[f]().call()); } catch (e) { out[f] = `n/a`; } }
    out.cash = String(BigInt(await L.rpc('qrl_getBalance', [d.addresses.NativeQrlPool, 'latest'])));
    const users = {};
    for (const name of ['A', 'B', 's01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09', 's10', 'operator', 'late', 'L', 'X', 'ui1', 'ui2', 'ui3', 'ui4', 'ui5']) {
        const a = L.address(name);
        const [value, rewards, claimable] = await Promise.all([pool.methods.positionValue(a).call(), pool.methods.rewardValue(a).call(), pool.methods.claimable(a).call()]);
        const p = await pool.methods.getPosition(a).call();
        users[name] = { value: fmt(value), rewards: fmt(rewards), claimable: fmt(claimable), pending: fmt(p.pending ?? 0), shares: String(p.shares ?? p[0]) };
    }
    console.log(JSON.stringify({ pool: out, users }, null, 1));
}

async function main() {
    const [cmd, name, arg] = process.argv.slice(2);
    if (cmd === 'status') return status();
    if (cmd === 'note') return L.milestone(process.argv.slice(3).join(' '));
    if (cmd === 'expect-late') {
        // A late depositor buys at the proved value: at most one base unit of admission rounding.
        const pool = L.contract('NativeQrlPool');
        const value = BigInt(await pool.methods.positionValue(L.address(name)).call());
        const short = quanta(arg) - value;
        if (short < 0n || short > 1n) throw new Error(`${name} value ${fmt(value)} for ${arg} deposited`);
        return L.milestone(`${name} admitted at the proved value: ${arg} Quanta deposited, position ${fmt(value)} (admission rounding ${short} base unit), no earlier rewards`);
    }
    if (cmd === 'exit-all' || cmd === 'claim-all') {
        // exit-all: full withdrawal for every listed holder with shares and no open request.
        // claim-all: claim for every listed holder with something claimable.
        const pool = L.contract('NativeQrlPool');
        const to = L.deployment().addresses.NativeQrlPool;
        for (const who of process.argv.slice(3)) {
            const a = L.address(who);
            const p = await pool.methods.getPosition(a).call();
            if (cmd === 'exit-all' && BigInt(p.shares) > 0n && BigInt(p.activeRequestPlusOne) === 0n) {
                const r = await L.send(`${who} requestWithdrawal all`, who, { to, data: pool.methods.requestWithdrawal(2n ** 256n - 1n).encodeABI() });
                console.log(`${who} requestWithdrawal all block ${r.block}`);
            }
            if (cmd === 'claim-all' && BigInt(await pool.methods.claimable(a).call()) > 0n) {
                const r = await L.send(`${who} claim`, who, { to, data: pool.methods.claim().encodeABI() });
                console.log(`${who} claim block ${r.block}`);
            }
        }
        return;
    }
    if (cmd === 'block-queue') {
        // Full exits in the given order until their value exceeds free cash, so the
        // last of them heads the FIFO unpaid; then one small request queues behind it.
        //   pool.js block-queue BEHIND QUANTA NAME...
        const pool = L.contract('NativeQrlPool');
        const heads = process.argv.slice(5);
        let free = BigInt(await pool.methods.freeCash().call());
        const pending = BigInt(await pool.methods.claimReserve().call());
        let used = 0n; const asked = [];
        const waiting = async who => BigInt((await pool.methods.getPosition(L.address(who)).call()).activeRequestPlusOne) !== 0n;
        for (const head of heads) {
            const value = BigInt(await pool.methods.positionValue(L.address(head)).call());
            if (await waiting(head)) asked.push(`${head} ${fmt(value)} (before a restart)`);
            else {
                const data = pool.methods.requestWithdrawal(2n ** 256n - 1n).encodeABI();
                const r = await L.send(`${head} requestWithdrawal all`, head, { to: L.deployment().addresses.NativeQrlPool, data });
                asked.push(`${head} ${fmt(value)} (block ${r.block})`);
            }
            used += value;
            if (used > free) break;
        }
        if (used <= free) throw new Error(`free cash ${fmt(free)} covers every listed exit`);
        if (await waiting(name)) return L.milestone(`queue built before a restart: full exits ${asked.join(', ')}; ${name} waits behind them`);
        const data = pool.methods.requestWithdrawal(quanta(arg)).encodeABI();
        const r = await L.send(`${name} requestWithdrawal ${arg}`, name, { to: L.deployment().addresses.NativeQrlPool, data });
        return L.milestone(`queue built: free cash ${fmt(free)} (claim reserve ${fmt(pending)}); full exits ${asked.join(', ')}; then ${name} asks ${arg} at block ${r.block}`);
    }
    if (cmd === 'expect-reward') {
        const pool = L.contract('NativeQrlPool');
        const reward = BigInt(await pool.methods.rewardValue(L.address(name)).call());
        if (reward <= 0n) throw new Error(`${name} has no reward yet`);
        return L.milestone(`${name} reward ${fmt(reward)} Quanta proved on chain`);
    }
    if (cmd === 'funded') {
        console.log(String(await L.contract('NativeValidatorGate').methods.fundingCount().call()));
        return;
    }
    if (cmd === 'expect-blocked') {
        // The FIFO head is larger than free cash and the request behind it cannot pass.
        const pool = L.contract('NativeQrlPool');
        const [head, count, free, behind] = await Promise.all([pool.methods.queueHead().call(), pool.methods.requestCount().call(),
            pool.methods.freeCash().call(), pool.methods.claimable(L.address(name)).call()]);
        const claim = await L.preflight(name, L.deployment().addresses.NativeQrlPool, pool.methods.claim().encodeABI());
        if (!(BigInt(head) < BigInt(count)) || BigInt(behind) !== 0n || !claim) throw new Error(`queue not blocked: head ${head} of ${count}, ${name} claimable ${behind}`);
        return L.milestone(`FIFO head blocked: request ${head} of ${count} waits with free cash ${fmt(free)}; ${name} behind it has 0 claimable and its claim reverts (${claim})`);
    }
    const d = L.deployment();
    const pool = L.contract('NativeQrlPool');
    const to = d.addresses.NativeQrlPool;
    let data; let value = 0n; let label;
    if (cmd === 'deposit') { data = pool.methods.deposit().encodeABI(); value = quanta(arg); label = `${name} deposit ${arg}`; }
    else if (cmd === 'cancel') { data = pool.methods.cancelPending(arg).encodeABI(); label = `${name} cancelPending ${arg}`; }
    else if (cmd === 'withdraw') { data = pool.methods.requestWithdrawal(arg ? quanta(arg) : 2n ** 256n - 1n).encodeABI(); label = `${name} requestWithdrawal ${arg || 'all'}`; }
    else if (cmd === 'rewards') { data = pool.methods.requestRewards(arg ? quanta(arg) : 2n ** 256n - 1n).encodeABI(); label = `${name} requestRewards ${arg || 'all'}`; }
    else if (cmd === 'cancel-request') { data = pool.methods.cancelRequest().encodeABI(); label = `${name} cancelRequest`; }
    else if (cmd === 'claim') { data = pool.methods.claim().encodeABI(); label = `${name} claim`; }
    else if (cmd === 'claim-fees') { data = pool.methods.claimFees().encodeABI(); label = 'claimFees'; }
    else throw new Error(`unknown command ${cmd}`);
    const actor = cmd === 'claim-fees' ? (name || 'fee') : name;
    // A checkpoint in staging closes normal actions for a minute; wait it out.
    let failure;
    for (let i = 0; i < 40; i++) {
        failure = await L.preflight(actor, to, data, value);
        if (!failure || !/normal actions unavailable|checkpoint staging/.test(failure)) break;
        await new Promise(r => setTimeout(r, 6000));
    }
    if (failure) throw new Error(`${label} preflight: ${failure}`);
    const r = await L.send(label, actor, { to, data, value });
    console.log(JSON.stringify({ label, hash: r.hash, block: r.block, gasUsed: r.gasUsed, fee: r.fee }));
}
main().catch(error => { console.error(error.message); process.exit(1); });
