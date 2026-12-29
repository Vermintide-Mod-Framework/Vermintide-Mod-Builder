import fs from 'node:fs';

import * as path from '../lib/path.js';
import * as packageFile from '../lib/package_file.js';
import { newlineOf } from '../lib/str.js';

import * as config from '../modules/config.js';

import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';
import * as templates from './templates.js';

// Sets vmb's levels up in the Modding Tools Content so Toolcenter and the level editor can run them.
//
// Steam owns the Content and restores its files on updates, so vmb keeps its setup in files of its own:
//   scripts/settings/dlcs/vmb/vmb_levels.lua: every vmb level, its mod and its mods folder, from all mods folders
//   scripts/settings/dlcs/vmb/vmb_level_settings.lua, vmb_statistics.lua and vmb_level_data.lua: go over
//   vmb_levels.lua when the game loads them, and call each level's toolcenter.lua
//   scripts/settings/dlcs/vmb/vmb_statistics_database.lua: gives players the levels' achievement statistics
//   scripts/settings/dlcs/vmb/vmb_dialogue_lookup.lua: gives the levels' dialogue lines their network ids
//   resource_packages/dlcs/vmb.package, loaded at boot: each level's package and its Lua
//   resource_packages/levels/<mod>/<level>.package and scripts/settings/terror_events/terror_events_<level>.lua,
//   one of each per level. The game finds terror events by that file name. It calls the level's toolcenter.lua.
// vmb changes two Steam-owned files, only to load its own: dlc_settings.lua gets a DLCSettings.vmb entry that loads
// vmb's package and files, and boot_assets.package lists vmb's package next to the other DLCs'. The game can only
// load a DLC package that boot_assets.package lists. Add and generate put both back after an update.
//
// Don't put level packages in resource_packages/levels/debug. The game drops those levels from its level list and
// then crashes at level end when it looks up their statistics.
//
// The Content folder comes from config: call modTools.getContentDir() first.

const VMB_LEVELS = 'scripts/settings/dlcs/vmb/vmb_levels.lua';
const VMB_LEVEL_SETTINGS = 'scripts/settings/dlcs/vmb/vmb_level_settings.lua';
const VMB_STATISTICS = 'scripts/settings/dlcs/vmb/vmb_statistics.lua';
const VMB_LEVEL_DATA = 'scripts/settings/dlcs/vmb/vmb_level_data.lua';
const VMB_STATISTICS_DATABASE = 'scripts/settings/dlcs/vmb/vmb_statistics_database.lua';
const VMB_DIALOGUE_LOOKUP = 'scripts/settings/dlcs/vmb/vmb_dialogue_lookup.lua';
const VMB_PACKAGE = 'resource_packages/dlcs/vmb.package';
const DLC_SETTINGS_FILE = 'scripts/settings/dlc_settings.lua';
// vmb's entry in dlc_settings.lua starts with this comment
const VMB_DLC_COMMENT = '-- Added by vmb.';
const BOOT_ASSETS_FILE = 'resource_packages/boot_assets.package';
const VMB_PACKAGE_RESOURCE = 'resource_packages/dlcs/vmb';
const EDITOR_REQUIRES = 'editor_requires.lua';

function _packageResource(modName, levelName) {
    return `resource_packages/levels/${modName}/${levelName}`;
}

function _terrorEventsResource(levelName) {
    return `scripts/settings/terror_events/terror_events_${levelName}`;
}

// The levels in vmb_levels.lua: [{ name, mod, modsDir, packages }]
function _readLevels() {
    return Array.from(
        _readIfExists(modPaths.contentPath(VMB_LEVELS)).matchAll(
            /\{ name = "([a-z0-9_]+)", mod = "([^"]+)", mods_dir = "([^"]+)"(?:, packages = \{([^}]*)\})? \}/g
        ),
        ([, name, mod, modsDir, packages = '']) => ({
            name,
            mod,
            modsDir,
            packages: Array.from(packages.matchAll(/"([^"]+)"/g), ([, packageName]) => packageName)
        })
    );
}

function _isCurrentModsDir(modsDir) {
    return modsDir.toLowerCase() === path.fix(config.get('modsDir')).toLowerCase();
}

