import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

// A mod's config.json:
//   levels: the mod's levels, by name
//   soundbanks: the mod's sound banks, by name
//   resolve: settings for vmb resolve
//   ignored_dirs: folders in the mod that watch, resolve, build --source and builds with sources.txt skip
// Missing sections (or a missing file) read as empty.

export const CONFIG_FILE = 'config.json';

export function filePath(modName) {
    return path.combine(config.modDir(modName), CONFIG_FILE);
}

export function read(modName) {
    const file = filePath(modName);
    const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    settings.levels ??= {};
    settings.soundbanks ??= {};
    settings.resolve ??= {};
    settings.ignored_dirs ??= [];
    return settings;
}

// Returns absolute paths
export function ignoredDirs(modName) {
    const dirs = read(modName).ignored_dirs;

    if (!Array.isArray(dirs) || dirs.some(dir => typeof dir !== 'string' || !dir)) {
        throw new Error(`"ignored_dirs" in "${filePath(modName)}" must be a list of folders`);
    }

    return dirs.map(dir => path.combine(config.modDir(modName), dir));
}

export function write(modName, settings) {
    fs.writeFileSync(filePath(modName), JSON.stringify(settings, null, '\t') + '\n');
}

// Writes an empty config. Returns false if the mod already has one.
export function create(modName) {
    if (fs.existsSync(filePath(modName))) {
        return false;
    }

    write(modName, read(modName));
    return true;
}
