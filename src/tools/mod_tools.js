import vdf from 'vdf';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as reg from '../lib/reg.js';

import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';
import * as cl from '../modules/cl.js';

// Checks an array of mod names, returns a new array
// that contains modName, modDir, whether mod has .cfg file and an error message
export async function validateModNames(modNames, cfgMustExist) {

    const modInfo = [];

    for (const modName of modNames) {

        if (!modName) {
            continue;
        }

        const modDir = getModDir(modName);

        let error = '';
        const cfgPath = cfg.getPath(modName);
        const cfgExists = await pfs.accessibleFile(cfgPath);

        if (!validModName(modName)) {
            error = `Folder name "${modDir}" is invalid`;
        }
        else if (!await pfs.accessibleDir(modDir)) {
            error = `Folder "${modDir}" doesn't exist`;
        }
        else if (!cfgExists && cfgMustExist) {
            error = `${cfg.getBase()} not found in "${cfg.getDir(modName)}"`;
        }

        modInfo.push({ modName, modDir, cfgExists, error });
    }

    return modInfo;
}

// Why modName isn't a mod's folder, or '' if it is
export async function modFolderError(modName) {
    const modDir = getModDir(modName);

    if (!validModName(modName)) {
        return `Folder name "${modDir}" is invalid`;
    }

    if (!await pfs.accessibleDir(modDir)) {
        return `Folder "${modDir}" doesn't exist`;
    }

    return '';
}

// Returns whether mod name is valid
export function validModName(modName) {
    return typeof modName === 'string' && !!modName && /^[0-9a-zA-Z_\- %]+$/.test(modName);
}

