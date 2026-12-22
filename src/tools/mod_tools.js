import fs from 'node:fs';

import vdf from 'vdf';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as reg from '../lib/reg.js';

import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';
import * as cl from '../modules/cl.js';

// Checks every mod's folder, and its .cfg file if cfgMustExist is set. Returns each mod's modName, modDir and whether
// it has a .cfg file. Throws with all the problems at once, so a mistyped name stops the command before it does
// anything.
export async function validateModNames(modNames, cfgMustExist) {
    const modInfo = [];
    const errors = [];

    for (const modName of modNames) {
        if (!modName) {
            continue;
        }

        const modDir = config.modDir(modName);

        const cfgPath = cfg.getPath(modName);
        const cfgExists = await pfs.accessibleFile(cfgPath);

        let error = await modFolderError(modName);
        if (!error && !cfgExists && cfgMustExist) {
            error = `${cfg.getBase()} not found in "${cfg.getDir(modName)}"`;
        }

        if (error) {
            errors.push(error);
        }

        modInfo.push({ modName, modDir, cfgExists });
    }

    if (errors.length > 0) {
        throw new Error(errors.join('\n'));
    }

    return modInfo;
}

// Returns an error message, or '' if the mod folder is fine
export async function modFolderError(modName) {
    const modDir = config.modDir(modName);

    if (!validModName(modName)) {
        return `Folder name "${modDir}" is invalid`;
    }

    if (!(await pfs.accessibleDir(modDir))) {
        return `Folder "${modDir}" doesn't exist`;
    }

    // Windows finds the folder whatever the case, but the name goes into the mod's Lua, where VMF needs it exact
    const folderName = fs.readdirSync(config.get('modsDir')).find(name => name.toLowerCase() === modName.toLowerCase());

    if (folderName && folderName !== modName) {
        return `The folder is named ${folderName}, not ${modName}. Use ${folderName}.`;
    }

    return '';
}

// Returns whether mod name is valid
export function validModName(modName) {
    return typeof modName === 'string' && !!modName && /^[0-9a-zA-Z_\- %]+$/.test(modName);
}

// Whether the mod's .cfg has a Workshop item id. The uploader writes it once it made the item.
export async function hasModId(modName) {
    try {
        await getModId(modName);
        return true;
    } catch {
        return false;
    }
}

export async function getModId(modName) {
    // Read .cfg file
    const cfgPath = cfg.getPath(modName);
    if (!(await pfs.accessibleFile(cfgPath))) {
        throw new Error(`${cfg.getBase()} not found in ${cfg.getDir(modName)}`);
    }

    const cfgData = await cfg.readFile(cfgPath);

    // Get id from .cfg file
    const modId = cfg.getValue(cfgData, 'published_id', 'number');

    if (typeof modId !== 'string') {
        throw new Error(
            `Item ID not found in "${cfgPath}".\n` +
                `You need to publish your mod to workshop before you can work with it.\n` +
                `Alternatively, you can specify the workshop item id with --id param.`
        );
    }

    return modId;
}

// Library folders are keyed "1", "2", etc
async function _findSteamAppsDir(libraryDirs, appManifestName) {
    for (let i = 1; libraryDirs[String(i)]; i++) {
        const steamAppsDir = path.combine(libraryDirs[String(i)], 'SteamApps');

        if (await pfs.accessibleFile(path.combine(steamAppsDir, appManifestName))) {
            return steamAppsDir;
        }
    }
}

