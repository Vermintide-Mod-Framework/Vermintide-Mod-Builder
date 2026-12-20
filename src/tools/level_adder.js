import fs from 'node:fs';

import * as path from '../lib/path.js';
import * as packageFile from '../lib/package_file.js';
import { newlineOf } from '../lib/str.js';

import * as contentSetup from './content_setup.js';
import * as levelsPackage from './levels_package.js';
import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';
import * as templates from './templates.js';

// vmb add level, remove level, generate and link: the level's files in the mod, and the links to them in the Content.
//
// Level files live in the mod under levels/<mod>/<level>. The Content gets a junction levels/<mod> to that folder,
// so the editor works on the mod's files directly. wwise/<mod> is linked the same way if the mod has it, and its
// banks are listed in the levels' packages in the Content.
// content_setup.js registers the levels in the Content.
//
// The Content folder comes from config: call modTools.getContentDir() first.
// Generated files come from the EJS templates in embedded/templates.

// Plain Lua tables next to level.lua. Editor test runs load them too.
const LEVEL_DATA_FILES = [
    'level_settings',
    'missions',
    'mission_templates',
    'terror_events',
    'conflict_settings',
    'game_tables',
    'dialogue',
    'achievements'
];

const GUI_SHADER = 'gui:DIFFUSE_MAP';
const GUI_POINT_SAMPLE_SHADER = 'gui:DIFFUSE_MAP:POINT_SAMPLE';
// The shader of a picture drawn inside a list that cuts off what is scrolled out of it, as the game's own masked
// materials use
const GUI_MASKED_SHADER = 'gui_gradient:DIFFUSE_MAP:MASKED';

// Returns a list of messages describing what was done.
export function addLevel(modName, levelName) {
    const done = [];

    contentSetup.checkLevelKeyFree(modName, levelName);

    const levelFile = modPaths.modPath(modName, `${modPaths.levelResource(modName, levelName)}.level`);

    if (fs.existsSync(levelFile)) {
        done.push(`Kept the level that is already in "${levelFile}"`);
    } else {
        fs.mkdirSync(path.dirname(levelFile), { recursive: true });
        fs.writeFileSync(levelFile, templates.render('level/world.level'));
        done.push(`Made "${levelFile}"`);
    }

    _makeLevelFiles(modName, levelName, done);

    const settings = modConfig.read(modName);
    if (!settings.levels[levelName]) {
        settings.levels[levelName] = {};
        modConfig.write(modName, settings);
        done.push(`Listed the level in "${modConfig.filePath(modName)}"`);
    }

    // A level uses the game's skydome and environment, so it doesn't build without the game's files
    if (!settings.dependencies.bundle) {
        settings.dependencies.bundle = true;
        modConfig.write(modName, settings);
        done.push(`Turned on dependencies.bundle in "${modConfig.filePath(modName)}"`);
    }

    _writeLevelsScript(modName, Object.keys(settings.levels), done);
    _addToMod(modName, levelName, done);
    _linkLevels(modName, done);
    contentSetup.addEditorRequires(done);
    contentSetup.register(modName, [levelName], done);
    _addTome(modName, levelName, done);
    _addSoundbanks(modName, levelName, done);

    return done;
}

// Links the mod's wwise/<mod> into the Content, if the mod has it
export function linkSoundbanks(modName, done) {
    if (fs.existsSync(modPaths.modPath(modName, `wwise/${modName}`))) {
        _linkFolder(modName, `wwise/${modName}`, done);
    }
}

// Lists the mod's sound banks in its levels' packages in the Content, so Toolcenter test runs load them
export function addSoundbanksToLevels(modName, done) {
    for (const levelName of Object.keys(modConfig.read(modName).levels)) {
        _addSoundbanks(modName, levelName, done);
    }
}

export function removeSoundbankFromLevels(modName, bankResource, done) {
    for (const levelName of Object.keys(modConfig.read(modName).levels)) {
        const levelPackage = modPaths.contentPath(`resource_packages/levels/${modName}/${levelName}.package`);

        if (fs.existsSync(levelPackage) && packageFile.removeFromList(levelPackage, bankResource)) {
            done.push(`Removed the bank from "${levelPackage}"`);
        }
    }
}

