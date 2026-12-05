import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as modConfig from './mod_config.js';
import * as templates from './templates.js';

// Adds a level to a mod and sets the Modding Tools Content's level editor up to work on it (vmb add level), takes it
// out again (vmb remove level), or sets the Content up again for the levels a mod has (vmb sync). A mod's levels are
// listed in its config.json.
//
// The level's files stay in the mod, in levels/<mod_name>/<level_name>, and the Content gets a junction,
// levels/<mod_name>, to the mod's levels/<mod_name> folder, so the editor opens and saves the mod's own files. A mod
// with its own sound banks in wwise/<mod_name> gets a junction for that folder too.
// The level is registered with the Content's mod_tools DLC, which the Content has for this:
//   resource_packages/levels/<mod_name>/<level_name>.package, the level's package
//   resource_packages/dlcs/mod_tools.package, which lists it
//   scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua, its LevelSettings entry, named <level_name>
// The package is not in resource_packages/levels/debug: the game leaves levels with a package there out of its
// list of levels, and then fails when one of them ends, looking for statistics it keeps only for that list.
// The files and text vmb writes are EJS templates in embedded/templates.

const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const MOD_TOOLS_LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const MOD_TOOLS_STATISTICS = 'scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools';
const DLC_SETTINGS = 'scripts/settings/dlc_settings.lua';

// The Lua files of a level besides level.lua, which editor test runs load too, so they are plain tables
const LEVEL_DATA_FILES = ['level_settings', 'missions', 'terror_events'];

// Adds levelName to the mod in modDir and registers it in the Content in contentDir. Returns what was done, line by line.
export function addLevel(contentDir, modDir, modName, levelName) {
    const done = [];

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    // The level in the mod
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
    _registerLevel(contentDir, modName, levelName, done);
    _addTome(contentDir, modDir, modName, levelName, done, []);

    return done;
}

// Lists the level's occlusion culling tome in the mod's package and the Content's level package, once the level
// editor has computed it. A package that lists a tome that doesn't exist won't build, and Umbra can't compute one for
// an empty level, so a level without one gets a warning instead.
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

// Makes the level's Lua files in its folder, those that are missing: level.lua, its definition for mod.levels:add,
// and the plain tables it reads, which editor test runs load too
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

// Adds the level to the mod's own files, once: the level in the mod's package, the line in the mod's script that runs
// levels.lua, and the texts of the level's name and description. Each is added only if the file doesn't have it, and
// a file the mod doesn't have is left out with a note.
function _addToMod(modDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);
    const displayName = `level_${levelName}`;
    const descriptionText = `level_${levelName}_description`;

    // The mod's package: the level, and the files the editor's bake tools write next to it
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

    // The mod's script: the line that runs levels.lua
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

    // The mod's localization: the level's name and an empty description, which the map shows as none
    const localizationFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        done.push(`Left out the level's texts: there is no "${localizationFile}"`);
        return;
    }

    const text = fs.readFileSync(localizationFile, 'utf8');
    const end = text.lastIndexOf('}');

    if (new RegExp(`(^|\\s)${displayName}\\s*=`).test(text)) {
        // Already there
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

// The name the mod gives itself in its _data.lua, or its folder name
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

// Writes levels.lua again and sets the Content up again for every level in the mod's config.json, and lists each
// level's tome once it has one. Only adds what is missing. Returns the levels' names, what was done, and the levels
// that have no tome yet, line by line.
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
    }

    for (const levelName of levelNames) {
        _registerLevel(contentDir, modName, levelName, done);
        _addTome(contentDir, modDir, modName, levelName, done, warnings);
    }

    return { levelNames, done, warnings };
}

// Takes a level out of the mod and the Content, undoing addLevel except for the level's folder, which stays.
// Returns what was done, line by line.
export function removeLevel(contentDir, modDir, modName, levelName) {
    const done = [];
    const config = modConfig.read(modDir);

    if (!config.levels[levelName]) {
        throw new Error(`${modName} has no level "${levelName}" in its ${modConfig.CONFIG_FILE}`);
    }

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    delete config.levels[levelName];
    modConfig.write(modDir, config);
    done.push(`Removed the level from "${modConfig.filePath(modDir)}"`);

    _writeLevelsScript(modDir, modName, Object.keys(config.levels), done);
    _removeFromMod(modDir, modName, levelName, done);
    _unregisterLevel(contentDir, modName, levelName, done);

    done.push(
        `Kept the level's folder "${path.combine(modDir, _levelDir(modName, levelName))}". Delete it if you don't need it.`
    );
    return done;
}

