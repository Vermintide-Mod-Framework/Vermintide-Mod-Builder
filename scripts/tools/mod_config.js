const fs = require('fs');

const path = require('../lib/path');

// A mod's config.json, which says what vmb does for the mod:
//   levels: the mod's levels by name, which vmb add level and vmb sync set up
//   resolve: the resolve settings, which vmb resolve reads
// A mod without the file has the empty sections.

const CONFIG_FILE = 'config.json';

function filePath(modDir) {
    return path.combine(modDir, CONFIG_FILE);
}

// The config with every section, the missing ones empty
function read(modDir) {
    let file = filePath(modDir);
    let config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    config.levels = config.levels || {};
    config.resolve = config.resolve || {};
    return config;
}

function write(modDir, config) {
    fs.writeFileSync(filePath(modDir), JSON.stringify(config, null, '\t') + '\n');
}

// Writes a config with empty sections, unless the mod has one. Returns whether it did.
function create(modDir) {
    if (fs.existsSync(filePath(modDir))) {
        return false;
    }

    write(modDir, read(modDir));
    return true;
}

module.exports = { CONFIG_FILE, filePath, read, write, create };