// The game's terror events files that no level key in its level settings names: generic and weaves are shared, and the
// Chaos Wastes and Weaves levels get their keys while the game runs. A level of the same name would use the game's file
// in Toolcenter, and removing the level would delete it.
const TAKEN_TERROR_EVENTS_NAMES = [
    'dlc_morris_arena_belakor',
    'dlc_morris_arena_cave',
    'dlc_morris_arena_citadel',
    'dlc_morris_arena_ice',
    'dlc_morris_arena_ruin',
    'dlc_morris_deus_whitebox',
    'dlc_morris_pat_bay',
    'dlc_morris_pat_forest',
    'dlc_morris_pat_mines',
    'dlc_morris_pat_mountain',
    'dlc_morris_pat_tower',
    'dlc_morris_pat_town',
    'dlc_morris_sig_citadel',
    'dlc_morris_sig_crag',
    'dlc_morris_sig_gorge',
    'dlc_morris_sig_mordrek',
    'dlc_morris_sig_snare',
    'dlc_morris_sig_volcano',
    'dlc_scorpion_alleys',
    'dlc_scorpion_arena_castle',
    'dlc_scorpion_arena_pillars',
    'dlc_scorpion_arena_snow',
    'dlc_scorpion_arena_temple',
    'dlc_scorpion_arena_town_square',
    'dlc_scorpion_arena_void',
    'dlc_scorpion_canyon',
    'dlc_scorpion_field',
    'dlc_scorpion_hold',
    'dlc_scorpion_mine',
    'dlc_scorpion_pit',
    'dlc_scorpion_river',
    'dlc_scorpion_rubble',
    'dlc_scorpion_swamp',
    'dlc_scorpion_wall',
    'dlc_scorpion_woods',
    'generic',
    'weaves'
];

// Throws if a game level or another mod's level already uses the name
export function checkLevelKeyFree(modName, levelName) {
    if (TAKEN_TERROR_EVENTS_NAMES.includes(levelName)) {
        throw new Error(`The game already has terror events named "${levelName}". Choose another name.`);
    }

    const owner = _readLevels().find(level => level.name === levelName)?.mod;

    if (owner && owner !== modName) {
        throw new Error(`The mod ${owner} already has a level named "${levelName}". Choose another name.`);
    }

    for (const file of _levelSettingsFiles()) {
        if (_definesLevelKey(_readIfExists(file), levelName)) {
            throw new Error(`The game already has a level named "${levelName}" (${file}). Choose another name.`);
        }
    }
}

// The files the game defines its levels in, found the way it loads them: level_settings.lua, then every DLC's
// level_settings in dlc_settings.lua. Some DLCs name theirs in a settings file of their own, listed there as
// additional_settings.level. Weave levels are left out: their names are put together while the game runs.
function _levelSettingsFiles() {
    const dlcSettings = _readIfExists(modPaths.contentPath(DLC_SETTINGS_FILE));
    const files = [modPaths.contentPath('scripts/settings/level_settings.lua')];

    for (const [, resource] of dlcSettings.matchAll(/\blevel_settings = "([^"]+)"/g)) {
        files.push(modPaths.contentPath(`${resource}.lua`));
    }

    for (const [, dlcFile] of dlcSettings.matchAll(/\blevel = "([^"]+)"/g)) {
        for (const [, resource] of _readIfExists(modPaths.contentPath(`${dlcFile}.lua`)).matchAll(
            /\blevel_settings = "([^"]+)"/g
        )) {
            files.push(modPaths.contentPath(`${resource}.lua`));
        }
    }

    return [...new Set(files)];
}

// Adds whatever is missing for the mod's levels, and brings vmb's files and the dlc_settings.lua entry up to date.
// vmb's files are written once for all the levels.
export function register(modName, levelNames, done) {
    for (const levelName of levelNames) {
        _writeFiles(_levelFiles(modName, levelName), done);
    }

    // Every level of the mod gets its packages from config.json, the ones already there too
    const packages = modConfig.packages(modName);
    const modsDir = path.fix(config.get('modsDir'));
    const others = _readLevels()
        .filter(level => !levelNames.includes(level.name))
        .map(level => (level.mod === modName ? { ...level, modsDir, packages } : level));

    _writeVmbFiles([...others, ...levelNames.map(name => ({ name, mod: modName, modsDir, packages }))], done);
    _writeVmbDlcEntry(done);
    _addToBootAssets(done);
}

