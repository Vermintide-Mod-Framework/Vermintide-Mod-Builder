import fs from 'node:fs';

import * as path from '../lib/path.js';

// A mod's config.json, which says what vmb does for the mod:
//   levels: the mod's levels by name, which vmb add level and vmb sync set up
//   resolve: the resolve settings, which vmb resolve reads
// A mod without the file has the empty sections.

export const CONFIG_FILE = 'config.json';

export function filePath(modDir) {
    return path.combine(modDir, CONFIG_FILE);
}

// The config with every section, the missing ones empty
export function read(modDir) {
    const file = filePath(modDir);
    const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    config.levels ??= {};
    config.resolve ??= {};
    return config;
}

export function write(modDir, config) {
    fs.writeFileSync(filePath(modDir), JSON.stringify(config, null, '\t') + '\n');
}

// Writes a config with empty sections, unless the mod has one. Returns whether it did.
export function create(modDir) {
    if (fs.existsSync(filePath(modDir))) {
        return false;
    }

    write(modDir, read(modDir));
    return true;
}
