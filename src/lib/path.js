// Node's path, with forward slashes in the paths vmb makes

import nodePath from 'node:path';
import normalizePath from 'normalize-path';

export * from 'node:path';

// Normalizes a path, with forward slashes
export function fix(pth) {
    return normalizePath(nodePath.normalize(pth));
}

// Joins paths and normalizes the result
export function combine(...args) {
    return fix(nodePath.join(...args));
}

// Makes a path absolute, from dirname or the current folder
export function absolutify(pth, dirname) {
    return nodePath.isAbsolute(pth) ? pth : combine(dirname || process.cwd(), pth);
}
