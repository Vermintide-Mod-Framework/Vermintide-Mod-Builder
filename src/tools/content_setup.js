import fs from 'node:fs';

import * as path from '../lib/path.js';
import * as packageFile from '../lib/package_file.js';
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

const VMB_LEVELS = 'scripts/settings/dlcs/vmb/vmb_levels.lua';
const VMB_LEVEL_SETTINGS = 'scripts/settings/dlcs/vmb/vmb_level_settings.lua';
const VMB_STATISTICS = 'scripts/settings/dlcs/vmb/vmb_statistics.lua';
const VMB_PACKAGE = 'resource_packages/dlcs/vmb.package';
const DLC_SETTINGS = 'scripts/settings/dlc_settings.lua';
const DLC_SETTINGS_HOOK = 'DLCSettings.vmb = {';
const EDITOR_REQUIRES = 'editor_requires.lua';

// Where vmb versions before vmb_levels.lua put their setup, in the mod_tools DLC
const OLD_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const OLD_LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const OLD_STATISTICS = 'scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools';

// Plain Lua tables next to level.lua that the game reads at boot
const LEVEL_DATA_FILES = ['level_settings', 'missions', 'terror_events'];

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

    const ownFiles = [VMB_LEVEL_SETTINGS, OLD_LEVEL_SETTINGS];

    for (const file of _luaFilesIn(_content('scripts'))) {
        if (ownFiles.some(ownFile => file.endsWith(ownFile))) {
            continue;
        }

        if (_definesLevelKey(fs.readFileSync(file, 'utf8'), levelName)) {
            throw new Error(`The game already has a level named "${levelName}" (${file}). Choose another name.`);
        }
    }
}

// Adds whatever is missing for the level, and brings vmb's files and the dlc_settings.lua entry up to date
export function register(modName, levelName, done) {
    const levels = _migrateOldSetup(done);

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
    const levels = _migrateOldSetup(done);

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

    _writeVmbFiles(
        levels.filter(level => level.name !== levelName),
        done
    );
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

// Moves levels set up by older vmb versions out of the mod_tools DLC's files. The old statistics file lists every
// level they set up. Returns the levels for vmb_levels.lua: the ones it has, plus the moved ones.
function _migrateOldSetup(done) {
    const levels = _readLevels();
    const oldStatistics = _content(`${OLD_STATISTICS}.lua`);

    if (!fs.existsSync(oldStatistics)) {
        return levels;
    }

    const levelSettingsFile = _content(OLD_LEVEL_SETTINGS);
    const levelSettings = _readIfExists(levelSettingsFile);
    const lines = levelSettings.split(/\r?\n/);
    const oldPackage = _content(OLD_PACKAGE);
    const moved = [];

    for (const [, levelName] of _readIfExists(oldStatistics).matchAll(/^add_level_statistics\("([a-z0-9_]+)"\)/gm)) {
        const modName = new RegExp(`level_name = "levels/([^/"]+)/${levelName}/world"`).exec(levelSettings)?.[1];
        const oldEntries = [_terrorEventsResource(levelName)];

        if (modName) {
            if (!levels.some(level => level.name === levelName)) {
                levels.push({ name: levelName, mod: modName });
            }

            moved.push(levelName);
            oldEntries.push(
                _packageResource(modName, levelName),
                ...LEVEL_DATA_FILES.map(name => `${_levelDir(modName, levelName)}/${name}`)
            );

            const loop = `^for .* in pairs\\(require\\("${_levelDir(modName, levelName)}/level_settings"\\)\\)`;
            _removeBlock(lines, new RegExp(loop), 'end');
        }

        _removeBlock(lines, new RegExp(`^LevelSettings\\.${levelName}\\s*=`), '}');

        if (fs.existsSync(oldPackage)) {
            oldEntries.forEach(entry => packageFile.removeFromList(oldPackage, entry));
        }
    }

    if (levelSettings) {
        fs.writeFileSync(levelSettingsFile, lines.join(newlineOf(levelSettings)));
    }

    if (fs.existsSync(oldPackage)) {
        packageFile.removeFromList(oldPackage, OLD_STATISTICS);
    }

    _removeOldStatisticsEntry();
    fs.unlinkSync(oldStatistics);

    done.push(`Moved ${moved.join(', ') || 'nothing'} out of the mod_tools DLC's files into vmb's own files`);
    return levels;
}

// The statistics_definitions list older versions added to the mod_tools entry in dlc_settings.lua
function _removeOldStatisticsEntry() {
    const file = _content(DLC_SETTINGS);
    const text = _readIfExists(file);
    const entry = new RegExp(`\\r?\\n[ \\t]*statistics_definitions = \\{\\s*"${OLD_STATISTICS}",\\s*\\},`);

    if (entry.test(text)) {
        fs.writeFileSync(file, text.replace(entry, ''));
    }
}

// Removes lines from the one matching start through the next line equal to end, along with the comments and the
// blank line above it. Returns false if start isn't found.
function _removeBlock(lines, start, end) {
    let first = lines.findIndex(line => start.test(line));

    if (first === -1) {
        return false;
    }

    const last = lines.indexOf(end, first);
    if (last === -1) {
        throw new Error(`No "${end}" after "${lines[first]}"`);
    }

    while (first > 0 && lines[first - 1].startsWith('--')) {
        first--;
    }

    if (first > 0 && lines[first - 1].trim() === '') {
        first--;
    }

    lines.splice(first, last - first + 1);
    return true;
}

function _definesLevelKey(text, levelKey) {
    return new RegExp(`LevelSettings\\.${levelKey}\\s*=|LevelSettings\\[\\s*"${levelKey}"\\s*\\]\\s*=`).test(text);
}

function _readIfExists(file) {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function _luaFilesIn(dir) {
    return fs.readdirSync(dir).flatMap(name => {
        const file = path.combine(dir, name);

        if (fs.statSync(file).isDirectory()) {
            return _luaFilesIn(file);
        }

        return name.endsWith('.lua') ? [file] : [];
    });
}