// Rewrites levels.lua for every level in config.json. With the Content, also re-adds anything missing there, apart from
// the links, which vmb link makes, and removes the levels that are gone. Returns the level names and messages.
export function generateLevels(modName, hasContent) {
    const done = [];
    const levelNames = Object.keys(modConfig.read(modName).levels);

    if (hasContent) {
        contentSetup.removeGoneLevels(done);

        for (const levelName of levelNames) {
            contentSetup.checkLevelKeyFree(modName, levelName);
        }
    }

    if (levelNames.length === 0) {
        return { levelNames, done };
    }

    _writeLevelsScript(modName, levelNames, done);

    if (hasContent) {
        contentSetup.addEditorRequires(done);

        contentSetup.register(modName, levelNames, done);

        for (const levelName of levelNames) {
            _addTome(modName, levelName, done);
            _addSoundbanks(modName, levelName, done);
        }
    }

    return { levelNames, done };
}

// Undoes addLevel, but keeps the level's folder. Returns a list of messages.
export function removeLevel(modName, levelName) {
    const done = [];
    const settings = modConfig.read(modName);

    if (!settings.levels[levelName]) {
        throw new Error(`${modName} has no level "${levelName}" in its ${modConfig.CONFIG_FILE}`);
    }

    _removeFromMod(modName, levelName, done);
    contentSetup.unregister(modName, levelName, done);

    // Last, so a failure above can be retried with vmb remove level
    delete settings.levels[levelName];
    _writeLevelsScript(modName, Object.keys(settings.levels), done);
    modConfig.write(modName, settings);
    done.push(`Removed the level from "${modConfig.filePath(modName)}"`);

    unlinkUnused(modName, done);

    // Names only the files that are there
    const levelFolder = modPaths.modPath(modName, modPaths.levelDir(modName, levelName));
    const loadingScreen = modPaths.modPath(modName, `${_pictures(modName, levelName).at(-1).material}.material`);
    const kept = [
        fs.existsSync(levelFolder) && `the level's folder "${levelFolder}"`,
        fs.existsSync(loadingScreen) && `the level's loading screen material "${loadingScreen}"`
    ].filter(Boolean);
    const them = kept.length > 1 ? 'them' : 'it';

    if (kept.length > 0) {
        done.push(`Kept ${kept.join(' and ')}. Delete ${them} if you don't need ${them}.`);
    }

    // Generate lists every level in the levels folder, until the mod has none in config.json
    if (fs.existsSync(levelFolder) && Object.keys(settings.levels).length > 0) {
        done.push(`The level stays in levels.package until you delete its folder.`);
    }

    return done;
}

// Returns what's missing in the Content for this level: the link, which vmb link makes, and what vmb generate adds.
// Empty when it's all set up.
export function missingSetup(modName, levelName) {
    const folder = `levels/${modName}`;
    let target = null;

    try {
        target = _linkTarget(modPaths.contentPath(folder));
    } catch {
        // A real folder in place of the link
    }

    const linked =
        target !== null && path.fix(target).toLowerCase() === modPaths.modPath(modName, folder).toLowerCase();

    return [...(linked ? [] : [`link to ${folder}`]), ...contentSetup.missingSetup(modName, levelName)];
}

// Adds the level's tome to the Content's level package once the level editor has made it. A package that lists a
// missing tome won't build.
function _addTome(modName, levelName, done) {
    const levelResource = modPaths.levelResource(modName, levelName);

    if (!fs.existsSync(modPaths.modPath(modName, `${levelResource}.tome`))) {
        return;
    }

    const file = modPaths.contentPath(`resource_packages/levels/${modName}/${levelName}.package`);

    if (fs.existsSync(file) && packageFile.addToList(file, 'tome', levelResource)) {
        done.push(`Listed the level's tome in "${file}"`);
    }
}

// Lists the mod's banks from config.json in the level's package in the Content. The game's own level packages list
// their banks the same way.
function _addSoundbanks(modName, levelName, done) {
    const levelPackage = modPaths.contentPath(`resource_packages/levels/${modName}/${levelName}.package`);

    if (!fs.existsSync(levelPackage)) {
        return;
    }

    for (const bankName of Object.keys(modConfig.read(modName).soundbanks)) {
        const bankResource = `wwise/${modName}/${bankName}`;

        if (packageFile.addToList(levelPackage, 'wwise_dep', bankResource)) {
            done.push(`Listed the bank ${bankResource} in "${levelPackage}"`);
        }
    }
}

