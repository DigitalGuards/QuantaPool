#!/usr/bin/env node
'use strict';
// Read-only reconciliation from chain state only: genesis and current
// balances, every transaction each account sent (value and gas), pool events,
// execution-layer withdrawals to the pool and proposer tips. Base units.
//   report.js [--markdown FILE]
const fs = require('node:fs');
const path = require('node:path');
const L = require('./lib');
const Q = 10n ** 18n;
const fmt = v => { const n = BigInt(v); const s = n < 0n ? '-' : ''; const a = n < 0n ? -n : n; return `${s}${a / Q}.${(a % Q).toString().padStart(18, '0')}`; };
const lc = a => String(a).toLowerCase();

async function main() {
    const d = L.deployment();
    const poolAddress = d.addresses.NativeQrlPool;
    const pool = L.contract('NativeQrlPool');
    const gate = L.contract('NativeValidatorGate');
    const latest = Number(BigInt(await L.rpc('qrl_blockNumber')));
    const names = ['A', 'B', 's01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09', 's10', 'operator', 'late', 'L', 'X', 'ui1', 'ui2', 'ui3', 'ui4', 'ui5', 'fee'];
    const byAddress = Object.fromEntries(Object.entries(L.accounts).map(([n, a]) => [lc(a.address), n]));
    const rows = Object.fromEntries(Object.keys(L.accounts).map(n => [n, { sent: 0n, gas: 0n, txs: 0, reverted: 0, tips: 0n }]));
    let poolWithdrawals = 0n; const withdrawalBlocks = [];
    for (let b = 1; b <= latest; b++) {
        const block = await L.rpc('qrl_getBlockByNumber', [`0x${b.toString(16)}`, true]);
        const base = BigInt(block.baseFeePerGas);
        const miner = byAddress[lc(block.miner)];
        for (const w of block.withdrawals || []) {
            if (lc(w.address) === lc(poolAddress)) {
                const amount = BigInt(w.amount) * 10n ** 9n; poolWithdrawals += amount;
                withdrawalBlocks.push({ block: b, validatorIndex: String(BigInt(w.validatorIndex)), amount: amount.toString() });
            }
        }
        for (const tx of block.transactions) {
            const sender = byAddress[lc(tx.from)];
            const receipt = (sender || miner) ? await L.rpc('qrl_getTransactionReceipt', [tx.hash]) : null;
            if (miner) rows[miner].tips += BigInt(receipt.gasUsed) * (BigInt(receipt.effectiveGasPrice) - base);
            if (!sender) continue;
            const r = rows[sender];
            r.txs++; r.sent += BigInt(tx.value); r.gas += BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice);
            if (BigInt(receipt.status) !== 1n) r.reverted++;
        }
    }
    const events = await pool.getPastEvents('allEvents', { fromBlock: Number(d.deploymentBlock), toBlock: latest });
    const gateEvents = await gate.getPastEvents('allEvents', { fromBlock: Number(d.deploymentBlock), toBlock: latest });
    const per = n => (rows[n].pool ||= { deposited: 0n, refunded: 0n, adopted: 0n, reservedGross: 0n, fee: 0n, claimed: 0n, fees: 0n });
    for (const e of events) {
        const who = byAddress[lc(e.returnValues.beneficiary)];
        if (!who) continue;
        const p = per(who);
        const v = e.returnValues;
        if (e.event === 'DepositQueued') p.deposited += BigInt(v.amount);
        if (e.event === 'PendingCancelled') p.refunded += BigInt(v.amount);
        if (e.event === 'CapitalAdopted') p.adopted += BigInt(v.amount);
        if (e.event === 'WithdrawalReserved') { p.reservedGross += BigInt(v.gross); p.fee += BigInt(v.fee); }
        if (e.event === 'Claimed') p.claimed += BigInt(v.amount);
        if (e.event === 'FeesClaimed') p.fees += BigInt(v.amount);
    }
    const genesisAlloc = L.read(path.join(L.state, L.network.compose.replace('docker-compose.yml', 'network-configs/genesis.json'))).alloc;
    const table = [];
    let totals = { principal: 0n, paid: 0n, reward: 0n, fee: 0n };
    for (const n of names) {
        const r = rows[n];
        // The node keeps recent states only (path scheme), so block-0 balances come from the genesis file it was initialised with.
        const start = BigInt(genesisAlloc[Object.keys(genesisAlloc).find(k => lc(k) === lc(L.address(n)))]?.balance ?? 0);
        const now = BigInt(await L.rpc('qrl_getBalance', [L.address(n), 'latest']));
        const p = r.pool || per(n);
        const principal = p.deposited - p.refunded + p.adopted;
        const value = await pool.methods.positionValue(L.address(n)).call();
        const claimable = await pool.methods.claimable(L.address(n)).call();
        const stillPending = BigInt((await pool.methods.getPosition(L.address(n)).call()).pending);
        const reward = p.claimed + BigInt(value) + BigInt(claimable) + stillPending - principal;
        const expected = start - r.sent - r.gas + p.claimed + p.refunded + p.fees + r.tips;
        table.push({ name: n, address: L.address(n), deposited: p.deposited, refunded: p.refunded, operatorCapital: p.adopted,
            reservedGross: p.reservedGross, fee: p.fee, paidOut: p.claimed + p.fees, stillInPool: BigInt(value), claimable: BigInt(claimable), pending: stillPending,
            reward: n === 'fee' ? 0n : reward, gas: r.gas, txs: r.txs, reverted: r.reverted, tips: r.tips,
            balanceStart: start, balanceNow: now, balanceCheck: now === expected ? 'exact' : `off by ${now - expected}` });
        if (n !== 'fee') { totals.principal += principal; totals.paid += p.claimed; totals.reward += (n === 'fee' ? 0n : reward); totals.fee += p.fee; }
    }
    const cash = BigInt(await L.rpc('qrl_getBalance', [poolAddress, 'latest']));
    const funded = gateEvents.filter(e => e.event === 'ValidatorFunded').map(e => ({ index: String(e.returnValues.validatorIndex), block: String(e.blockNumber) }));
    const status = {};
    for (const f of ['riskAssets', 'totalShares', 'pendingTotal', 'claimReserve', 'feeReserve', 'orphanCash', 'queueHead', 'requestCount', 'totalFeesPaid', 'freeCash']) status[f] = String(await pool.methods[f]().call());
    // Pool-level identity at this block. Physical: pool cash, live validator balances
    // and the top-ups still in flight. Ledger: what the pool has recognised. The
    // difference is income earned since the last checkpoint.
    let live = 0n; const validators = [];
    for (const f of funded) {
        const v = (await L.beacon(`/qrl/v1/beacon/states/head/validators/${f.index}`)).data;
        live += BigInt(v.balance) * 10n ** 9n;
        validators.push({ index: f.index, status: v.status, balance: (BigInt(v.balance) * 10n ** 9n).toString() });
    }
    // A funded top-up not yet in the beacon state leaves the validator at its 2,000 preparation.
    const inFlight = validators.filter(v => BigInt(v.balance) <= 2_000n * Q && v.status.startsWith('pending')).length > 0
        ? 38_000n * Q * BigInt(validators.filter(v => BigInt(v.balance) <= 2_000n * Q && v.status.startsWith('pending')).length) : 0n;
    const ledger = ['riskAssets', 'pendingTotal', 'claimReserve', 'feeReserve', 'orphanCash'].reduce((sum, f) => sum + BigInt(status[f]), 0n);
    const funding = BigInt(funded.length) * 40_000n * Q - inFlight;
    const income = poolWithdrawals + live - funding;
    const recognised = table.filter(r => r.name !== 'fee').reduce((sum, r) => sum + r.reward, 0n) + BigInt(status.feeReserve) + BigInt(status.totalFeesPaid);
    const result = { block: latest, validators, identity: { physical: (cash + live + (inFlight > 0n ? inFlight : 0n)).toString(), ledger: ledger.toString(),
        unrecognisedIncome: (cash + live + (inFlight > 0n ? inFlight : 0n) - ledger).toString(), consensusIncome: income.toString(), rewardsPlusFees: recognised.toString() }, pool: poolAddress, cash: cash.toString(), poolWithdrawals: poolWithdrawals.toString(), withdrawalBlocks, funded, status,
        totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v.toString()])),
        table: table.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? v.toString() : v]))) };
    fs.writeFileSync(path.join(L.runDir, `report-${latest}.json`), `${JSON.stringify(result, null, 1)}\n`);
    const lines = ['| Staker | Deposited | Refunded | Reward (net) | Fee | Paid out | Still in pool | Gas | Txs | Balance check |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|'];
    for (const r of table) lines.push(`| ${r.name} | ${fmt(r.deposited + r.operatorCapital)} | ${fmt(r.refunded)} | ${fmt(r.reward)} | ${fmt(r.fee)} | ${fmt(r.paidOut)} | ${fmt(r.stillInPool + r.claimable + r.pending)} | ${fmt(r.gas)} | ${r.txs}${r.reverted ? ` (${r.reverted} reverted)` : ''} | ${r.balanceCheck} |`);
    lines.push('', `Identity: pool cash ${fmt(cash)} + validator balances ${fmt(live)} + top-ups in flight ${fmt(inFlight)} = ${fmt(cash + live + inFlight)}; ledger (risk assets, pending, claim reserve, fee reserve, orphan cash) ${fmt(ledger)}; consensus income of the funded validators (withdrawals to the pool plus live balances less 40,000 each) ${fmt(income)}; net rewards plus fees ${fmt(recognised)}.`);
    lines.push(`Validators: ${validators.map(v => `${v.index} ${v.status} ${fmt(v.balance)}`).join('; ') || 'none'}.`);
    lines.push(`Pool cash ${fmt(cash)}; native withdrawals to the pool ${fmt(poolWithdrawals)} (${withdrawalBlocks.length}); funded validators ${funded.map(f => `${f.index}@${f.block}`).join(', ') || 'none'}; fees reserved ${fmt(status.feeReserve)}, paid ${fmt(status.totalFeesPaid)}.`);
    const md = lines.join('\n');
    const mdFile = process.argv.includes('--markdown') ? process.argv[process.argv.indexOf('--markdown') + 1] : path.join(L.runDir, `report-${latest}.md`);
    fs.writeFileSync(mdFile, `${md}\n`);
    console.log(md);
}
main().catch(error => { console.error(error); process.exit(1); });