// Return steamapps folder path of a specific app
async function getSteamAppsDir(appId) {
    const appKey = 'HKEY_CURRENT_USER\\Software\\Valve\\Steam';
    const value = 'SteamPath';
    let steamDir;

    // Find steam installation directory in win registry
    try {
        steamDir = await reg.get(appKey, value);
    } catch (error) {
        throw new Error(`${error}\nSteam installation directory not found`, { cause: error });
    }

    const appManifestName = `appmanifest_${appId}.acf`;
    const steamAppsDir = path.combine(steamDir, 'SteamApps');

    // Check if the main steam folder has a manifest file for the requested app in it
    if (await pfs.accessibleFile(path.combine(steamAppsDir, appManifestName))) {
        return steamAppsDir;
    }

    const vdfName = 'libraryfolders.vdf';

    // Read other steam library folders from libraryfolders.vdf
    let file;
    try {
        file = await pfs.readFile(path.combine(steamAppsDir, vdfName), 'utf-8');
    } catch (error) {
        throw new Error(`${error}\nCouldn't read ${vdfName}`, { cause: error });
    }

    let data;
    try {
        data = vdf.parse(file);
    } catch (error) {
        throw new Error(`${error}\nCouldn't parse ${vdfName}`, { cause: error });
    }

    // Check all other steam library folders for app's manifest file.
    // Old format: { "1": path }, new format: { "1": { path } }
    let libraryDirs;
    if (data.LibraryFolders) {
        libraryDirs = data.LibraryFolders;
    } else if (data.libraryfolders) {
        libraryDirs = Object.fromEntries(
            Object.entries(data.libraryfolders).map(([key, folder]) => [key, folder?.path])
        );
    } else {
        throw new Error(
            `Missing key (LibraryFolders|libraryfolders) in ${vdfName}. Found keys: [${Object.keys(data).join(', ')}]`
        );
    }

    const appsDir = await _findSteamAppsDir(libraryDirs, appManifestName);
    if (appsDir) {
        return appsDir;
    }

    throw new Error(`SteamApps folder for app ${appId} not found`);
}

// Returns the folder of a steam app
async function getAppDir(appId) {
    // Find in which steamapps folder the app manifest file is
    const steamAppsDir = await getSteamAppsDir(appId);

    const appManifestName = `appmanifest_${appId}.acf`;
    let data;

    // Read and parse app manifest file
    try {
        data = vdf.parse(await pfs.readFile(path.combine(steamAppsDir, appManifestName), 'utf-8'));
    } catch (error) {
        throw new Error(`${error}\nCoudln't parse ${appManifestName}`, { cause: error });
    }

    // Get install dir name from app manifest data
    const installDir = data.AppState?.installdir;
    if (installDir === undefined) {
        throw new Error(`Coudln't parse ${appManifestName}`);
    }

    // Return absolute path to app install dir
    return path.combine(steamAppsDir, 'common', installDir);
}

// Gets mod tools placement from steam's install location. Once found, it's kept in config, so it's looked up and printed
// once.
export async function getModToolsDir() {
    if (config.has('toolsDir')) {
        return config.get('toolsDir');
    }

    let toolsDir;

    if (config.get('useFallback')) {
        print.log(`Using fallback mod tools folder.`);
    } else {
        // Get app location
        try {
            toolsDir = await getAppDir(config.get('toolsId'));
        } catch (error) {
            print.error(error);
        }

        if (!toolsDir) {
            print.error('Modding Tools folder not found, using fallback.');
        }
    }

    // Use fallback path if no found
    toolsDir ||= config.get('fallbackToolsDir');

    // Check that the path is correct by finding the compiler inside the app
    if (!(await pfs.accessibleFile(path.combine(toolsDir, config.get('compilerDir'), config.get('compilerExe'))))) {
        throw new Error(
            `Mod tools not found in "${toolsDir}".\n` +
                `You need to install Vermintide 2 Modding Tools from the Steam client or specify a valid fallback path.`
        );
    }

    print.log(`Mod tools folder "${toolsDir}"`);
    config.set('toolsDir', toolsDir);
    return toolsDir;
}

// Returns the Content's "content" folder, from Steam or the fallback path. Throws if it isn't installed. Once found,
// it's kept in config, where the level and generate code reads it.
export async function getContentDir() {
    if (config.has('contentDir')) {
        return config.get('contentDir');
    }

    const appDir = await _getContentAppDir(false);
    const contentDir = await _keepContentDir(appDir);

    if (!contentDir) {
        throw new Error(
            `Modding Tools Content not found in "${appDir}".\n` +
                `You need to install it from Steam client or specify a valid fallback path.`
        );
    }

    return contentDir;
}

