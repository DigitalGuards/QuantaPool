// Reproducible offline native-proof and validator-gate component qualification.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { compileSources } = require('../../scripts/compile-hyperion');
const { build: portfolioPlan } = require('./make-plan');
const { build: gatePlan } = require('./make-gate-plan');
const { build: adapterPlan } = require('./make-adapter-plan');
const { build: recoveryPlan } = require('./make-recovery-plan');
const { build: capacityPlan } = require('./make-capacity-plan');
const { build: stageWindowPlan } = require('./make-stage-window-plan');
const { build: rc1AccountPlan } = require('./make-rc1-account-plan');

const repo = path.resolve(__dirname, '../..');
const output = path.join(repo, 'findings/native-proof-tests');
const artifacts = path.join(repo, 'build/native');
const { compilerPath } = require('../../scripts/lib/compiler');
const compiler = compilerPath();
fs.mkdirSync(output, { recursive: true });
// This checks the compiler binary hash and enforces the real runtime size limit.
compileSources();
execFileSync(compiler, ['--abi', '--bin', '--bin-runtime', '--optimize', '--optimize-runs=1', '--via-ir',
    '--base-path', __dirname, '--output-dir', artifacts, '--overwrite',
    path.join(__dirname, 'FixtureFinality.hyp'), path.join(__dirname, 'GatePoolFixture.hyp'),
    path.join(__dirname, 'GateCapacityFixture.hyp')], { stdio: 'inherit' });
execFileSync(compiler, ['--abi', '--bin', '--optimize', '--optimize-runs=1', '--via-ir',
    '--base-path', path.join(repo, 'native/contracts'), '--allow-paths', repo,
    '--output-dir', path.join(repo, 'build/native-stage-window'), '--overwrite',
    path.join(repo, 'native/contracts/NativeCheckpointExecutor.hyp')], { stdio: 'inherit' });
const environment = { ...process.env, GOWORK: 'off', GOMAXPROCS: '2' };
execFileSync('go', ['build', '-mod=readonly', '-p=2', '-o', path.join(artifacts, 'execution'), '.'], {
    cwd: path.join(repo, 'native/testing/execution'), env: environment, stdio: 'inherit' });
