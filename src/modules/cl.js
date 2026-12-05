// Commandline arguments

import minimist from '../lib/minimist.js';

// Flags that take no value. Without this list, `vmb build --clean my_mod` reads my_mod as the value of --clean.
const BOOLEAN_FLAGS = [
    'all',
    'clean',
    'core',
    'copy-source-code',
    'source',
    'cwd',
    'debug',
    'dot',
    'include-dot-files',
    'e',
    'ignore-errors',
    'ignore-build-errors',
    'h',
    'help',
    'no-workshop',
    'no-sync',
    'no-resolve',
    'no-build',
    'no-refresh',
    'o',
    'open',
    'reset',
    's',
    'skip',
    'show-cfg',
    'use-fallback',
    'verbose',
    'version'
];

let argv = {};
let plainArgs = [];

export function init(args) {
    argv = minimist(args, { boolean: BOOLEAN_FLAGS });
    plainArgs = [];
}

// Returns the value of the first key that's set, e.g. get('f', 'folder')
export function get(...keys) {
    for (const key of keys) {
        if (argv[key] !== undefined) {
            return argv[key];
        }
    }

    return undefined;
}

export function set(key, value) {
    argv[key] = value;
}

export function getPlainArgs() {
    return [...plainArgs];
}

export function setPlainArgs(args) {
    plainArgs = [...args];
}
