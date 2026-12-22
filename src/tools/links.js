import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';

// The mods' links in the Content. Each is a junction at a path in the Content to the same path in the mod, so the level
// editor and Toolcenter work on the mod's files directly. vmb links levels/<mod> for a mod's levels and wwise/<mod> for
// its sound banks, and each path in the links in config.json.
//
// The Content folder comes from config: call modTools.getContentDir() first.

// Adds a path to the links in config.json, makes the mod's folder there if it's missing, and links it. Returns a list
// of messages.
export function addLink(modName, folder) {
    const done = [];
    const links = modConfig.links(modName);

    folder = _checkPath(folder);

    const modFolder = modPaths.modPath(modName, folder);

    if (!fs.existsSync(modFolder)) {
        fs.mkdirSync(modFolder, { recursive: true });
        done.push(`Made the folder "${modFolder}"`);
    }

    if (!links.includes(folder)) {
        const settings = modConfig.read(modName);
        settings.links = [...links, folder];
        modConfig.write(modName, settings);
        done.push(`Listed "${folder}" in the links in "${modConfig.filePath(modName)}"`);
    }

    _linkFolder(modName, folder, done);
    return done;
}

// Deletes the link at a path in the links in config.json, and takes the path out of them. Keeps the mod's folder.
// Returns a list of messages.
export function removeLink(modName, folder) {
    const done = [];
    const links = modConfig.links(modName);

    folder = _checkPath(folder);

    if (!links.includes(folder)) {
        throw new Error(`${modName} has no link "${folder}" in its ${modConfig.CONFIG_FILE}`);
    }

    _unlinkFolder(modName, folder, done);

    // Last, so a failure above can be retried with vmb remove link
    const settings = modConfig.read(modName);
    settings.links = links.filter(link => link !== folder);
    modConfig.write(modName, settings);
    done.push(`Removed "${folder}" from the links in "${modConfig.filePath(modName)}"`);

    return done;
}

// Makes the mod's links in the Content again: levels/<mod> and wwise/<mod> for a mod with levels in config.json, and
// every path in its links. Deletes the level and sound bank links the mod no longer needs. Returns whether the mod has
// anything to link, and a list of messages.
export function relink(modName) {
    const done = [];
    const hasLevels = Object.keys(modConfig.read(modName).levels).length > 0;
    const links = modConfig.links(modName);
    let linked = false;

    if (hasLevels) {
        linked = linkLevels(modName, done);
    } else {
        unlinkUnused(modName, done);
    }

    for (const folder of links) {
        linked = _linkIfThere(modName, _checkPath(folder), done) || linked;
    }

    if (linked) {
        done.push(`Linked ${modName}`);
    }

    return { hasLinks: hasLevels || links.length > 0, done };
}

// Links the mod's levels/<mod>, and its wwise/<mod> if it has one. Returns whether the levels were linked.
export function linkLevels(modName, done) {
    const linked = _linkIfThere(modName, `levels/${modName}`, done);

    linkSoundbanks(modName, done);
    return linked;
}

// Links the mod's wwise/<mod> into the Content, if the mod has it
export function linkSoundbanks(modName, done) {
    if (fs.existsSync(modPaths.modPath(modName, `wwise/${modName}`))) {
        _linkFolder(modName, `wwise/${modName}`, done);
    }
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

            if (isModLink(name, `${folder}/${name}`) && !fs.existsSync(modFolder)) {
                const link = path.combine(dir, name);
                fs.rmdirSync(link);
                done.push(`Deleted the link "${link}" to "${modFolder}", which is gone`);
            }
        }
    }
}

// Whether the Content has a link at folder that points at that folder in the mod
export function isModLink(modName, folder) {
    const target = _linkTargetIfLink(modPaths.contentPath(folder));

    return target !== null && path.fix(target).toLowerCase() === modPaths.modPath(modName, folder).toLowerCase();
}

// A path in the links is relative to the mod and to the Content, and stays inside both. Returns it with forward
// slashes and no slash at the end.
function _checkPath(folder) {
    const fixed = folder.replace(/\\/g, '/').replace(/\/+$/, '');
    const parts = fixed.split('/');

    if (!fixed || /^[a-z]:/i.test(fixed) || parts.some(part => part === '' || part === '.' || part === '..')) {
        throw new Error(`"${folder}" must be a folder's path in the mod, like units/my_enemies`);
    }

    return fixed;
}

// A link to a folder that isn't there crashes the level editor, so without the mod's folder there's none. Returns
// whether the folder was linked.
function _linkIfThere(modName, folder, done) {
    const modFolder = modPaths.modPath(modName, folder);

    if (fs.existsSync(modFolder)) {
        _linkFolder(modName, folder, done);
        return true;
    }

    _unlinkFolder(modName, folder, done);
    done.push(`Left out the link to "${modFolder}": the folder isn't there`);
    return false;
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

    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(modFolder, link, 'junction');

    if (!linked) {
        done.push(`Linked "${link}" to "${modFolder}"`);
    }
}

// Deletes the link to the mod's folder. Leaves anything else alone.
function _unlinkFolder(modName, folder, done) {
    const link = modPaths.contentPath(folder);

    if (isModLink(modName, folder)) {
        fs.rmdirSync(link);
        done.push(`Deleted the link "${link}"`);
    }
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