execFileSync('go', ['test', '-mod=readonly', '-p=2', '-count=1', './...'], {
    cwd: __dirname,
    env: { ...environment, QUANTAPOOL_PORTFOLIO_FIXTURE: path.join(output, 'portfolio-fixtures.json'),
        QUANTAPOOL_GATE_FIXTURE: path.join(output, 'gate-fixture.json'),
        QUANTAPOOL_STAGE_WINDOW_FIXTURES: output,
        QUANTAPOOL_CAPACITY_FIXTURE: path.join(output, 'capacity-fixture.json'), QUANTAPOOL_NATIVE_DEPOSIT_ARTIFACT: artifacts },
    stdio: 'inherit'
});
const reports = [];
const signatureFree = new Set(['portfolio', 'capacity-registry']);
let gatePlanSteps;
for (const [name, fixtureName, build] of [['portfolio', 'portfolio-fixtures', portfolioPlan],
    ['gate', 'gate-fixture', gatePlan], ['adapter', 'gate-fixture', adapterPlan],
    ['capacity-registry', 'capacity-fixture', capacityPlan],
    ['capacity-gate', 'gate-fixture', (fixture, destination) => capacityPlan(fixture, destination, 'gate')],
    ...['loss', 'loss-executor', 'reward', 'churn', 'reward-cutoff', 'reward-same-cutoff', 'reward-fresh-boundary', 'reward-stale',
        'reward-recovery-boundary', 'reward-recovery-expired'].map(mode =>
        [`stage-${mode}`, `stage-${mode === 'reward-same-cutoff' ? 'same-cutoff' : mode.split('-')[0]}-fixture`,
            (fixture, destination) => stageWindowPlan(fixture, destination, mode)]),
    ...['initial', 'boundary', 'portfolio-only', 'staged', 'claims'].map(mode =>
        [`recovery-${mode}`, 'gate-fixture', (fixture, destination) => recoveryPlan(fixture, destination, mode)])]) {
    const planPath = path.join(output, `${name}-plan.json`);
    const reportPath = path.join(output, `${name}-report.json`);
    const plan = build(JSON.parse(fs.readFileSync(path.join(output, `${fixtureName}.json`))), planPath);
    // Gate admissions verify genuine Qrysm signatures over 32-byte roots. The
    // RC1 precompile cannot (see rc1-signature-gap below), so these plans run
    // with the runner's labelled consensus-root emulation.
    if (!signatureFree.has(name)) plan.consensusRootSignatures = true;
    if (name === 'gate') gatePlanSteps = plan;
    fs.writeFileSync(planPath, `${JSON.stringify(plan, null, 2)}\n`);
    const result = execFileSync(path.join(artifacts, 'execution'), ['-plan', planPath, '-report', reportPath], { encoding: 'utf8' });
    fs.writeFileSync(path.join(output, `${name}-run.log`), result);
    const report = JSON.parse(fs.readFileSync(reportPath));
    reports.push({ name, steps: report.steps.length, expectedReverts: report.steps.filter(step => step.expectedRevert).length,
        maximumGasBeforeRefund: Math.max(...report.steps.map(step => step.gasBeforeRefund)) });
}
// Genuine RC1 account proofs (public RPC capture, authenticated in Go against
// the block hash) run through the deployed verifier with the RC1 QRVM.
{
    const planPath = path.join(output, 'rc1-account-plan.json');
    const reportPath = path.join(output, 'rc1-account-report.json');
    const plan = rc1AccountPlan(JSON.parse(fs.readFileSync(path.join(__dirname, 'testdata/rc1-account-proofs.json'))));
    plan.steps[0].artifact = path.relative(output, path.join(artifacts, 'NativeAccountProofVerifier'));
    fs.writeFileSync(planPath, `${JSON.stringify(plan, null, 2)}\n`);
    const result = execFileSync(path.join(artifacts, 'execution'), ['-plan', planPath, '-report', reportPath], { encoding: 'utf8' });
    fs.writeFileSync(path.join(output, 'rc1-account-run.log'), result);
    const report = JSON.parse(fs.readFileSync(reportPath));
    reports.push({ name: 'rc1-account-proofs', steps: report.steps.length,
        expectedReverts: report.steps.filter(step => step.expectedRevert).length,
        maximumGasBeforeRefund: Math.max(...report.steps.map(step => step.gasBeforeRefund)) });
}
// The unmodified RC1 precompile rejects the operator's genuine Qrysm deposit
// signature, so preparation fails closed: no cursor change, no moved QRL.
{
    const bootstrap = gatePlanSteps.steps.findIndex(step => step.name === 'operator funds canonical 2k bootstrap');
    if (bootstrap < 0) throw new Error('gate plan lost its bootstrap step');
    const unchanged = gatePlanSteps.steps.filter(step => step.name.startsWith('unauthorized enrollment leaves'));
    if (unchanged.length !== 3) throw new Error('gate plan lost its unchanged-state checks');
    const gap = { ...gatePlanSteps, consensusRootSignatures: false, steps: [
        ...gatePlanSteps.steps.slice(0, bootstrap),
        { ...gatePlanSteps.steps[bootstrap], name: 'RC1 precompile rejects genuine Qrysm deposit signature', revert: 'invalid signature' },
        ...unchanged.map(step => ({ ...step, name: `after rejected signature: ${step.name.replace('unauthorized enrollment ', '')}` })),
    ] };
    const planPath = path.join(output, 'rc1-signature-gap-plan.json');
    const reportPath = path.join(output, 'rc1-signature-gap-report.json');
    fs.writeFileSync(planPath, `${JSON.stringify(gap, null, 2)}\n`);
    const result = execFileSync(path.join(artifacts, 'execution'), ['-plan', planPath, '-report', reportPath], { encoding: 'utf8' });
    fs.writeFileSync(path.join(output, 'rc1-signature-gap-run.log'), result);
    const report = JSON.parse(fs.readFileSync(reportPath));
    reports.push({ name: 'rc1-signature-gap', steps: report.steps.length,
        expectedReverts: report.steps.filter(step => step.expectedRevert).length,
        maximumGasBeforeRefund: Math.max(...report.steps.map(step => step.gasBeforeRefund)) });
}
const executorResult = execFileSync(process.execPath, [path.join(__dirname, 'run-executor.js'),
    path.join(output, 'gate-fixture.json')], { cwd: repo, encoding: 'utf8' });
fs.writeFileSync(path.join(output, 'executor-run.log'), executorResult);
reports.push(...JSON.parse(executorResult).tests.map(report => ({ ...report, name: `executor-${report.name}` })));
console.log(JSON.stringify({ passed: true, reports,
    boundary: 'Actual pinned RC1 QRVM and canonical deposit runtime; synthetic checkpoint authority and component state. Plans with consensusRootSignatures verify genuine Qrysm signatures through the runner\'s labelled 32-byte-root emulation of precompile 3; rc1-signature-gap shows the unmodified RC1 precompile rejecting them. This command sends no network transactions.' }, null, 2));
