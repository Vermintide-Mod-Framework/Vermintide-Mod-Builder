import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

// A mod's config.json:
//   levels: the mod's levels, by name
//   soundbanks: the mod's sound banks, by name, with the .bnk each was exported from (none for a bank vmb didn't
//     export)
//   links: folders at the top of the Content, by name, each of which gets a link <folder>/<mod> to that folder in the
//     mod. vmb 2.0.0 wrote them as a list, which still works.
//   ignored_dirs: folders in the mod that build, watch and generate skip
//   root_packages: the packages the compiler builds, if not the mod's own
//   dependencies: the game files the mod uses
//     bundle: whether generate writes sources.txt, so build compiles them into the mod
//     externalize: whether the levels package leaves out what the game has loaded when the levels load
//     include: extra entries for sources.txt
//     include_with_levels: extra entries for the levels package
//     exclude: entries to keep out of sources.txt, with what they'd pull in
//     packages: game packages to load with the levels package
// Missing settings (or a missing file) read as empty, and bundle and externalize as false. root_packages stays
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
    settings.links ??= {};

    if (Array.isArray(settings.links)) {
        settings.links = Object.fromEntries(settings.links.map(folder => [folder, {}]));
    }

    settings.ignored_dirs ??= [];
    settings.dependencies ??= {};
    settings.dependencies.bundle ??= false;
    settings.dependencies.externalize ??= false;
    settings.dependencies.include ??= [];
    settings.dependencies.include_with_levels ??= [];
    settings.dependencies.exclude ??= [];
    settings.dependencies.packages ??= [];
    return settings;
}

// A list of strings from the dependencies section, or an error that names it
export function dependencyList(modName, name, what) {
    const list = read(modName).dependencies[name];

    if (!Array.isArray(list) || list.some(entry => typeof entry !== 'string' || !entry)) {
        throw new Error(`"dependencies.${name}" in "${filePath(modName)}" must be a list of ${what}`);
    }

    return list;
}

// The folders the mod links into the Content besides its levels and sound banks. Empty if config.json lists none.
export function links(modName) {
    const folders = read(modName).links;

    if (typeof folders !== 'object') {
        throw new Error(`"links" in "${filePath(modName)}" must be an object with folders, like { "units": {} }`);
    }

    return Object.keys(folders);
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
    return dependencyList(modName, 'packages', 'package names');
}

// Resources to add to the levels package that generate can't find on its own. Empty if config.json lists none.
export function includeWithLevels(modName) {
    return dependencyList(modName, 'include_with_levels', 'resource paths');
}

// Whether generate writes sources.txt. false if config.json doesn't set it.
export function bundle(modName) {
    return _dependencySwitch(modName, 'bundle');
}

// Whether the levels package leaves out what the game has loaded. false if config.json doesn't set it.
export function externalize(modName) {
    return _dependencySwitch(modName, 'externalize');
}

function _dependencySwitch(modName, name) {
    const value = read(modName).dependencies[name];

    if (typeof value !== 'boolean') {
        throw new Error(`"dependencies.${name}" in "${filePath(modName)}" must be true or false`);
    }

    return value;
}

export function write(modName, settings) {
    fs.writeFileSync(filePath(modName), JSON.stringify(settings, null, '\t') + '\n');
}

// Writes an empty config with externalize on. Returns false if the mod already has one.
export function create(modName) {
    if (fs.existsSync(filePath(modName))) {
        return false;
    }

    const settings = read(modName);
    settings.dependencies.externalize = true;
    write(modName, settings);
    return true;
}