// Creates level.lua, the data files and the pictures if they don't exist
function _makeLevelFiles(modName, levelName, done) {
    const levelDir = modPaths.levelDir(modName, levelName);
    const data = {
        modName,
        levelName,
        levelDir,
        levelResource: modPaths.levelResource(modName, levelName),
        title: _titleOf(levelName),
        pictures: _pictureNames(modName, levelName)
    };

    for (const name of ['level', ...LEVEL_DATA_FILES]) {
        const file = modPaths.modPath(modName, `${levelDir}/${name}.lua`);

        if (!fs.existsSync(file)) {
            fs.writeFileSync(file, templates.render(`level/${name}.lua`, data));
            done.push(`Made "${file}"`);
        }
    }

    for (const { picture, material, entries } of _pictures(modName, levelName)) {
        const made = [];
        const png = modPaths.modPath(modName, `${picture}.png`);
        const texture = modPaths.modPath(modName, `${picture}.texture`);
        const materialFile = modPaths.modPath(modName, `${material}.material`);

        if (!fs.existsSync(png)) {
            templates.copy(`level/${path.basename(picture)}.png`, png);
            made.push(png);
        }

        if (!fs.existsSync(texture)) {
            fs.writeFileSync(texture, templates.render('level/picture.texture', { picture }));
            made.push(texture);
        }

        if (!fs.existsSync(materialFile)) {
            fs.mkdirSync(path.dirname(materialFile), { recursive: true });
            fs.writeFileSync(materialFile, templates.render('level/picture.material', { picture, entries }));
            made.push(materialFile);
        }

        made.forEach(file => done.push(`Made "${file}"`));
    }
}

// The names level.lua and level_settings.lua give Custom Missions for the level's pictures. In the game, two mods can have a level with the
// same name, so they have the mod's name too.
function _pictureNames(modName, levelName) {
    const levelDir = modPaths.levelDir(modName, levelName);
    const name = `${modName}_${levelName}`;

    return {
        levelImage: `level_image_${name}`,
        levelImageMaterial: `${levelDir}/level_image`,
        smallLevelImage: `level_image_${name}_small`,
        smallLevelImageMaterial: `${levelDir}/small_level_image`,
        loadingScreen: `loading_screen_${name}`
    };
}

// The level's pictures. picture is the path of the PNG and its texture, without the extension.
// The game only looks for a loading screen's material in materials/ui/loading_screens, so it isn't in the level's
// folder. Its entries have the names the game's own loading screens use.
function _pictures(modName, levelName) {
    const levelDir = modPaths.levelDir(modName, levelName);
    const names = _pictureNames(modName, levelName);

    return [
        {
            picture: `${levelDir}/level_image`,
            material: names.levelImageMaterial,
            // The masked one is for lists that are scrolled, such as Okri's Challenges
            entries: [
                { name: names.levelImage, shader: GUI_SHADER },
                { name: `${names.levelImage}_masked`, shader: GUI_MASKED_SHADER }
            ]
        },
        {
            picture: `${levelDir}/small_level_image`,
            material: names.smallLevelImageMaterial,
            entries: [{ name: names.smallLevelImage, shader: GUI_SHADER }]
        },
        {
            picture: `${levelDir}/loading_screen`,
            material: `materials/ui/loading_screens/${names.loadingScreen}`,
            entries: [
                { name: 'loading_screen', shader: GUI_SHADER },
                { name: 'loading_screen_point_sample', shader: GUI_POINT_SAMPLE_SHADER }
            ]
        }
    ];
}