// Rewrites the package and terror events file of each of the mod's levels that is set up in the Content
export function writeLevelFiles(modName, done) {
    for (const levelName of Object.keys(modConfig.read(modName).levels)) {
        if (fs.existsSync(modPaths.contentPath(`${_packageResource(modName, levelName)}.package`))) {
            _writeFiles(_levelFiles(modName, levelName), done);
        }
    }
}

// Relative path -> text of the level's package and terror events file
function _levelFiles(modName, levelName) {
    const levelDir = modPaths.levelDir(modName, levelName);
    const levelResource = `${levelDir}/world`;

    return {
        [`${_packageResource(modName, levelName)}.package`]: templates.render('content/level.package', {
            levelResource,
            levelDir,
            hasTome: fs.existsSync(modPaths.modPath(modName, `${levelResource}.tome`)),
            banks: Object.keys(modConfig.read(modName).soundbanks).map(bankName => `wwise/${modName}/${bankName}`)
        }),
        [`${_terrorEventsResource(levelName)}.lua`]: templates.render('content/terror_events.lua', {
            modName,
            levelName,
            levelDir
        })
    };
}

// Deletes the level's files in the Content and takes it out of vmb's files
export function unregister(modName, levelName, done) {
    const levels = _readLevels();

    _deleteLevelFiles(modName, levelName, done);

    _writeVmbFiles(
        levels.filter(level => level.name !== levelName),
        done
    );
}

// Takes out the levels of this mods folder that are gone: the mod's folder was deleted, or the level isn't in the
// mod's config.json anymore. Levels from other mods folders are left alone.
export function removeGoneLevels(done) {
    const levels = _readLevels();
    const gone = [];

    for (const level of levels) {
        const reason = _goneReason(level);

        if (reason) {
            gone.push(level);
            _deleteLevelFiles(level.mod, level.name, done);
            done.push(`Removed ${level.mod}'s level "${level.name}" from the Content, since ${reason}`);
        }
    }

    if (gone.length > 0) {
        _writeVmbFiles(
            levels.filter(level => !gone.includes(level)),
            done
        );
    }
}

// Why the level is gone, or null if it isn't. A config.json that can't be read counts as listing the level.
function _goneReason(level) {
    if (!_isCurrentModsDir(level.modsDir)) {
        return null;
    }

    if (!fs.existsSync(modPaths.modPath(level.mod))) {
        return `the mod's folder is gone`;
    }

    try {
        return Object.hasOwn(modConfig.read(level.mod).levels, level.name) ? null : `config.json doesn't list it`;
    } catch {
        return null;
    }
}

// The level's package and terror events file, and the mod's folder of level packages once it's empty
function _deleteLevelFiles(modName, levelName, done) {
    for (const relative of [
        `${_packageResource(modName, levelName)}.package`,
        `${_terrorEventsResource(levelName)}.lua`
    ]) {
        const file = modPaths.contentPath(relative);

        if (fs.existsSync(file)) {
            fs.unlinkSync(file);
            done.push(`Deleted "${file}"`);
        }
    }

    // The mod's folder of level packages, once its last level is gone
    const packageDir = modPaths.contentPath(path.dirname(_packageResource(modName, levelName)));

    if (fs.existsSync(packageDir) && fs.readdirSync(packageDir).length === 0) {
        fs.rmdirSync(packageDir);
        done.push(`Deleted "${packageDir}"`);
    }
}

// The Content doesn't ship editor_requires.lua, and without it the level editor's Path Generator fails.
// A file that's already there is kept.
export function addEditorRequires(done) {
    const file = modPaths.contentPath(EDITOR_REQUIRES);

    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, templates.render('content/editor_requires.lua'));
        done.push(`Made "${file}". Restart the level editor to load it.`);
    }
}

