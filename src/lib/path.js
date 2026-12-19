// node:path plus helpers that use forward slashes

import nodePath from 'node:path';
import normalizePath from 'normalize-path';

export * from 'node:path';

export function fix(pth) {
    return normalizePath(nodePath.normalize(pth));
}

export function combine(...args) {
    return fix(nodePath.join(...args));
}

// Resolves relative paths against dirname, or cwd
export function absolutify(pth, dirname) {
    return nodePath.isAbsolute(pth) ? pth : combine(dirname || process.cwd(), pth);
}
