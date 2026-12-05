import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as modConfig from './mod_config.js';
import * as templates from './templates.js';

// vmb add level, remove level and sync.
//
// Level files live in the mod under levels/<mod>/<level>. The Content gets a junction levels/<mod> to that folder,
// so the editor works on the mod's files directly. wwise/<mod> is linked the same way if the mod has it.
//
// The level is registered in the Content's mod_tools DLC:
//   resource_packages/levels/<mod>/<level>.package
//   resource_packages/dlcs/mod_tools.package
//   scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua
// Don't put the package in resource_packages/levels/debug. The game drops those levels from its level list and then
// crashes at level end when it looks up their statistics.
//
// Generated files come from the EJS templates in embedded/templates.

const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const MOD_TOOLS_LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const MOD_TOOLS_STATISTICS = 'scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools';
const DLC_SETTINGS = 'scripts/settings/dlc_settings.lua';
const EDITOR_REQUIRES = 'editor_requires.lua';

// Plain Lua tables next to level.lua. Editor test runs load them too.
const LEVEL_DATA_FILES = ['level_settings', 'missions', 'terror_events'];

// Returns a list of messages describing what was done.
export function addLevel(contentDir, modDir, modName, levelName) {
    const done = [];

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    const levelFile = _levelFile(modDir, modName, levelName);

    if (fs.existsSync(levelFile)) {
        done.push(`Kept the level that is already in "${levelFile}"`);
    } else {
        fs.mkdirSync(path.dirname(levelFile), { recursive: true });
        fs.writeFileSync(levelFile, templates.render('level/world.level'));
        done.push(`Made "${levelFile}"`);
    }

    _makeLevelFiles(modDir, modName, levelName, done);

    const config = modConfig.read(modDir);
    if (!config.levels[levelName]) {
        config.levels[levelName] = {};
        modConfig.write(modDir, config);
        done.push(`Listed the level in "${modConfig.filePath(modDir)}"`);
    }

    _writeLevelsScript(modDir, modName, Object.keys(config.levels), done);
    _addToMod(modDir, modName, levelName, done);
    _linkLevels(contentDir, modDir, modName, done);
    _addEditorRequires(contentDir, done);
    _registerLevel(contentDir, modName, levelName, done);
    _addTome(contentDir, modDir, modName, levelName, done, []);

    return done;
}

// The Content doesn't ship editor_requires.lua, and without it the level editor's Path Generator fails.
// A file that's already there is kept.
function _addEditorRequires(contentDir, done) {
    const file = path.combine(contentDir, EDITOR_REQUIRES);

    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, templates.render('content/editor_requires.lua'));
        done.push(`Made "${file}". Compile in ToolCenter and restart the level editor to load it.`);
    }
}

// Adds the level's tome to the mod's package and the Content's level package. A package with a missing tome won't
// build, and the editor can't compute one for an empty level, so if there's no tome yet we just warn.
function _addTome(contentDir, modDir, modName, levelName, done, warnings) {
    const levelResource = _levelResource(modName, levelName);

    if (!fs.existsSync(path.combine(modDir, `${levelResource}.tome`))) {
        warnings.push(
            `${levelName} has no world.tome yet. Compute occlusion culling in the level editor, then run vmb sync ${modName}.`
        );
        return;
    }

    const packageFiles = [
        path.combine(modDir, `resource_packages/${modName}/${modName}.package`),
        path.combine(contentDir, `resource_packages/levels/${modName}/${levelName}.package`)
    ];

    for (const packageFile of packageFiles) {
        if (fs.existsSync(packageFile) && _addToList(packageFile, 'tome', levelResource)) {
            done.push(`Listed the level's tome in "${packageFile}"`);
        }
    }
}

// Creates level.lua and the data files if they don't exist
function _makeLevelFiles(modDir, modName, levelName, done) {
    const levelDir = _levelDir(modName, levelName);
    const data = {
        modName,
        levelName,
        levelDir,
        levelResource: _levelResource(modName, levelName),
        title: _titleOf(levelName)
    };

    for (const name of ['level', ...LEVEL_DATA_FILES]) {
        const file = path.combine(modDir, `${levelDir}/${name}.lua`);

        if (!fs.existsSync(file)) {
            fs.writeFileSync(file, templates.render(`level/${name}.lua`, data));
            done.push(`Made "${file}"`);
        }
    }
}