// Removes the level from the mod's package and localization
function _removeFromMod(modDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);

    const packageFile = path.combine(modDir, `resource_packages/${modName}/${modName}.package`);
    if (fs.existsSync(packageFile)) {
        let removed = false;

        // The level is under level and, once it has a tome, under tome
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

// Removes the level from the Content's mod_tools DLC and deletes its package and terror events file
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

// Removes the lines from the one matching start to the first line that is exactly end, with the comment lines right
// above them and the blank line before those. Returns whether start was found.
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

// Writes the mod's levels.lua, which vmb owns: it adds each level to the game through the Custom Missions mod, with
// the level's level.lua, and returns the levels by name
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

// Links the Content's levels/<modName> to the mod's, and wwise/<modName> too if the mod has one: the game only loads
// sound banks from wwise, so editor test runs need the mod's own banks there
function _linkLevels(contentDir, modDir, modName, done) {
    _linkFolder(contentDir, modDir, `levels/${modName}`, done);

    if (fs.existsSync(path.combine(modDir, `wwise/${modName}`))) {
        _linkFolder(contentDir, modDir, `wwise/${modName}`, done);
    }
}

// Makes the Content's compiler pick up changes in the mod's linked folders. The compiler only recompiles what its
// directory watcher reports, and the watcher doesn't see changes inside a junction, but it does see a junction being
// made. So each junction to the mod is made again, and the compiler checks the folder on its next compile.
// With onlyLinked, folders the Content doesn't link to yet are left alone. Returns what was done, line by line.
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
            if (path.fix(target).toLowerCase() !== modFolder.toLowerCase()) {
                throw new Error(`"${link}" already exists and doesn't link to "${modFolder}"`);
            }

            fs.rmdirSync(link);
        }

        fs.symlinkSync(modFolder, link, 'junction');
        done.push(`Linked "${link}" to "${modFolder}" again`);
    }

    return done;
}

// The mod's folders that the Content can link to
function _linkableFolders(modName) {
    return [`levels/${modName}`, `wwise/${modName}`];
}

// Links the Content's folder to the mod's folder of the same name, unless it is linked there already
function _linkFolder(contentDir, modDir, folder, done) {
    const modFolder = path.combine(modDir, folder);
    const link = path.combine(contentDir, folder);
    const target = _linkTarget(link);

    if (target === null) {
        fs.symlinkSync(modFolder, link, 'junction');
        done.push(`Linked "${link}" to "${modFolder}"`);
    } else if (path.fix(target).toLowerCase() !== modFolder.toLowerCase()) {
        throw new Error(`"${link}" already exists and doesn't link to "${modFolder}"`);
    }
}

// Registers the level with the Content's mod_tools DLC: its package, the package in the DLC's list, and its
// LevelSettings entry. Each is added only if it is missing.
function _registerLevel(contentDir, modName, levelName, done) {
    const levelResource = _levelResource(modName, levelName);
    const levelDir = _levelDir(modName, levelName);
    const packageResource = `resource_packages/levels/${modName}/${levelName}`;

    // The level's package
    const packageFile = path.combine(contentDir, `${packageResource}.package`);
    if (!fs.existsSync(packageFile)) {
        fs.mkdirSync(path.dirname(packageFile), { recursive: true });
        fs.writeFileSync(packageFile, templates.render('content/level.package', { levelResource, levelDir }));
        done.push(`Made "${packageFile}"`);
    }

    // The package in the mod_tools DLC's list
    const modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    if (_addToList(modToolsPackage, 'package', packageResource)) {
        done.push(`Listed the package in "${modToolsPackage}"`);
    }

    // The terror events file the game loads at boot for the level
    const terrorEventsResource = `scripts/settings/terror_events/terror_events_${levelName}`;
    const terrorEventsFile = path.combine(contentDir, `${terrorEventsResource}.lua`);
    if (!fs.existsSync(terrorEventsFile)) {
        fs.mkdirSync(path.dirname(terrorEventsFile), { recursive: true });
        fs.writeFileSync(terrorEventsFile, templates.render('content/terror_events.lua', { levelName, levelDir }));
        done.push(`Made "${terrorEventsFile}"`);
    }

    // The Lua files the game loads at boot, before any level's package
    const bootFiles = [terrorEventsResource, ...LEVEL_DATA_FILES.map(name => `${levelDir}/${name}`)];
    if (bootFiles.map(file => _addToList(modToolsPackage, 'lua', file)).some(added => added)) {
        done.push(`Listed the level's Lua files in "${modToolsPackage}"`);
    }

    // The LevelSettings entry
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

// The levels the statistics file has a line for, in its order
function _statisticsLevels(statisticsFile) {
    if (!fs.existsSync(statisticsFile)) {
        return [];
    }

    const text = fs.readFileSync(statisticsFile, 'utf8');
    return Array.from(text.matchAll(/^add_level_statistics\("([a-z0-9_]+)"\)/gm), match => match[1]);
}

// Writes the statistics file with vmb's current text and a line for each level, if that changes it. Returns whether it
// did. The text is written again each time, so the Content gets vmb's changes to it.
function _writeStatistics(statisticsFile, levelNames) {
    const text = templates.render('content/statistics_definitions.lua', { levelNames });

    if (fs.existsSync(statisticsFile) && fs.readFileSync(statisticsFile, 'utf8') === text) {
        return false;
    }

    fs.writeFileSync(statisticsFile, text);
    return true;
}

// Gives the level the game's level statistics in the mod_tools DLC, which runs its statistics file at boot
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

    // The mod_tools entry in DLCSettings names the file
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

// Stops if a level of the game already uses the name, or the editor's entry for it is for another level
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

// The folder a junction or link points to, or null if there's nothing at link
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

// Adds an entry to one of a .package file's lists, such as package = [ ... ], unless the list has it. A list the file
// doesn't have is added at its end. Returns whether the entry was added.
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

// Removes an entry's first line from a .package file. Returns whether it was there.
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

// The Lua files in a folder and its subfolders
function _luaFilesIn(dir) {
    return fs.readdirSync(dir).flatMap(name => {
        const file = path.combine(dir, name);

        if (fs.statSync(file).isDirectory()) {
            return _luaFilesIn(file);
        }

        return name.endsWith('.lua') ? [file] : [];
    });
}
