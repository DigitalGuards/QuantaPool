const { MLDSA87 } = require('@theqrl/wallet.js');

const MNEMONIC_WORDS = 34;
const EXTENDED_SEED_HEX_LENGTH = 102;

function loadDeployer(web3, secret) {
    const value = secret?.trim() || '';
    const rawHex = value.replace(/^0x/i, '');
    let seedHex;

    if (
        rawHex.length === EXTENDED_SEED_HEX_LENGTH &&
        /^[0-9a-fA-F]+$/.test(rawHex)
    ) {
        seedHex = `0x${rawHex}`;
    } else if (value.split(/\s+/).length === MNEMONIC_WORDS) {
        const wallet = MLDSA87.newWalletFromMnemonic(value);
        seedHex = wallet.getHexExtendedSeed();
    } else {
        throw new Error(
            `Deployer seed must be a ${MNEMONIC_WORDS}-word ML-DSA-87 mnemonic ` +
                `or a ${EXTENDED_SEED_HEX_LENGTH}-character extended-seed hex value.`
        );
    }

    const account = web3.qrl.accounts.seedToAccount(seedHex);
    web3.qrl.accounts.wallet.add(account);
    if (
        web3.qrl.wallet &&
        web3.qrl.wallet !== web3.qrl.accounts.wallet &&
        typeof web3.qrl.wallet.add === 'function'
    ) {
        web3.qrl.wallet.add(seedHex);
    }
    return account;
}

module.exports = { loadDeployer };