// Adds the level to the mod's package, the levels.lua dofile to the mod's script, and the level's name and
// description to the localization. Skips anything that's already there and any file the mod doesn't have.
function _addToMod(modDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);
    const displayName = `level_${levelName}`;
    const descriptionText = `level_${levelName}_description`;

    // The level, plus the Lua files the editor's bake tools write next to it
    const packageFile = path.combine(modDir, `resource_packages/${modName}/${modName}.package`);
    if (!fs.existsSync(packageFile)) {
        done.push(`Left out the mod's package: there is no "${packageFile}"`);
    } else {
        const addedLevel = _addToList(packageFile, 'level', levelResource);
        const addedLua = _addToList(packageFile, 'lua', `${path.dirname(levelResource)}/*`);

        if (addedLevel || addedLua) {
            done.push(`Listed the level in "${packageFile}"`);
        }
    }

    const scriptFile = path.combine(modDir, `scripts/mods/${modName}/${modName}.lua`);
    const dofileLine = `local levels = mod:dofile("${_levelsScript(modName)}")`;
    if (!fs.existsSync(scriptFile)) {
        done.push(`Left out "${dofileLine}": there is no "${scriptFile}"`);
    } else {
        const text = fs.readFileSync(scriptFile, 'utf8');

        if (!text.includes(`mod:dofile("${_levelsScript(modName)}")`)) {
            const newline = _newlineOf(text);
            const lines = templates.render('mod/script_levels.lua', { levelsScript: _levelsScript(modName) }, newline);

            fs.writeFileSync(scriptFile, text.trimEnd() + newline + newline + lines);
            done.push(`Added "${dofileLine}" to "${scriptFile}"`);
        }
    }

    // An empty description shows as no description on the map
    const localizationFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        done.push(`Left out the level's texts: there is no "${localizationFile}"`);
        return;
    }

    const text = fs.readFileSync(localizationFile, 'utf8');
    const end = text.lastIndexOf('}');

    if (new RegExp(`(^|\\s)${displayName}\\s*=`).test(text)) {
        // Already added
    } else if (end === -1) {
        done.push(`Left out the level's texts: "${localizationFile}" doesn't end with a table`);
    } else {
        const newline = _newlineOf(text);
        const entries = templates.render(
            'mod/localization_level.lua',
            { levelName, title: _titleOf(levelName) },
            newline
        );
        let before = text.slice(0, end).trimEnd();

        if (before && !before.endsWith(',') && !before.endsWith('{')) {
            before += ',';
        }

        fs.writeFileSync(localizationFile, before + newline + entries + text.slice(end));
        done.push(`Added the texts ${displayName} and ${descriptionText} to "${localizationFile}"`);
    }
}