// Returns what register would add or update for the level. Empty when it's all set up.
export function missingSetup(modName, levelName) {
    const missing = [];
    const levels = _readLevels();

    const [levelPackage, terrorEvents] = Object.entries(_levelFiles(modName, levelName)).map(
        ([file, text]) => _readIfExists(modPaths.contentPath(file)) === text
    );

    if (!levelPackage) {
        missing.push('level package');
    }

    if (!terrorEvents) {
        missing.push('terror events file');
    }

    if (!levels.some(level => level.name === levelName && level.mod === modName)) {
        missing.push('entry in vmb_levels.lua');
    } else if (
        Object.entries(_vmbFiles(levels)).some(([file, text]) => _readIfExists(modPaths.contentPath(file)) !== text)
    ) {
        missing.push("vmb's other files");
    }

    const dlcSettings = _readIfExists(modPaths.contentPath(DLC_SETTINGS_FILE));
    if (!dlcSettings.includes(_vmbDlcEntry(newlineOf(dlcSettings)).trim())) {
        missing.push('DLCSettings.vmb entry');
    }

    if (!_readIfExists(modPaths.contentPath(BOOT_ASSETS_FILE)).includes(`"${VMB_PACKAGE_RESOURCE}"`)) {
        missing.push('entry in boot_assets.package');
    }

    if (!fs.existsSync(modPaths.contentPath(EDITOR_REQUIRES))) {
        missing.push(EDITOR_REQUIRES);
    }

    return missing;
}

// Relative path -> text of vmb's files for these levels
function _vmbFiles(levels) {
    const sorted = [...levels].sort((a, b) => a.name.localeCompare(b.name));
    const packageLevels = sorted.map(({ name, mod }) => ({
        name,
        dir: modPaths.levelDir(mod, name),
        packageResource: _packageResource(mod, name)
    }));

    return {
        [VMB_LEVELS]: templates.render('content/vmb_levels.lua', { levels: sorted }),
        [VMB_LEVEL_SETTINGS]: templates.render('content/vmb_level_settings.lua'),
        [VMB_LEVEL_DATA]: templates.render('content/vmb_level_data.lua'),
        [VMB_STATISTICS]: templates.render('content/vmb_statistics.lua'),
        [VMB_STATISTICS_DATABASE]: templates.render('content/vmb_statistics_database.lua'),
        [VMB_DIALOGUE_LOOKUP]: templates.render('content/vmb_dialogue_lookup.lua'),
        [VMB_PACKAGE]: templates.render('content/vmb.package', { levels: packageLevels })
    };
}

function _writeVmbFiles(levels, done) {
    _writeFiles(_vmbFiles(levels), done);
}

// Writes each file whose text in the Content differs
function _writeFiles(files, done) {
    for (const [relative, text] of Object.entries(files)) {
        const file = modPaths.contentPath(relative);

        if (_readIfExists(file) !== text) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, text);
            done.push(`Wrote "${file}"`);
        }
    }
}

// The entry's text, with the file's line ends
function _vmbDlcEntry(newline) {
    return templates.render('content/dlc_settings_vmb.lua', {}, newline);
}

// Adds vmb's entry to the end of dlc_settings.lua, or replaces it when it differs
function _writeVmbDlcEntry(done) {
    const file = modPaths.contentPath(DLC_SETTINGS_FILE);
    const text = fs.readFileSync(file, 'utf8');
    const newline = newlineOf(text);
    const entry = _vmbDlcEntry(newline);
    const start = text.indexOf(VMB_DLC_COMMENT);

    if (start === -1) {
        fs.writeFileSync(file, text.trimEnd() + newline + entry);
        done.push(`Added DLCSettings.vmb to "${file}"`);
        return;
    }

    // The entry runs from its comment to its closing brace
    const end = text.indexOf(`${newline}}`, start) + newline.length + 1;
    const updated = text.slice(0, start).trimEnd() + newline + entry + text.slice(end).replace(/^\r?\n/, '');

    if (updated !== text) {
        fs.writeFileSync(file, updated);
        done.push(`Updated DLCSettings.vmb in "${file}"`);
    }
}

function _addToBootAssets(done) {
    const file = modPaths.contentPath(BOOT_ASSETS_FILE);

    if (packageFile.addToList(file, 'package', VMB_PACKAGE_RESOURCE)) {
        done.push(`Listed vmb's package in "${file}"`);
    }
}

// LevelSettings.key = or LevelSettings["key"] =, but not ==
function _definesLevelKey(text, levelKey) {
    return new RegExp(`LevelSettings\\.${levelKey}\\s*=(?!=)|LevelSettings\\[\\s*"${levelKey}"\\s*\\]\\s*=(?!=)`).test(
        text
    );
}

function _readIfExists(file) {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}
