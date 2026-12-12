import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

// A mod's config.json:
//   levels: the mod's levels, by name
//   soundbanks: the mod's sound banks, by name
//   ignored_dirs: folders in the mod that build, watch and sync skip
//   root_packages: the packages the compiler builds, if not the mod's own
//   sync: what vmb sync puts in sources.txt and levels.package
//     include: game files the mod uses that nothing names
//     ignore: game files to leave out, with what they use
//     packages: game packages to load with the levels package
//     levels_package: resources to add to the levels package that sync can't find
//     externalize_dependencies: whether the levels package lists what the levels use
// Missing settings (or a missing file) read as empty, and externalize_dependencies as false. root_packages stays
// missing.

export const CONFIG_FILE = 'config.json';

export function filePath(modName) {
    return path.combine(config.modDir(modName), CONFIG_FILE);
}

export function read(modName) {
    const file = filePath(modName);
    const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    settings.levels ??= {};
    settings.soundbanks ??= {};
    settings.ignored_dirs ??= [];
    settings.sync ??= {};
    settings.sync.include ??= [];
    settings.sync.ignore ??= [];
    settings.sync.packages ??= [];
    settings.sync.levels_package ??= [];
    settings.sync.externalize_dependencies ??= false;
    return settings;
}

// A list of strings from the sync section, or an error that names it
export function syncList(modName, name, what) {
    const list = read(modName).sync[name];

    if (!Array.isArray(list) || list.some(entry => typeof entry !== 'string' || !entry)) {
        throw new Error(`"sync.${name}" in "${filePath(modName)}" must be a list of ${what}`);
    }

    return list;
}

// Returns absolute paths
export function ignoredDirs(modName) {
    const dirs = read(modName).ignored_dirs;

    if (!Array.isArray(dirs) || dirs.some(dir => typeof dir !== 'string' || !dir)) {
        throw new Error(`"ignored_dirs" in "${filePath(modName)}" must be a list of folders`);
    }

    return dirs.map(dir => path.combine(config.modDir(modName), dir));
}

// root_packages for the compiler's bundle_stripping.sjson: a list of package names, or false for every package.
// Returns null if config.json doesn't set it.
export function rootPackages(modName) {
    const roots = read(modName).root_packages;

    if (roots === undefined) {
        return null;
    }

    if (roots !== false && (!Array.isArray(roots) || roots.some(root => typeof root !== 'string' || !root))) {
        throw new Error(`"root_packages" in "${filePath(modName)}" must be a list of package names, or false`);
    }

    return roots;
}

// The game packages to load with the mod's levels package. Empty if config.json lists none.
export function packages(modName) {
    return syncList(modName, 'packages', 'package names');
}

// Resources to add to the levels package that sync can't find on its own. Empty if config.json lists none.
export function levelsPackageEntries(modName) {
    return syncList(modName, 'levels_package', 'resource paths');
}

// false if config.json doesn't set it
export function externalizeDependencies(modName) {
    const value = read(modName).sync.externalize_dependencies;

    if (typeof value !== 'boolean') {
        throw new Error(`"sync.externalize_dependencies" in "${filePath(modName)}" must be true or false`);
    }

    return value;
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