// Adds the level's Lua files and pictures to the mod's package, the levels.lua dofile to the mod's script, and the
// level's name and description to the localization. Skips anything that's already there and any file the mod doesn't
// have. The level itself goes in the levels package, which vmb generate writes.
function _addToMod(modName, levelName, done) {
    const levelResource = modPaths.levelResource(modName, levelName);
    const displayName = `level_${levelName}`;
    const descriptionText = `level_${levelName}_description`;

    // The level's Lua files, including the ones the editor's bake tools write next to it, and its pictures. The game
    // needs them before the levels package loads.
    const modPackage = modPaths.modPackage(modName);
    if (!fs.existsSync(modPackage)) {
        done.push(`Left out the mod's package: there is no "${modPackage}"`);
    } else {
        const addedLua = packageFile.addToList(modPackage, 'lua', `${path.dirname(levelResource)}/*`);
        let addedPictures = false;

        for (const { material } of _pictures(modName, levelName)) {
            addedPictures = packageFile.addToList(modPackage, 'material', material) || addedPictures;
        }

        if (addedLua) {
            done.push(`Listed the level's Lua files in "${modPackage}"`);
        }

        if (addedPictures) {
            done.push(`Listed the level's pictures in "${modPackage}"`);
        }
    }

    const scriptFile = modPaths.modPath(modName, `scripts/mods/${modName}/${modName}.lua`);
    const dofileLine = `local levels = mod:dofile("${_levelsScript(modName)}")`;
    if (!fs.existsSync(scriptFile)) {
        done.push(`Left out "${dofileLine}": there is no "${scriptFile}"`);
    } else {
        const text = fs.readFileSync(scriptFile, 'utf8');

        if (!text.includes(`mod:dofile("${_levelsScript(modName)}")`)) {
            const newline = newlineOf(text);
            const lines = templates.render('mod/script_levels.lua', { levelsScript: _levelsScript(modName) }, newline);
            const getMod = new RegExp(
                `^local mod = get_mod\\(["']${RegExp.escape(modName)}["']\\)[^\\r\\n]*\\r?\\n`,
                'm'
            ).exec(text);

            if (getMod) {
                const end = getMod.index + getMod[0].length;
                fs.writeFileSync(scriptFile, text.slice(0, end) + lines + text.slice(end));
                done.push(`Added "${dofileLine}" to "${scriptFile}"`);
            } else {
                done.push(
                    `Couldn't add the levels to "${scriptFile}". Add these lines under the line that gets the mod yourself:` +
                        newline +
                        lines
                );
            }
        }
    }

    // An empty description shows as no description on the map
    const localizationFile = modPaths.modPath(modName, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        done.push(`Left out the level's texts: there is no "${localizationFile}"`);
        return;
    }

    const text = fs.readFileSync(localizationFile, 'utf8');
    const end = text.lastIndexOf('}');

    if (_hasText(text, displayName)) {
        return;
    }

    const newline = newlineOf(text);
    const entries = templates.render('mod/localization_level.lua', { levelName, title: _titleOf(levelName) }, newline);

    // The texts go in before the last "}", so nothing can come after it
    if (end === -1 || text.slice(end + 1).trim() !== '') {
        done.push(`Couldn't add the level's texts to "${localizationFile}". Add them yourself:` + newline + entries);
    } else {
        let before = text.slice(0, end).trimEnd();

        if (before && !before.endsWith(',') && !before.endsWith('{')) {
            before += ',';
        }

        fs.writeFileSync(localizationFile, before + newline + entries + text.slice(end));
        done.push(`Added the texts ${displayName} and ${descriptionText} to "${localizationFile}"`);
    }
}

function _removeFromMod(modName, levelName, done) {
    const levelResource = modPaths.levelResource(modName, levelName);

    const modPackage = modPaths.modPackage(modName);
    if (fs.existsSync(modPackage)) {
        let removed = false;

        // The level can be listed twice: under level and under tome
        while (packageFile.removeFromList(modPackage, levelResource)) {
            removed = true;
        }

        removed = packageFile.removeFromList(modPackage, `${path.dirname(levelResource)}/*`) || removed;

        for (const { material } of _pictures(modName, levelName)) {
            removed = packageFile.removeFromList(modPackage, material) || removed;
        }

        if (removed) {
            done.push(`Removed the level from "${modPackage}"`);
        }
    }

    const localizationFile = modPaths.modPath(modName, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        return;
    }

    let text = fs.readFileSync(localizationFile, 'utf8');
    const removed = [];
    const left = [];

    for (const key of [`level_${levelName}`, `level_${levelName}_description`]) {
        // Only an entry with no "{" inside it can be cut out
        const entry = new RegExp(`\\r?\\n[ \\t]*${key}[ \\t]*=[ \\t]*\\{[^{}]*\\}[ \\t]*,?`);

        if (entry.test(text)) {
            text = text.replace(entry, '');
            removed.push(key);
        } else if (_hasText(text, key)) {
            left.push(key);
        }
    }

    if (removed.length > 0) {
        fs.writeFileSync(localizationFile, text);
        done.push(`Removed the texts ${removed.join(' and ')} from "${localizationFile}"`);
    }

    if (left.length > 0) {
        done.push(`Couldn't remove the texts ${left.join(' and ')} from "${localizationFile}". Remove them yourself.`);
    }
}

// Whether the localization file has an entry for the text. A commented out entry doesn't count.
function _hasText(text, key) {
    return new RegExp(`^[ \\t]*${key}[ \\t]*=`, 'm').test(text);
}