// Like getContentDir, for commands that work without the Content: returns null if it isn't installed, and prints
// nothing
export async function findContentDir() {
    if (config.has('contentDir')) {
        return config.get('contentDir');
    }

    return _keepContentDir(await _getContentAppDir(true));
}

// The Content's folder from Steam, or the fallback path if Steam doesn't have it
async function _getContentAppDir(quiet) {
    if (config.get('useFallback')) {
        return config.get('fallbackContentDir');
    }

    let appDir;
    try {
        appDir = await getAppDir(config.get('contentId'));
    } catch (error) {
        if (!quiet) {
            print.error(error);
        }
    }

    if (!appDir && !quiet) {
        print.error('Modding Tools Content folder not found, using fallback.');
    }

    return appDir || config.get('fallbackContentDir');
}

// Keeps the Content's "content" folder in config and returns it, or returns null if the Content isn't there
async function _keepContentDir(appDir) {
    const contentDir = path.combine(appDir, 'content');

    if (!(await pfs.accessibleFile(path.combine(contentDir, 'scripts/boot.lua')))) {
        return null;
    }

    config.set('contentDir', contentDir);
    return contentDir;
}

// Gets workshop folder placement from steam's install location
export async function getWorkshopDir() {
    const gameId = config.get('gameId');

    let steamAppsDir;

    if (config.get('useFallback')) {
        print.log(`Using fallback SteamApps folder.`);
    } else {
        // Get steamapps folder location
        try {
            steamAppsDir = await getSteamAppsDir(gameId);
        } catch (error) {
            print.error(error);
        }

        if (!steamAppsDir) {
            print.error('SteamApps folder not found, using fallback.');
        }
    }

    // Use fallback path if no found
    steamAppsDir ||= config.get('fallbackSteamAppsDir');

    // Check that steamapps path is valid
    if (!(await pfs.accessibleDir(steamAppsDir))) {
        throw new Error(`SteamApps folder "${steamAppsDir}" not found.\nYou need to specify a valid fallback path.`);
    }

    // workshop/content/gameId might not exist, so we append it after checking that the path is valid
    const workshopDir = path.combine(steamAppsDir, 'workshop/content', gameId);
    print.log(`Workshop folder "${workshopDir}"`);
    return workshopDir;
}

// The game's bundle folder. Uses the fallback SteamApps folder if Steam can't find the game.
export async function getGameBundleDir() {
    let gameDir;

    if (!config.get('useFallback')) {
        try {
            gameDir = await getAppDir(config.get('gameId'));
        } catch (error) {
            print.error(error);
        }
    }

    gameDir ||= path.combine(config.get('fallbackSteamAppsDir'), 'common/Warhammer Vermintide 2');

    const bundleDir = path.combine(gameDir, 'bundle');

    if (!(await pfs.accessibleFile(path.combine(bundleDir, 'compression.dictionary')))) {
        throw new Error(`Vermintide 2's bundles not found in "${bundleDir}"`);
    }

    return bundleDir;
}

// returns tempDir/modNameV2
export function getTempDir(modName) {
    return path.combine(config.get('tempDir'), `${modName}V2`);
}

// Gets bundle dir location from mod's .cfg file
export async function getBundleDir(modName) {
    const cfgPath = cfg.getPath(modName);
    const cfgData = await cfg.readFile(cfgPath);
    const bundleDir = cfg.getMappedValue(cfgPath, cfgData, 'bundleDir');
    return path.absolutify(path.fix(bundleDir), config.modDir(modName));
}

// Bundle folders from all of the mod's .cfg files, or the default one. These aren't compiled.
export async function getBundleDirs(modName) {
    let bundleDir;

    try {
        bundleDir = await getBundleDir(modName);
    } catch {
        bundleDir = getDefaultBundleDir(modName);
    }

    const { bundleDirs } = await getRelevantCfgParams(modName, bundleDir);
    return bundleDirs;
}