// Gets workshop item id from .cfg file
export async function getModId(modName) {

    // Read .cfg file
    let cfgData;
    const cfgPath = cfg.getPath(modName);
    try {
        cfgData = await cfg.readFile(cfgPath);
    }
    catch {
        throw new Error(`${cfg.getBase()} not found in ${cfg.getDir(modName)}`);
    }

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

// The steamapps folder with the app's manifest, among library folders listed as "1", "2" and so on
async function _findSteamAppsDir(libraryDirs, appManifestName) {
    for (let i = 1; libraryDirs[String(i)]; i++) {
        const steamAppsDir = path.combine(libraryDirs[String(i)], 'SteamApps');

        if (await pfs.accessibleFile(path.combine(steamAppsDir, appManifestName))) {
            return steamAppsDir;
        }
    }
}

// Return steamapps folder path of a specific app
export async function getSteamAppsDir(appId) {

    const appKey = 'HKEY_CURRENT_USER\\Software\\Valve\\Steam';
    const value = 'SteamPath';
    let steamDir;

    // Find steam installation directory in win registry
    try {
        steamDir = await reg.get(appKey, value);
    }
    catch (error) {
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
    }
    catch (error) {
        throw new Error(`${error}\nCouldn't read ${vdfName}`, { cause: error });
    }

    let data;
    try {
        data = vdf.parse(file);
    }
    catch (error) {
        throw new Error(`${error}\nCouldn't parse ${vdfName}`, { cause: error });
    }

    // Check all other steam library folders for app's manifest file. The old format lists the folders' paths, the
    // new one objects with a path.
    let libraryDirs;
    if (data.LibraryFolders) {
        libraryDirs = data.LibraryFolders;
    }
    else if (data.libraryfolders) {
        libraryDirs = Object.fromEntries(Object.entries(data.libraryfolders).map(([key, folder]) => [key, folder?.path]));
    }
    else {
        throw new Error(`Missing key (LibraryFolders|libraryfolders) in ${vdfName}. Found keys: [${Object.keys(data).join(', ')}]`);
    }

    const appsDir = await _findSteamAppsDir(libraryDirs, appManifestName);
    if (appsDir) {
        return appsDir;
    }

    throw new Error(`SteamApps folder for app ${appId} not found`);
}

// Returns the folder of a steam app
export async function getAppDir(appId) {

    // Find in which steamapps folder the app manifest file is
    const steamAppsDir = await getSteamAppsDir(appId);

    const appManifestName = `appmanifest_${appId}.acf`;
    let data;

    // Read and parse app manifest file
    try {
        data = vdf.parse(await pfs.readFile(path.combine(steamAppsDir, appManifestName), 'utf-8'));
    }
    catch (error) {
        throw new Error(`${error}\nCoudln't parse ${appManifestName}`, { cause: error });
    }

    // Get intall dir name from app manifest data
    const installDir = data.AppState?.installdir;
    if (installDir === undefined) {
        throw new Error(`Coudln't parse ${appManifestName}`);
    }

    // Return absolute path to app install dir
    return path.combine(steamAppsDir, 'common', installDir);
}

// Gets mod tools placement from steam's intall location
export async function getModToolsDir() {

    let toolsDir;

    if (config.get('useFallback')) {
        console.log(`Using fallback mod tools folder.`);
    }
    else {

        // Get app location
        try {
            toolsDir = await getAppDir(config.get('toolsId'));
        }
        catch (error) {
            print.error(error);
        }

        if (!toolsDir) {
            print.error('Vermintide mod SDK folder not found, using fallback.');
        }
    }

    // Use fallback path if no found
    toolsDir ||= config.get('fallbackToolsDir');

    // Check that the path is correct by finding stingray exe inside the app
    if (!await pfs.accessibleFile(path.combine(toolsDir, config.get('stingrayDir'), config.get('stingrayExe')))) {

        throw new Error(
            `Mod tools not found in "${toolsDir}".\n` +
            `You need to install Vermintide Mod Tools from Steam client or specify a valid fallback path.`
        );
    }

    console.log(`Mod tools folder "${toolsDir}"`);
    return toolsDir;
}

// Gets the Modding Tools Content's project folder (its "content" folder), the game's source content that
// the level editor works in, from steam's install location or the fallback
export async function getContentDir() {

    const contentId = config.get('contentId');
    let appDir;

    if (!config.get('useFallback')) {
        try {
            appDir = await getAppDir(contentId);
        }
        catch (error) {
            print.error(error);
        }

        if (!appDir) {
            print.error('Modding Tools Content folder not found, using fallback.');
        }
    }

    appDir ||= config.get('fallbackContentDir');

    // The project folder has the game's scripts
    const contentDir = path.combine(appDir, 'content');
    if (!await pfs.accessibleFile(path.combine(contentDir, 'scripts/boot.lua'))) {
        throw new Error(
            `Modding Tools Content not found in "${appDir}".\n` +
            `You need to install it from Steam client or specify a valid fallback path.`
        );
    }

    console.log(`Modding Tools Content folder "${contentDir}"`);
    return contentDir;
}

// Gets workshop folder placement from steam's install location
export async function getWorkshopDir() {
    const gameId = config.get('gameId');

    let steamAppsDir;

    if (config.get('useFallback')) {
        console.log(`Using fallback SteamApps folder.`);
    }
    else {

        // Get steamapps folder location
        try {
            steamAppsDir = await getSteamAppsDir(gameId);
        }
        catch (error) {
            print.error(error);
        }

        if (!steamAppsDir) {
            print.error('SteamApps folder not found, using fallback.');
        }
    }

    // Use fallback path if no found
    steamAppsDir ||= config.get('fallbackSteamAppsDir');

    // Check that steamapps path is valid
    if (!await pfs.accessibleDir(steamAppsDir)) {
        throw new Error(`SteamApps folder "${steamAppsDir}" not found.\nYou need to specify a valid fallback path.`);
    }

    // workshop/content/gameId might not exist, so we append it after checking that the path is valid
    const workshopDir = path.combine(steamAppsDir, 'workshop/content', gameId);
    console.log(`Workshop folder "${workshopDir}"`);
    return workshopDir;
}

// Returns modsDir/modName
export function getModDir(modName) {
    return path.combine(config.get('modsDir'), modName);
}

// returns tempDir/modNameV2
export function getTempDir(modName) {
    return path.combine(config.get('tempDir'), `${modName}V2`);
}

// Gets bundle dir location from mod's .cfg file
export async function getBundleDir(modName) {
    const cfgPath = cfg.getPath(modName);
    const cfgData = await cfg.readFile(cfgPath);
    const bundleDir = cfg.getMappedValue(cfgData, 'bundleDir', 'string');
    return path.absolutify(path.fix(bundleDir), getModDir(modName));
}

// Returns defaultBundleDir/modName
export function getDefaultBundleDir(modName) {
    return path.absolutify(config.get('defaultBundleDir'), getModDir(modName));
}

// Returns an object with all create/upload/publish params
export function getWorkshopParams() {

    const modName = getFirstModName();
    const modTitle = cl.get('t', 'title') || modName;

    return {
        name: modName,
        title: modTitle,
        description: cl.get('d', 'desc', 'description') || modTitle + ' description',
        language: cl.get('l', 'language') || 'english',
        visibility: cl.get('v', 'visibility') || 'private',
        content: cl.get('c', 'content'),
        tags: cl.get('tags') || ''
    };
}

// Returns first modName from command line params
export function getFirstModName() {
    return cl.getPlainArgs()[0] || '';
}

// Returns an array of mod names either from command line params or from scanning modDir folder
export async function getModNames() {

    // Get mod names from cl params
    let modNames = cl.getPlainArgs();

    if (modNames.length > 0) {
        return modNames;
    }

    // No mod names in cl params
    try {
        modNames = await pfs.getDirs(config.get('modsDir'), config.get('ignoredDirs'));
    }
    catch (error) {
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
    const ignoreBuildErrors = cl.get('e', 'ignore-errors', 'ignore-build-errors') ?? config.get('ignoreBuildErrors');

    const copySource = config.get('copySource');

    const useModCore = cl.get('useModCore', 'use-mod-core', 'core', 'c') || false;

    return { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore };
}

// Returns modsDir/modName/modName.mod
export function getModFilePath(modName) {
    return path.combine(getModDir(modName), modName + config.get('modFileExtension'));
}
