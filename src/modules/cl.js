// Commandline arguments

import minimist from '../lib/minimist.js';

let argv = {};
let plainArgs = [];

// Reads the arguments, in place of the ones read before
export function init(args) {
    argv = minimist(args);
    plainArgs = [];
}

// The value of the first of keys that was given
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
