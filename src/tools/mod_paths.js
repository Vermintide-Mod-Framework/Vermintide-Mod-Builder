// Paths that the level, sound bank and Content tools all build

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

// A path in the Modding Tools Content
export function contentPath(relative = '') {
    return path.combine(config.get('contentDir'), relative);
}

// A path in the mod's folder
export function modPath(modName, relative = '') {
    return path.combine(config.modDir(modName), relative);
}

// The mod's own package file
export function modPackage(modName) {
    return modPath(modName, `resource_packages/${modName}/${modName}.package`);
}

// The package file with the mod's levels
export function levelsPackage(modName) {
    return modPath(modName, `resource_packages/${modName}/levels.package`);
}

// The levels script that generate writes, as the mod's script loads it with mod:dofile
export function levelsScript(modName) {
    return `scripts/mods/${modName}/levels`;
}

// The levels script's file in the mod
export function levelsScriptFile(modName) {
    return modPath(modName, `${levelsScript(modName)}.lua`);
}

// A level's folder, the same in the mod and in the Content
export function levelDir(modName, levelName) {
    return `levels/${modName}/${levelName}`;
}

// A level's resource name, without the .level extension
export function levelResource(modName, levelName) {
    return `${levelDir(modName, levelName)}/world`;
}
