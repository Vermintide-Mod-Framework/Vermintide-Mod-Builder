import crypto from 'node:crypto';
import fs from 'node:fs';

import * as path from '../lib/path.js';
import { newlineOf } from '../lib/str.js';

import * as config from '../modules/config.js';

import * as templates from './templates.js';

// Sets vmb's levels up in the Modding Tools Content so ToolCenter and the level editor can run them.
//
// Steam owns the Content and restores its files on updates, so vmb keeps its setup in files of its own:
//   scripts/settings/dlcs/vmb/vmb_levels.lua: every vmb level and its mod, from all mods
//   scripts/settings/dlcs/vmb/vmb_level_settings.lua and vmb_statistics.lua: go over vmb_levels.lua when the game
//   loads them
//   resource_packages/dlcs/vmb.package, loaded at boot: each level's package and the Lua the game reads at boot
//   resource_packages/levels/<mod>/<level>.package and scripts/settings/terror_events/terror_events_<level>.lua,
//   one of each per level. The game finds terror events by that file name.
// The only Steam-owned file vmb changes is dlc_settings.lua, which gets a DLCSettings.vmb entry that loads vmb's
// package and files. Add and sync put it back after an update.
//
// Don't put level packages in resource_packages/levels/debug. The game drops those levels from its level list and
// then crashes at level end when it looks up their statistics.
//
// The Content folder comes from config: call modTools.getContentDir() first.

const VMB_DIR = 'scripts/settings/dlcs/vmb';
const VMB_LEVELS = 'scripts/settings/dlcs/vmb/vmb_levels.lua';
const VMB_LEVEL_SETTINGS = 'scripts/settings/dlcs/vmb/vmb_level_settings.lua';
const VMB_STATISTICS = 'scripts/settings/dlcs/vmb/vmb_statistics.lua';
const VMB_PACKAGE = 'resource_packages/dlcs/vmb.package';
const DLC_SETTINGS = 'scripts/settings/dlc_settings.lua';
const DLC_SETTINGS_HOOK = 'DLCSettings.vmb = {';
const EDITOR_REQUIRES = 'editor_requires.lua';

// In the temp folder: the game's level keys, see _gameLevelKeys
const LEVEL_KEYS_CACHE = 'game_level_keys.json';

// LevelSettings.key = or LevelSettings["key"] =, but not ==
const LEVEL_KEY_PATTERN = /LevelSettings\.([A-Za-z0-9_]+)\s*=(?!=)|LevelSettings\[\s*"([^"]+)"\s*\]\s*=(?!=)/g;

function _content(relative = '') {
    return path.combine(config.get('contentDir'), relative);
}

function _levelDir(modName, levelName) {
    return `levels/${modName}/${levelName}`;
}

function _packageResource(modName, levelName) {
    return `resource_packages/levels/${modName}/${levelName}`;
}

function _terrorEventsResource(levelName) {
    return `scripts/settings/terror_events/terror_events_${levelName}`;
}

// The levels in vmb_levels.lua: [{ name, mod }]
function _readLevels() {
    return Array.from(
        _readIfExists(_content(VMB_LEVELS)).matchAll(/\{ name = "([a-z0-9_]+)", mod = "([^"]+)" \}/g),
        ([, name, mod]) => ({ name, mod })
    );
}

// Throws if a game level or another mod's level already uses the name
export function checkLevelKeyFree(modName, levelName) {
    const owner = _readLevels().find(level => level.name === levelName)?.mod;

    if (owner && owner !== modName) {
        throw new Error(`The mod ${owner} already has a level named "${levelName}". Choose another name.`);
    }

    const file = _gameLevelKeys()[levelName];

    if (file) {
        throw new Error(`The game already has a level named "${levelName}" (${file}). Choose another name.`);
    }
}

// The last result of _gameLevelKeys in this run, for vmb watch
let lastLevelKeys = null;

// Level key -> the file that defines it, from the game's Lua under scripts. Reading all of it takes about half a
// second, so the result is kept in the temp folder under a hash of every Lua file's path, size and modification time,
// and only read again when one of them changes. vmb's own folder is left out.
function _gameLevelKeys() {
    const files = _luaFilesIn(_content('scripts')).filter(file => !file.startsWith(_content(VMB_DIR) + '/'));
    const hash = crypto.createHash('sha1');

    for (const file of files) {
        const stats = fs.statSync(file);
        hash.update(`${file}|${stats.size}|${stats.mtimeMs}\n`);
    }

    const digest = hash.digest('hex');

    if (lastLevelKeys?.hash === digest) {
        return lastLevelKeys.keys;
    }

    const cacheFile = config.has('tempDir') ? path.combine(config.get('tempDir'), LEVEL_KEYS_CACHE) : null;
    let cached = null;

    try {
        cached = cacheFile ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : null;
    } catch {
        // No cache yet, or one that can't be read
    }

    if (cached?.hash !== digest) {
        const keys = {};

        for (const file of files) {
            for (const [, dotted, quoted] of fs.readFileSync(file, 'utf8').matchAll(LEVEL_KEY_PATTERN)) {
                keys[dotted ?? quoted] ??= file;
            }
        }

        cached = { hash: digest, keys };

        if (cacheFile) {
            fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
            fs.writeFileSync(cacheFile, JSON.stringify(cached));
        }
    }

    lastLevelKeys = cached;
    return cached.keys;
}

