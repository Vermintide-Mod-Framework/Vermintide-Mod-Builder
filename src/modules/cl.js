// Commandline arguments

import minimist from '../lib/minimist.js';

let argv = {};
let plainArgs = [];

export function init(args) {
    argv = minimist(args);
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