// Mod name from _data.lua, falling back to modName
function _readableName(modDir, modName) {
    const dataFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_data.lua`);

    if (!fs.existsSync(dataFile)) {
        return modName;
    }

    return /\bname\s*=\s*"([^"]*)"/.exec(fs.readFileSync(dataFile, 'utf8'))?.[1] ?? modName;
}

// my_level -> My Level
function _titleOf(levelName) {
    return levelName
        .split('_')
        .filter(word => word)
        .map(word => word[0].toUpperCase() + word.slice(1))
        .join(' ');
}

// Rewrites levels.lua and re-adds anything missing in the Content for every level in config.json.
// Returns the level names, messages and warnings.
export function syncLevels(contentDir, modDir, modName) {
    const done = [];
    const warnings = [];
    const levelNames = Object.keys(modConfig.read(modDir).levels);

    for (const levelName of levelNames) {
        _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));
    }

    if (levelNames.length > 0) {
        _writeLevelsScript(modDir, modName, levelNames, done);
        _linkLevels(contentDir, modDir, modName, done);
        _addEditorRequires(contentDir, done);
    }

    for (const levelName of levelNames) {
        _registerLevel(contentDir, modName, levelName, done);
        _addTome(contentDir, modDir, modName, levelName, done, warnings);
    }

    return { levelNames, done, warnings };
}

// Undoes addLevel, but keeps the level's folder. Returns a list of messages.
export function removeLevel(contentDir, modDir, modName, levelName) {
    const done = [];
    const config = modConfig.read(modDir);

    if (!config.levels[levelName]) {
        throw new Error(`${modName} has no level "${levelName}" in its ${modConfig.CONFIG_FILE}`);
    }

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    _removeFromMod(modDir, modName, levelName, done);
    _unregisterLevel(contentDir, modName, levelName, done);

    // Last, so a failure above can be retried with vmb remove level
    delete config.levels[levelName];
    _writeLevelsScript(modDir, modName, Object.keys(config.levels), done);
    modConfig.write(modDir, config);
    done.push(`Removed the level from "${modConfig.filePath(modDir)}"`);

    done.push(
        `Kept the level's folder "${path.combine(modDir, _levelDir(modName, levelName))}". Delete it if you don't need it.`
    );
    return done;
}

function _removeFromMod(modDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);

    const packageFile = path.combine(modDir, `resource_packages/${modName}/${modName}.package`);
    if (fs.existsSync(packageFile)) {
        let removed = false;

        // The level can be listed twice: under level and under tome
        while (_removeFromList(packageFile, levelResource)) {
            removed = true;
        }

        removed = _removeFromList(packageFile, `${path.dirname(levelResource)}/*`) || removed;

        if (removed) {
            done.push(`Removed the level from "${packageFile}"`);
        }
    }

    const localizationFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        return;
    }

    let text = fs.readFileSync(localizationFile, 'utf8');
    const removed = [];

    for (const key of [`level_${levelName}`, `level_${levelName}_description`]) {
        const entry = new RegExp(`\\r?\\n[ \\t]*${key}[ \\t]*=[ \\t]*\\{[^{}]*\\}[ \\t]*,?`);

        if (entry.test(text)) {
            text = text.replace(entry, '');
            removed.push(key);
        }
    }

    if (removed.length > 0) {
        fs.writeFileSync(localizationFile, text);
        done.push(`Removed the texts ${removed.join(' and ')} from "${localizationFile}"`);
    }
}

function _unregisterLevel(contentDir, modName, levelName, done) {
    const levelDir = _levelDir(modName, levelName);
    const packageResource = `resource_packages/levels/${modName}/${levelName}`;
    const terrorEventsResource = `scripts/settings/terror_events/terror_events_${levelName}`;

    for (const file of [`${packageResource}.package`, `${terrorEventsResource}.lua`]) {
        const fullPath = path.combine(contentDir, file);

        if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
            done.push(`Deleted "${fullPath}"`);
        }
    }

    const modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    const entries = [packageResource, terrorEventsResource, ...LEVEL_DATA_FILES.map(name => `${levelDir}/${name}`)];
    if (entries.map(entry => _removeFromList(modToolsPackage, entry)).some(removed => removed)) {
        done.push(`Removed the level from "${modToolsPackage}"`);
    }

    const levelSettingsFile = path.combine(contentDir, MOD_TOOLS_LEVEL_SETTINGS);
    const text = fs.readFileSync(levelSettingsFile, 'utf8');
    const lines = text.split(/\r?\n/);
    const removedEntry = _removeBlock(lines, new RegExp(`^LevelSettings\\.${levelName}\\s*=`), '}');
    const removedLoop = _removeBlock(
        lines,
        new RegExp(`^for .* in pairs\\(require\\("${levelDir}/level_settings"\\)\\)`),
        'end'
    );

    if (removedEntry || removedLoop) {
        fs.writeFileSync(levelSettingsFile, lines.join(_newlineOf(text)));
        done.push(`Removed LevelSettings.${levelName} from "${levelSettingsFile}"`);
    }

    const statisticsFile = path.combine(contentDir, `${MOD_TOOLS_STATISTICS}.lua`);
    const levelNames = _statisticsLevels(statisticsFile);
    if (levelNames.includes(levelName)) {
        _writeStatistics(
            statisticsFile,
            levelNames.filter(name => name !== levelName)
        );
        done.push(`Removed ${levelName}'s statistics from "${statisticsFile}"`);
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

// levels.lua is generated, never edited by hand
function _writeLevelsScript(modDir, modName, levelNames, done) {
    const file = path.combine(modDir, `${_levelsScript(modName)}.lua`);
    const text = templates.render('mod/levels.lua', {
        modName,
        readableName: _readableName(modDir, modName),
        levels: levelNames.map(levelName => ({ name: levelName, dir: _levelDir(modName, levelName) }))
    });

    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
        done.push(`Wrote "${file}"`);
    }
}

function _levelsScript(modName) {
    return `scripts/mods/${modName}/levels`;
}

function _levelDir(modName, levelName) {
    return `levels/${modName}/${levelName}`;
}

function _levelResource(modName, levelName) {
    return `levels/${modName}/${levelName}/world`;
}

function _levelFile(modDir, modName, levelName) {
    return path.combine(modDir, `${_levelResource(modName, levelName)}.level`);
}

// The game only loads sound banks from wwise, so the mod's banks need a link there too
function _linkLevels(contentDir, modDir, modName, done) {
    _linkFolder(contentDir, modDir, `levels/${modName}`, done);

    if (fs.existsSync(path.combine(modDir, `wwise/${modName}`))) {
        _linkFolder(contentDir, modDir, `wwise/${modName}`, done);
    }
}

// Recreates the junctions so the Content's compiler notices changes in them. Its file watcher doesn't see changes
// inside a junction, but it does see a new junction. With onlyLinked, skips folders that aren't linked yet.
export function refreshLinks(contentDir, modDir, modName, onlyLinked) {
    const done = [];

    for (const folder of _linkableFolders(modName)) {
        const modFolder = path.combine(modDir, folder);
        const link = path.combine(contentDir, folder);

        if (!fs.existsSync(modFolder)) {
            continue;
        }

        const target = _linkTarget(link);

        if (onlyLinked && target === null) {
            continue;
        }

        if (target !== null) {
            _checkLinkTarget(link, target, modFolder);
            fs.rmdirSync(link);
        }

        fs.symlinkSync(modFolder, link, 'junction');
        done.push(`Linked "${link}" to "${modFolder}" again`);
    }

    return done;
}

function _linkableFolders(modName) {
    return [`levels/${modName}`, `wwise/${modName}`];
}

// Returns true if the link points at modFolder, false if it points at a folder that's gone (like the mod's old
// location). Throws if it points at another folder that exists.
function _checkLinkTarget(link, target, modFolder) {
    if (path.fix(target).toLowerCase() === modFolder.toLowerCase()) {
        return true;
    }

    if (fs.existsSync(target)) {
        throw new Error(`"${link}" already exists and links to "${target}", not "${modFolder}"`);
    }

    return false;
}

// Returns what vmb sync would add to the Content for this level. Empty when it's all set up.
export function missingSetup(contentDir, modDir, modName, levelName) {
    const missing = [];
    const folder = `levels/${modName}`;
    let target = null;

    try {
        target = _linkTarget(path.combine(contentDir, folder));
    } catch {
        // A real folder in place of the link
    }

    if (target === null || path.fix(target).toLowerCase() !== path.combine(modDir, folder).toLowerCase()) {
        missing.push(`link to ${folder}`);
    }

    const packageResource = `resource_packages/levels/${modName}/${levelName}`;
    if (!fs.existsSync(path.combine(contentDir, `${packageResource}.package`))) {
        missing.push('level package');
    }

    const modToolsPackage = _readIfExists(path.combine(contentDir, MOD_TOOLS_PACKAGE));
    if (!modToolsPackage.includes(`"${packageResource}"`)) {
        missing.push('entry in mod_tools.package');
    }

    if (!_definesLevelKey(_readIfExists(path.combine(contentDir, MOD_TOOLS_LEVEL_SETTINGS)), levelName)) {
        missing.push('LevelSettings entry');
    }

    if (!_statisticsLevels(path.combine(contentDir, `${MOD_TOOLS_STATISTICS}.lua`)).includes(levelName)) {
        missing.push('level statistics');
    }

    if (!fs.existsSync(path.combine(contentDir, EDITOR_REQUIRES))) {
        missing.push(EDITOR_REQUIRES);
    }

    return missing;
}

function _readIfExists(file) {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

// Creates the junction unless it already exists. Replaces one that points at a folder that's gone.
function _linkFolder(contentDir, modDir, folder, done) {
    const modFolder = path.combine(modDir, folder);
    const link = path.combine(contentDir, folder);
    const target = _linkTarget(link);

    if (target !== null && _checkLinkTarget(link, target, modFolder)) {
        return;
    }

    if (target !== null) {
        fs.rmdirSync(link);
    }

    fs.symlinkSync(modFolder, link, 'junction');
    done.push(`Linked "${link}" to "${modFolder}"`);
}

// Adds whatever is missing to the mod_tools DLC
function _registerLevel(contentDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);
    const levelDir = _levelDir(modName, levelName);
    const packageResource = `resource_packages/levels/${modName}/${levelName}`;

    const packageFile = path.combine(contentDir, `${packageResource}.package`);
    if (!fs.existsSync(packageFile)) {
        fs.mkdirSync(path.dirname(packageFile), { recursive: true });
        fs.writeFileSync(packageFile, templates.render('content/level.package', { levelResource, levelDir }));
        done.push(`Made "${packageFile}"`);
    }

    const modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    if (_addToList(modToolsPackage, 'package', packageResource)) {
        done.push(`Listed the package in "${modToolsPackage}"`);
    }

    const terrorEventsResource = `scripts/settings/terror_events/terror_events_${levelName}`;
    const terrorEventsFile = path.combine(contentDir, `${terrorEventsResource}.lua`);
    if (!fs.existsSync(terrorEventsFile)) {
        fs.mkdirSync(path.dirname(terrorEventsFile), { recursive: true });
        fs.writeFileSync(terrorEventsFile, templates.render('content/terror_events.lua', { levelName, levelDir }));
        done.push(`Made "${terrorEventsFile}"`);
    }

    // Loaded at boot, before any level package
    const bootFiles = [terrorEventsResource, ...LEVEL_DATA_FILES.map(name => `${levelDir}/${name}`)];
    if (bootFiles.map(file => _addToList(modToolsPackage, 'lua', file)).some(added => added)) {
        done.push(`Listed the level's Lua files in "${modToolsPackage}"`);
    }

    const levelSettingsFile = path.combine(contentDir, MOD_TOOLS_LEVEL_SETTINGS);
    const levelSettings = fs.readFileSync(levelSettingsFile, 'utf8');
    if (!_definesLevelKey(levelSettings, levelName)) {
        const entry = templates.render(
            'content/level_settings.lua',
            { levelName, levelResource, packageResource, levelDir },
            _newlineOf(levelSettings)
        );
        fs.appendFileSync(levelSettingsFile, entry);
        done.push(`Added LevelSettings.${levelName} to "${levelSettingsFile}"`);
    }

    _addStatistics(contentDir, levelName, done);
}

function _statisticsLevels(statisticsFile) {
    if (!fs.existsSync(statisticsFile)) {
        return [];
    }

    const text = fs.readFileSync(statisticsFile, 'utf8');
    return Array.from(text.matchAll(/^add_level_statistics\("([a-z0-9_]+)"\)/gm), match => match[1]);
}

// Regenerates the whole file so template changes reach the Content. Returns false if nothing changed.
function _writeStatistics(statisticsFile, levelNames) {
    const text = templates.render('content/statistics_definitions.lua', { levelNames });

    if (fs.existsSync(statisticsFile) && fs.readFileSync(statisticsFile, 'utf8') === text) {
        return false;
    }

    fs.writeFileSync(statisticsFile, text);
    return true;
}

// The game needs the level's statistics when it's won. In the game the Custom Missions mod adds them, but a game
// launched from ToolCenter has no mods, so we add them to the mod_tools DLC.
function _addStatistics(contentDir, levelName, done) {
    const statisticsFile = path.combine(contentDir, `${MOD_TOOLS_STATISTICS}.lua`);
    const levelNames = _statisticsLevels(statisticsFile);
    const added = !levelNames.includes(levelName);

    if (added) {
        levelNames.push(levelName);
    }

    if (_writeStatistics(statisticsFile, levelNames)) {
        done.push(added ? `Added ${levelName}'s statistics to "${statisticsFile}"` : `Updated "${statisticsFile}"`);
    }

    const modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    if (_addToList(modToolsPackage, 'lua', MOD_TOOLS_STATISTICS)) {
        done.push(`Listed the statistics file in "${modToolsPackage}"`);
    }

    // Register the file in mod_tools' DLCSettings entry
    const dlcSettingsFile = path.combine(contentDir, DLC_SETTINGS);
    const dlcSettings = fs.readFileSync(dlcSettingsFile, 'utf8');

    if (dlcSettings.includes(`"${MOD_TOOLS_STATISTICS}"`)) {
        return;
    }

    const levelSettingsLine =
        /^([ \t]*)level_settings = "scripts\/settings\/dlcs\/mod_tools\/level_settings_mod_tools",[ \t]*$/m;
    const match = levelSettingsLine.exec(dlcSettings);

    if (!match) {
        throw new Error(`Couldn't find the mod_tools DLC's level_settings line in "${dlcSettingsFile}"`);
    }

    const [line, indent] = match;
    const newline = _newlineOf(dlcSettings);
    const entry = `${indent}statistics_definitions = {${newline}${indent}\t"${MOD_TOOLS_STATISTICS}",${newline}${indent}},`;
    const end = match.index + line.length;

    fs.writeFileSync(dlcSettingsFile, dlcSettings.slice(0, end) + newline + entry + dlcSettings.slice(end));
    done.push(`Named the statistics file in the mod_tools DLC's settings in "${dlcSettingsFile}"`);
}

// Throws if the name is taken by a game level or by another mod's level
function _checkLevelKeyFree(contentDir, levelKey, levelResource) {
    for (const file of _luaFilesIn(path.combine(contentDir, 'scripts'))) {
        const text = fs.readFileSync(file, 'utf8');

        if (!_definesLevelKey(text, levelKey)) {
            continue;
        }

        const isOurs = file.endsWith(MOD_TOOLS_LEVEL_SETTINGS) && text.includes(`level_name = "${levelResource}"`);
        if (!isOurs) {
            throw new Error(`The game already has a level named "${levelKey}" (${file}). Choose another name.`);
        }
    }
}

function _definesLevelKey(text, levelKey) {
    return new RegExp(`LevelSettings\\.${levelKey}\\s*=|LevelSettings\\[\\s*"${levelKey}"\\s*\\]\\s*=`).test(text);
}

// Returns the junction's target, or null if it doesn't exist
function _linkTarget(link) {
    let stats;

    try {
        stats = fs.lstatSync(link);
    } catch {
        return null;
    }

    if (!stats.isSymbolicLink()) {
        throw new Error(`"${link}" already exists and is a folder, not a link`);
    }

    return fs.readlinkSync(link);
}

// Adds an entry to a list in a .package file, like package = [ ... ], creating the list if needed.
// Returns false if the entry was already there.
function _addToList(packageFile, listName, entry) {
    const text = fs.readFileSync(packageFile, 'utf8');
    const newline = _newlineOf(text);
    const match = new RegExp(`(^|\\n)${listName}\\s*=\\s*\\[[^\\]]*`).exec(text);

    if (match?.[0].includes(`"${entry}"`)) {
        return false;
    }

    if (!match) {
        const before = text.trimEnd();
        const gap = before ? newline + newline : '';
        fs.writeFileSync(packageFile, `${before}${gap}${listName} = [${newline}\t"${entry}"${newline}]${newline}`);
        return true;
    }

    const end = match.index + match[0].length;
    const before = text.slice(0, end).trimEnd();

    fs.writeFileSync(packageFile, `${before}${newline}\t"${entry}"${newline}${text.slice(end)}`);
    return true;
}

// Removes the first occurrence of an entry from a .package file. Returns false if it wasn't there.
function _removeFromList(packageFile, entry) {
    const text = fs.readFileSync(packageFile, 'utf8');
    const escaped = entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const line = new RegExp(`^[ \\t]*"${escaped}"[ \\t]*,?[ \\t]*\\r?\\n`, 'm');

    if (!line.test(text)) {
        return false;
    }

    fs.writeFileSync(packageFile, text.replace(line, ''));
    return true;
}

function _newlineOf(text) {
    return text.includes('\r\n') ? '\r\n' : '\n';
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
