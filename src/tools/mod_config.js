import fs from 'node:fs';

import * as path from '../lib/path.js';

// A mod's config.json:
//   levels: the mod's levels, by name
//   resolve: settings for vmb resolve
//   ignored_dirs: folders in the mod that vmb watch and build --source skip
// Missing sections (or a missing file) read as empty.

export const CONFIG_FILE = 'config.json';

export function filePath(modDir) {
    return path.combine(modDir, CONFIG_FILE);
}

export function read(modDir) {
    const file = filePath(modDir);
    const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    config.levels ??= {};
    config.resolve ??= {};
    config.ignored_dirs ??= [];
    return config;
}

// Returns absolute paths
export function ignoredDirs(modDir) {
    const dirs = read(modDir).ignored_dirs;

    if (!Array.isArray(dirs) || dirs.some(dir => typeof dir !== 'string' || !dir)) {
        throw new Error(`"ignored_dirs" in "${filePath(modDir)}" must be a list of folders`);
    }

    return dirs.map(dir => path.combine(modDir, dir));
}

export function write(modDir, config) {
    fs.writeFileSync(filePath(modDir), JSON.stringify(config, null, '\t') + '\n');
}

// Writes an empty config. Returns false if the mod already has one.
export function create(modDir) {
    if (fs.existsSync(filePath(modDir))) {
        return false;
    }

    write(modDir, read(modDir));
    return true;
}