// Returns arrays with bundle dirs and item previews from all .cfg files
export async function getRelevantCfgParams(modName, targetBundleDir, targetItemPreview) {
    const modDir = config.modDir(modName);
    const bundleDirs = targetBundleDir ? [targetBundleDir] : [];
    const itemPreviews = targetItemPreview ? [targetItemPreview] : [];

    for (const fileName of await pfs.getFileNames(modDir)) {
        const filePath = path.combine(modDir, fileName);

        if (path.parse(filePath).ext !== '.cfg' || !(await pfs.accessibleFile(filePath))) {
            continue;
        }

        const cfgData = await cfg.readFile(filePath);
        const { bundleDir, itemPreview } = getParamsFromCfgData(modName, filePath, cfgData);

        if (bundleDir && !bundleDirs.includes(bundleDir)) {
            bundleDirs.push(bundleDir);
        }

        if (itemPreview && !itemPreviews.includes(itemPreview)) {
            itemPreviews.push(itemPreview);
        }
    }

    return { bundleDirs, itemPreviews };
}

export function getParamsFromCfgData(modName, cfgPath, cfgData) {
    const modDir = config.modDir(modName);
    let bundleDir, itemPreview, error;

    try {
        bundleDir = path.absolutify(path.fix(cfg.getMappedValue(cfgPath, cfgData, 'bundleDir')), modDir);
    } catch (cfgError) {
        bundleDir = null;
        error = cfgError;
    }

    try {
        itemPreview = path.absolutify(path.fix(cfg.getMappedValue(cfgPath, cfgData, 'itemPreview')), modDir);
    } catch {
        itemPreview = null;
    }

    return { bundleDir, itemPreview, error };
}

// Returns the default bundle folder inside the mod's folder
export function getDefaultBundleDir(modName) {
    return path.absolutify(config.get('defaultBundleDir'), config.modDir(modName));
}

// Returns an object with all create/upload/publish params
export function getWorkshopParams() {
    const modName = getFirstModName();
    const modTitle = cl.get('title') || modName;

    return {
        name: modName,
        title: modTitle,
        description: cl.get('description') || modTitle + ' description',
        language: cl.get('language') || 'english',
        visibility: cl.get('visibility') || 'private',
        content: cl.get('content'),
        tags: cl.get('tags') || ''
    };
}

// Returns first modName from command line params
export function getFirstModName() {
    return cl.getPlainArgs()[0] || '';
}

// Returns an array of mod names either from command line params or from scanning the mods folder
export async function getModNames() {
    // Get mod names from cl params
    let modNames = cl.getPlainArgs();

    if (modNames.length > 0) {
        return modNames;
    }

    // No mod names in cl params
    try {
        modNames = await pfs.getDirs(config.get('modsDir'), config.get('ignoredDirs'));
    } catch (error) {
        modNames = [];
        print.error(error);
    }

    // Ignore folder names starting with .
    if (!config.get('includeDotFiles')) {
        modNames = modNames.filter(modName => !modName.startsWith('.'));
    }

    return modNames;
}

// Returns an object with all build params
export async function getBuildParams() {
    const verbose = cl.get('verbose') || false;
    const shouldRemoveTemp = cl.get('clean') || false;
    const modNames = await getModNames();

    const modId = modNames.length === 1 ? cl.get('id') : null;
    const makeWorkshopCopy = !cl.get('no-workshop');
    const ignoreBuildErrors = cl.get('ignore-errors') ?? config.get('ignoreBuildErrors');

    const copySource = config.get('copySource');

    // Not -c, which is the content folder for create and publish
    const useModCore = cl.get('core') || false;

    return { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore };
}

// Returns modsDir/modName/modName.mod
export function getModFilePath(modName) {
    return path.combine(config.modDir(modName), modName + config.get('modFileExtension'));
}