// Mod name from _data.lua, falling back to modName
function _readableName(modName) {
    const dataFile = modPaths.modPath(modName, `scripts/mods/${modName}/${modName}_data.lua`);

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

// levels.lua is generated, never edited by hand. It gives every level the levels package and config.json's packages.
function _writeLevelsScript(modName, levelNames, done) {
    const file = modPaths.modPath(modName, `${_levelsScript(modName)}.lua`);
    const text = templates.render('mod/levels.lua', {
        modName,
        readableName: _readableName(modName),
        levelsPackage: levelsPackage.packageName(modName),
        packages: modConfig.packages(modName),
        levels: levelNames.map(levelName => ({ name: levelName, dir: modPaths.levelDir(modName, levelName) }))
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

// The levels.lua that generate writes
export function levelsScriptFile(modName) {
    return modPaths.modPath(modName, `${_levelsScript(modName)}.lua`);
}

// Makes the mod's links in the Content again, for a mod with levels in config.json. Deletes the links the mod no
// longer needs. The Content folder has to be in config. Returns whether the mod has levels, and a list of messages.
export function relinkLevels(modName) {
    const done = [];
    const hasLevels = Object.keys(modConfig.read(modName).levels).length > 0;

    if (hasLevels) {
        if (_linkLevels(modName, done)) {
            done.push(`Linked ${modName}`);
        }
    } else {
        unlinkUnused(modName, done);
    }

    return { hasLevels, done };
}

// Deletes the mod's links in the Content that nothing in config.json needs: levels/<mod> once the mod has no levels,
// and wwise/<mod> once it has no levels and no sound banks. A dangling link crashes the level editor, so the mod's
// folder can then be deleted.
export function unlinkUnused(modName, done) {
    const settings = modConfig.read(modName);
    const hasLevels = Object.keys(settings.levels).length > 0;
    const hasSoundbanks = Object.keys(settings.soundbanks).length > 0;

    if (!hasLevels) {
        _unlinkFolder(modName, `levels/${modName}`, done);
    }

    if (!hasLevels && !hasSoundbanks) {
        _unlinkFolder(modName, `wwise/${modName}`, done);
    }
}

// A link to a folder that isn't there crashes the level editor, so without the mod's levels folder there's none
function _linkLevels(modName, done) {
    const folder = `levels/${modName}`;

    const linked = fs.existsSync(modPaths.modPath(modName, folder));

    if (linked) {
        _linkFolder(modName, folder, done);
    } else {
        _unlinkFolder(modName, folder, done);
        done.push(`Left out the link to "${modPaths.modPath(modName, folder)}": the folder isn't there`);
    }

    linkSoundbanks(modName, done);
    return linked;
}

// Creates the junction, or makes it again if it exists, so Toolcenter's compiler notices changes in the mod's folder.
// Its file watcher doesn't see changes inside a junction, but it does see a new junction. Replaces one that points at
// a folder that's gone.
function _linkFolder(modName, folder, done) {
    const modFolder = modPaths.modPath(modName, folder);
    const link = modPaths.contentPath(folder);
    const target = _linkTarget(link);
    const linked = target !== null && _checkLinkTarget(link, target, modFolder);

    if (target !== null) {
        fs.rmdirSync(link);
    }

    fs.symlinkSync(modFolder, link, 'junction');

    if (!linked) {
        done.push(`Linked "${link}" to "${modFolder}"`);
    }
}

// Deletes the link to the mod's folder. Leaves anything else alone.
function _unlinkFolder(modName, folder, done) {
    const link = modPaths.contentPath(folder);

    if (_isModLink(modName, folder)) {
        fs.rmdirSync(link);
        done.push(`Deleted the link "${link}"`);
    }
}

// Deletes vmb's links in the Content to folders in the mods folder that are gone, like a deleted mod's. The level
// editor crashes on them. Links to anywhere else stay, even when their folder is gone.
export function removeBrokenLinks(done) {
    for (const folder of ['levels', 'wwise']) {
        const dir = modPaths.contentPath(folder);

        if (!fs.existsSync(dir)) {
            continue;
        }

        for (const name of fs.readdirSync(dir)) {
            const modFolder = modPaths.modPath(name, `${folder}/${name}`);

            if (_isModLink(name, `${folder}/${name}`) && !fs.existsSync(modFolder)) {
                const link = path.combine(dir, name);
                fs.rmdirSync(link);
                done.push(`Deleted the link "${link}" to "${modFolder}", which is gone`);
            }
        }
    }
}

// Whether the Content has a link at folder that points at that folder in the mod
function _isModLink(modName, folder) {
    const target = _linkTargetIfLink(modPaths.contentPath(folder));

    return target !== null && path.fix(target).toLowerCase() === modPaths.modPath(modName, folder).toLowerCase();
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

// Returns the link's target, or null if there's no link there
function _linkTargetIfLink(link) {
    try {
        return fs.lstatSync(link).isSymbolicLink() ? fs.readlinkSync(link) : null;
    } catch {
        return null;
    }
}