// Adds whatever is missing for the level, and brings vmb's files and the dlc_settings.lua entry up to date
export function register(modName, levelName, done) {
    const levels = _readLevels();

    const levelDir = _levelDir(modName, levelName);
    const levelResource = `${levelDir}/world`;

    const levelPackage = _content(`${_packageResource(modName, levelName)}.package`);
    if (!fs.existsSync(levelPackage)) {
        fs.mkdirSync(path.dirname(levelPackage), { recursive: true });
        fs.writeFileSync(levelPackage, templates.render('content/level.package', { levelResource, levelDir }));
        done.push(`Made "${levelPackage}"`);
    }

    const terrorEventsFile = _content(`${_terrorEventsResource(levelName)}.lua`);
    if (!fs.existsSync(terrorEventsFile)) {
        fs.mkdirSync(path.dirname(terrorEventsFile), { recursive: true });
        fs.writeFileSync(terrorEventsFile, templates.render('content/terror_events.lua', { levelName, levelDir }));
        done.push(`Made "${terrorEventsFile}"`);
    }

    const others = levels.filter(level => level.name !== levelName);
    _writeVmbFiles([...others, { name: levelName, mod: modName }], done);
    _addDlcSettingsHook(done);
}

// Deletes the level's files in the Content and takes it out of vmb's files
export function unregister(modName, levelName, done) {
    _deleteLevelFiles(modName, levelName, done);
    _writeVmbFiles(
        _readLevels().filter(level => level.name !== levelName),
        done
    );
}

function _deleteLevelFiles(modName, levelName, done) {
    for (const relative of [
        `${_packageResource(modName, levelName)}.package`,
        `${_terrorEventsResource(levelName)}.lua`
    ]) {
        const file = _content(relative);

        if (fs.existsSync(file)) {
            fs.unlinkSync(file);
            done.push(`Deleted "${file}"`);
        }
    }
}

// The Content doesn't ship editor_requires.lua, and without it the level editor's Path Generator fails.
// A file that's already there is kept.
export function addEditorRequires(done) {
    const file = _content(EDITOR_REQUIRES);

    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, templates.render('content/editor_requires.lua'));
        done.push(`Made "${file}". Compile in ToolCenter and restart the level editor to load it.`);
    }
}

// Returns what register would add or update for the level. Empty when it's all set up.
export function missingSetup(modName, levelName) {
    const missing = [];
    const levels = _readLevels();

    if (!fs.existsSync(_content(`${_packageResource(modName, levelName)}.package`))) {
        missing.push('level package');
    }

    if (!fs.existsSync(_content(`${_terrorEventsResource(levelName)}.lua`))) {
        missing.push('terror events file');
    }

    if (!levels.some(level => level.name === levelName && level.mod === modName)) {
        missing.push('entry in vmb_levels.lua');
    } else if (Object.entries(_vmbFiles(levels)).some(([file, text]) => _readIfExists(_content(file)) !== text)) {
        missing.push("vmb's other files");
    }

    if (!_readIfExists(_content(DLC_SETTINGS)).includes(DLC_SETTINGS_HOOK)) {
        missing.push('DLCSettings.vmb entry');
    }

    if (!fs.existsSync(_content(EDITOR_REQUIRES))) {
        missing.push(EDITOR_REQUIRES);
    }

    return missing;
}

// Relative path -> text of vmb's files for these levels
function _vmbFiles(levels) {
    const sorted = [...levels].sort((a, b) => a.name.localeCompare(b.name));
    const packageLevels = sorted.map(({ name, mod }) => ({
        name,
        dir: _levelDir(mod, name),
        packageResource: _packageResource(mod, name)
    }));

    return {
        [VMB_LEVELS]: templates.render('content/vmb_levels.lua', { levels: sorted }),
        [VMB_LEVEL_SETTINGS]: templates.render('content/vmb_level_settings.lua'),
        [VMB_STATISTICS]: templates.render('content/vmb_statistics.lua'),
        [VMB_PACKAGE]: templates.render('content/vmb.package', { levels: packageLevels })
    };
}

function _writeVmbFiles(levels, done) {
    for (const [relative, text] of Object.entries(_vmbFiles(levels))) {
        const file = _content(relative);

        if (_readIfExists(file) !== text) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, text);
            done.push(`Wrote "${file}"`);
        }
    }
}

function _addDlcSettingsHook(done) {
    const file = _content(DLC_SETTINGS);
    const text = fs.readFileSync(file, 'utf8');

    if (text.includes(DLC_SETTINGS_HOOK)) {
        return;
    }

    const newline = newlineOf(text);
    fs.writeFileSync(file, text.trimEnd() + newline + templates.render('content/dlc_settings_vmb.lua', {}, newline));
    done.push(`Added DLCSettings.vmb to "${file}"`);
}

function _readIfExists(file) {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function _luaFilesIn(dir) {
    return fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.lua'))
        .map(entry => path.combine(entry.parentPath, entry.name));
}
