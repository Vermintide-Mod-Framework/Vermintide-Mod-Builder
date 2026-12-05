// Commandline arguments

import minimist from '../lib/minimist.js';

import * as flags from '../flags.js';

let args = [];
let argv = {};
let plainArgs = [];

export function init(newArgs) {
    args = [...newArgs];
    argv = minimist(args, flags.parserOptions());
    plainArgs = [];
}

// The flags given that the command doesn't take
export function unknownFlags(command) {
    return flags.unknownFlags(args, command);
}

// Returns the value of the first key that's set. Aliases from flags.js give the same value, so one name is enough.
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
