import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';

// The mods' links in the Content. Each is a junction <folder>/<mod> to the same folder in the mod, so the level editor
// and Toolcenter work on the mod's files directly. vmb links levels/<mod> for a mod's levels and wwise/<mod> for its
// sound banks. The links in config.json name more folders of the Content's top level.
//
// The Content folder comes from config: call modTools.getContentDir() first.

// The folders vmb links for levels and sound banks. The links in config.json can't name them.
const OWN_FOLDERS = ['levels', 'wwise'];

// Adds a folder to the links in config.json, makes the mod's <folder>/<mod> if it's missing, and links it. Returns a
// list of messages.
export function addLink(modName, folder) {
    const done = [];
    const links = modConfig.links(modName);

    _checkFolder(folder);

    const modFolder = modPaths.modPath(modName, `${folder}/${modName}`);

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

    _linkFolder(modName, `${folder}/${modName}`, done);
    return done;
}

// Deletes the link of a folder in the links in config.json, and takes the folder out of them. Keeps the mod's
// <folder>/<mod>. Returns a list of messages.
export function removeLink(modName, folder) {
    const done = [];
    const links = modConfig.links(modName);

    if (!links.includes(folder)) {
        throw new Error(`${modName} has no link "${folder}" in its ${modConfig.CONFIG_FILE}`);
    }

    _unlinkFolder(modName, `${folder}/${modName}`, done);

    // Last, so a failure above can be retried with vmb remove link
    const settings = modConfig.read(modName);
    settings.links = links.filter(link => link !== folder);
    modConfig.write(modName, settings);
    done.push(`Removed "${folder}" from the links in "${modConfig.filePath(modName)}"`);

    const modFolder = modPaths.modPath(modName, `${folder}/${modName}`);

    if (fs.existsSync(modFolder)) {
        done.push(`Kept the folder "${modFolder}". Delete it if you don't need it.`);
    }

    return done;
}

// Makes the mod's links in the Content again: levels/<mod> for a mod with levels in config.json, wwise/<mod> for a mod
// with sound banks in it, and every folder in its links. Deletes the links the mod no longer needs. Returns whether the
// mod has anything to link, and a list of messages.
export function relink(modName) {
    const done = [];
    const settings = modConfig.read(modName);
    const hasLevels = Object.keys(settings.levels).length > 0;
    const hasSoundbanks = Object.keys(settings.soundbanks).length > 0;
    const links = modConfig.links(modName);
    let linked = false;

    if (hasLevels) {
        linked = linkLevels(modName, done);
    }

    if (hasSoundbanks) {
        linked = _linkIfThere(modName, `wwise/${modName}`, done) || linked;
    }

    for (const folder of links) {
        _checkFolder(folder);
        linked = _linkIfThere(modName, `${folder}/${modName}`, done) || linked;
    }

    unlinkUnused(modName, done);

    if (linked) {
        done.push(`Linked ${modName}`);
    }

    return { hasLinks: hasLevels || hasSoundbanks || links.length > 0, done };
}

// Links the mod's levels/<mod>. Returns whether it was linked.
export function linkLevels(modName, done) {
    return _linkIfThere(modName, `levels/${modName}`, done);
}

// Links the mod's wwise/<mod> into the Content, if the mod has it
export function linkSoundbanks(modName, done) {
    if (fs.existsSync(modPaths.modPath(modName, `wwise/${modName}`))) {
        _linkFolder(modName, `wwise/${modName}`, done);
    }
}

// Deletes the mod's links in the Content that nothing in config.json needs: levels/<mod> once the mod has no levels,
// wwise/<mod> once it has no sound banks, and another folder's once the links no longer name it. A dangling link
// crashes the level editor, so the mod's folder can then be deleted.
export function unlinkUnused(modName, done) {
    const settings = modConfig.read(modName);
    const hasLevels = Object.keys(settings.levels).length > 0;
    const hasSoundbanks = Object.keys(settings.soundbanks).length > 0;
    const links = modConfig.links(modName);

    if (!hasLevels) {
        _unlinkFolder(modName, `levels/${modName}`, done);
    }

    if (!hasSoundbanks) {
        _unlinkFolder(modName, `wwise/${modName}`, done);
    }

    for (const folder of _contentFolders()) {
        if (!OWN_FOLDERS.includes(folder) && !links.includes(folder)) {
            _unlinkFolder(modName, `${folder}/${modName}`, done);
        }
    }
}

// Deletes vmb's links in the Content to folders in the mods folder that are gone, like a deleted mod's. The level
// editor crashes on them. Links to anywhere else stay, even when their folder is gone.
export function removeBrokenLinks(done) {
    for (const folder of _contentFolders()) {
        const dir = modPaths.contentPath(folder);

        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const name = entry.name;
            const modFolder = modPaths.modPath(name, `${folder}/${name}`);

            if (entry.isSymbolicLink() && isModLink(name, `${folder}/${name}`) && !fs.existsSync(modFolder)) {
                const link = path.combine(dir, name);
                fs.rmdirSync(link);
                done.push(`Deleted the link "${link}" to "${modFolder}", which is gone`);
            }
        }
    }
}

// A folder for the links in config.json has to be one at the top of the Content that vmb doesn't link itself
function _checkFolder(folder) {
    if (OWN_FOLDERS.includes(folder)) {
        throw new Error(`vmb links ${folder}/<mod_name> itself. Name another folder.`);
    }

    if (!/^[\w-]+$/.test(folder) || !_contentFolders().includes(folder)) {
        throw new Error(`"${folder}" isn't a folder at the top of the Modding Tools Content, like units`);
    }
}

// The folders at the top of the Content, without links
function _contentFolders() {
    return fs
        .readdirSync(modPaths.contentPath(), { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name);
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

// Whether the Content has a link at folder that points at that folder in the mod
export function isModLink(modName, folder) {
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
