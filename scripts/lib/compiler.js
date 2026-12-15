'use strict';
// Resolves the Hyperion compiler named by HYPERION_COMPILER (or HYPC_BIN, or
// the hypc on PATH). Callers check its SHA-256 against config/hyperion-toolchain.json.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function compilerCommand() {
    return process.env.HYPERION_COMPILER || process.env.HYPC_BIN || 'hypc';
}

function compilerPath(command = compilerCommand()) {
    if (command.includes(path.sep)) return command;
    const found = spawnSync('sh', ['-c', 'command -v "$1"', 'sh', command], { encoding: 'utf8' });
    const resolved = (found.stdout || '').trim();
    if (found.status !== 0 || !resolved) {
        throw new Error(`Hyperion compiler not found: ${command}. Set HYPERION_COMPILER to the pinned hypc.`);
    }
    return resolved;
}

module.exports = { compilerCommand, compilerPath };
