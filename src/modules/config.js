import os from 'node:os';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';

import * as cl from './cl.js';

const defaultTempDir = '.temp';

const CONFIG_FILE = '.vmbrc';

// Data that's written to default .vmbrc
// Also used as a fallback for missing values
const defaultData = {
    mods_dir: 'mods',
    temp_dir: '',

    game_id: '552500',

    tools_id: '866060',

    fallback_tools_dir: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 SDK/',

    // Vermintide 2 Modding Tools Content, the level editor's project
    content_id: '2448250',

    fallback_content_dir: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools Content/',

    fallback_steamapps_dir: 'C:/Program Files (x86)/Steam/steamapps/',

    use_fallback: false,

    copy_source_code: false,

    template_dir: '.template-vmf',

    template_preview_image: 'item_preview.png',

    template_core_files: ['core/**'],

    include_dot_files: false,

    ignored_dirs: [],

    // Extra folders for vmb resolve to look in, besides the Content. Resource paths are relative to them.
    source_dirs: [],

    // Always run in this order, whatever order they're listed in
    watch_actions: ['sync', 'resolve', 'build'],

    ignore_build_errors: false
};

// Data from external file/object that's been merged with defaultData
let data = {};

// Actual config values
const values = {
    dir: undefined, // Folder with config file
    filename: CONFIG_FILE, // Name of config file
    exeDir: undefined, // Folder with vmb executable

    modsDir: undefined, // Folder with mods
    tempDir: undefined, // Folder for temp files created by the compiler
    gameId: undefined, // Steam app id of Vermintide 2
    toolsId: undefined, // Steam app id of the Modding Tools

    fallbackToolsDir: undefined, // Fallback Modding Tools folder
    contentId: undefined, // Steam app id of the Modding Tools Content
    fallbackContentDir: undefined, // Fallback Modding Tools Content folder
    contentDir: undefined, // The Content's "content" folder, set by modTools.getContentDir
    fallbackSteamAppsDir: undefined, // Fallback steamapps folder
    includeDotFiles: undefined, // Whether to ignore files & folders starting with .
    ignoredDirs: undefined, // Folders that are ignored when scanning for mods
    sourceDirs: undefined, // Folders mods can take resources from besides the Modding Tools Content
    watchActions: undefined, // What vmb watch does when a mod changes

    templateDir: undefined, // Folder with template for creating new mods
    itemPreview: undefined, // Name of item preview image file

    // These will be replaced in the template
    templateName: '%%name',
    templateTitle: '%%title',
    templateDescription: '%%description',

    // Files in template
    templateCoreFiles: undefined, // Globs, relative to the template, of files create copies without changes

    defaultBundleDir: 'bundleV2', // Default folder in which the built bundle is gonna be stored
    bundleExtension: '.mod_bundle', // Extension of built bundle file
    modFileExtension: '.mod', // Extension of .mod file
    streamFileExtension: '.stream', // Extension of .stream file

    ignoreBuildErrors: undefined, // Determines whether the compiler's exit code should be ignored
    useFallback: undefined, // Determines whether config paths should be used instead of looking them up
    copySource: undefined, // Should source be copied when building mods

    // Paths to mod tools relative to the mod tools folder
    uploaderDir: 'ugc_uploader/',
    uploaderExe: 'ugc_tool.exe',
    uploaderGameConfig: 'steam_appid.txt',
    compilerDir: 'sdk/engine/win64/dev/',
    compilerExe: 'stingray_win64_dev_x64.exe'
};

// Returns key value, throws if it's undefined
export function get(key) {
    if (values[key] === undefined) {
        throw new Error(`Config key "${key}" is undefined`);
    }

    return values[key];
}

export function has(key) {
    return values[key] !== undefined;
}

// modsDir/modName
export function modDir(modName) {
    return path.combine(get('modsDir'), modName);
}

// Sets pairs of keys and values
export function set(...pairs) {
    for (let i = 0; i < pairs.length; i += 2) {
        values[pairs[i]] = pairs[i + 1];
    }
}

// Reads and validates config data from file or object
// Path of the file is determined by cl params
export async function readData(optionalData) {
    // Set config filename to [object Object] if an object is provided
    const filename = optionalData ? optionalData.toString() : CONFIG_FILE;

    const execDir = path.fix(path.dirname(process.execPath));
    const cwd = path.fix(process.cwd());

    // Set exe location as current working directory if --cwd flag is set
    const exeDir = cl.get('cwd') ? cwd : execDir;

    // Set directory with .vmbrc
    const dir = await _getConfigDir(filename, cwd, exeDir);

    print.log(`Using ${filename} in "${dir}"`);

    // Save values
    values.dir = dir;
    values.filename = filename;
    values.exeDir = exeDir;

    // Read data from file or object
    const shouldReset = cl.get('reset');
    data = optionalData || (await _readData(path.combine(dir, filename), shouldReset));

    _validateData(shouldReset);
}

// Defines config values based on read data
export async function parseData() {
    const { modsDir, tempDir } = await _getModsDir(data.mods_dir, data.temp_dir);
    values.modsDir = modsDir;
    values.tempDir = tempDir;

    // App ids
    values.gameId = data.game_id;
    values.toolsId = data.tools_id;

    values.includeDotFiles = cl.get('dot') ?? data.include_dot_files;

    // Other config params
    values.fallbackToolsDir = path.absolutify(data.fallback_tools_dir);
    values.fallbackSteamAppsDir = path.absolutify(data.fallback_steamapps_dir);
    values.contentId = data.content_id;
    values.fallbackContentDir = path.absolutify(data.fallback_content_dir);
    values.ignoredDirs = data.ignored_dirs;
    values.sourceDirs = _getSourceDirs(data.source_dirs);
    values.watchActions = data.watch_actions;

    values.templateDir = await _getTemplateDir(data.template_dir);
    values.itemPreview = data.template_preview_image;

    // Files in template
    values.templateCoreFiles = [values.itemPreview, ...data.template_core_files];

    values.ignoreBuildErrors = data.ignore_build_errors;
    values.useFallback = cl.get('use-fallback') ?? data.use_fallback;
    values.copySource = cl.get('source') ?? data.copy_source_code;
}

// Returns a shallow copy of data
export function getData() {
    return { ...data };
}

// Sets local config data based on cl args. If a key can't be set, nothing is set and it returns false.
export function setData() {
    const changes = [];
    let allValid = true;

    for (const key of Object.keys(defaultData)) {
        const value = cl.get(key);

        if (value === undefined) {
            continue;
        }

        const defaultValue = defaultData[key];

        if (value === 'null') {
            changes.push([key, defaultValue]);
        } else if (typeof defaultValue === 'string') {
            changes.push([key, String(value)]);
        } else if (typeof defaultValue === 'boolean') {
            changes.push([key, value === 'false' ? false : Boolean(value)]);
        } else {
            print.error(`Cannot set key "${key}" because it is an object. Modify ${values.filename} directly.`);
            allValid = false;
        }
    }

    if (!allValid) {
        return false;
    }

    for (const [key, value] of changes) {
        print.log(`Set "${key}" to "${value}"`);
        data[key] = value;
    }

    return true;
}

// Writes data to file if it wasn't taken from an object
export async function writeData() {
    if (values.filename === data.toString()) {
        return;
    }

    await pfs.writeFile(path.combine(values.dir, values.filename), JSON.stringify(data, null, '\t'));
}

// Returns path to .vmbrc
async function _getConfigDir(filename, cwd, exeDir) {
    const homedir = path.fix(os.homedir());

    const rcClPath = cl.get('rc') || '';
    const rcCwdPath = path.combine(cwd, filename);
    const rcHomePath = homedir && path.combine(homedir, filename);
    let rcClModsDirPath = '';

    let clModsDir = cl.get('folder') || '';
    if (clModsDir) {
        clModsDir = path.absolutify(String(clModsDir));
        rcClModsDirPath = path.combine(clModsDir, filename);
    }

    if (rcClPath) {
        // Use .vmbrc folder from cl params
        return path.absolutify(String(rcClPath));
    } else if (rcClModsDirPath && (await pfs.accessibleFile(rcClModsDirPath))) {
        // Use .vmbrc from modsDir set via cl param
        return clModsDir;
    } else if (await pfs.accessibleFile(rcCwdPath)) {
        // Use .vmbrc from current working directory
        return cwd;
    } else if (rcHomePath && (await pfs.accessibleFile(rcHomePath))) {
        // Use .vmbrc from %userprofile%
        return homedir;
    } else {
        // Otherwise use exe location as .vmbrc file location
        return exeDir;
    }
}

// Merges and validates data from .vmbrc
function _validateData(shouldReset) {
    if (!data || typeof data !== 'object') {
        throw new Error(`Invalid config data in ${values.filename}`);
    }

    // Merge with default values, overwrite if --reset flag was set
    for (const [key, defaultValue] of Object.entries(defaultData)) {
        const value = data[key];

        if (shouldReset || value === undefined || value === null) {
            data[key] = defaultValue;
            continue;
        }

        // Check that value has the same type as default value
        if (!Array.isArray(value) && Array.isArray(defaultValue)) {
            throw new Error(
                `Invalid value in ${values.filename}: ` + `"${key}" must be of type array, was ${typeof value} instead.`
            );
        }

        if (typeof value !== typeof defaultValue) {
            throw new Error(
                `Invalid value in ${values.filename}: ` +
                    `"${key}" must be of type ${typeof defaultValue}, was ${typeof value} instead.`
            );
        }
    }

    // Moved to each mod's config.json as ignored_dirs
    if (data.ignored_dirs_per_mod?.length > 0) {
        throw new Error(
            `"ignored_dirs_per_mod" in ${values.filename} is now "ignored_dirs" in each mod's config.json. Move it there.`
        );
    }

    delete data.ignored_dirs_per_mod;
}

// vmb 1 kept some settings once for each game, like game_id1 and game_id2, and "game" picked which. vmb 2 only makes
// Vermintide 2 mods, so each of these has one key.
const VMB1_GAME_KEYS = [
    'game_id',
    'tools_id',
    'fallback_tools_dir',
    'fallback_steamapps_dir',
    'content_id',
    'fallback_content_dir',
    'bundle_extension',
    'use_new_format'
];

// vmb 1's own defaults for Vermintide 2. A setting still at one of these gets vmb 2's default instead.
const VMB1_DEFAULTS = {
    fallback_tools_dir: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools/'
};

// Moves vmb 1's Vermintide 2 settings to their own keys, unless those are set, and drops its Vermintide 1 settings
// and "game". Returns what it changed.
export function migrateVmb1Data(fileData) {
    if (!fileData || typeof fileData !== 'object' || Array.isArray(fileData)) {
        return [];
    }

    const moved = [];
    const removed = [];

    if ('game' in fileData) {
        delete fileData.game;
        removed.push('game');
    }

    for (const key of VMB1_GAME_KEYS) {
        if (`${key}1` in fileData) {
            delete fileData[`${key}1`];
            removed.push(`${key}1`);
        }

        if (!(`${key}2` in fileData)) {
            continue;
        }

        const value = fileData[`${key}2`];
        delete fileData[`${key}2`];

        const keepsSetting = key in defaultData && fileData[key] === undefined;

        if (keepsSetting && value !== null && value !== VMB1_DEFAULTS[key]) {
            fileData[key] = value;
            moved.push(`${key}2 to ${key}`);
        } else {
            removed.push(`${key}2`);
        }
    }

    const changes = [...moved.map(change => `moved ${change}`)];

    if (removed.length > 0) {
        changes.push(`removed ${removed.join(', ')}`);
    }

    return changes.length > 0 ? [`Updated ${CONFIG_FILE} from vmb 1: ${changes.join('; ')}`] : [];
}

// Reads and parses json data from file, writes default data to it if shouldReset is true
async function _readData(filepath, shouldReset) {
    // Reset config file if it exists
    if (shouldReset && (await pfs.accessibleFile(filepath))) {
        try {
            print.log(`Deleting ${path.basename(filepath)}`);
            await pfs.unlink(filepath);
        } catch (error) {
            error.message += `\nCouldn't delete ${values.filename}`;
            throw error;
        }
    }

    // Create default config if it doesn't exist
    if (!(await pfs.accessibleFile(filepath))) {
        try {
            print.log(`Creating default ${path.basename(filepath)}`);
            await pfs.writeFile(filepath, JSON.stringify(defaultData, null, '\t'));
        } catch (error) {
            error.message += `\nCouldn't create ${values.filename}`;
            throw error;
        }
    }

    // Read and parse config file
    let fileData;
    try {
        fileData = JSON.parse(await pfs.readFile(filepath, 'utf8'));
    } catch (error) {
        error.message += `\nCouldn't read ${values.filename}`;
        throw error;
    }

    const migrated = migrateVmb1Data(fileData);

    if (migrated.length > 0) {
        try {
            await pfs.writeFile(filepath, JSON.stringify(fileData, null, '\t'));
        } catch (error) {
            error.message += `\nCouldn't update ${values.filename}`;
            throw error;
        }

        migrated.forEach(line => print.log(line));
    }

    return fileData;
}

// Gets absolute mods dir and temp dir from cl/config data
async function _getModsDir(modsDir, tempDir) {
    modsDir = modsDir ? path.fix(modsDir) : '';
    tempDir = tempDir ? path.fix(tempDir) : '';

    // Set tempDir to modsDir/defaultTempDir if unspecified
    const unspecifiedTempDir = !tempDir;
    if (unspecifiedTempDir) {
        tempDir = path.combine(modsDir, defaultTempDir);
    }

    // Get mods dir from cl
    const newModsDir = cl.get('folder') || '';

    if (newModsDir) {
        modsDir = path.fix(String(newModsDir));

        // Set tempDir to modsDir/defaultTempDir if unspecified
        if (unspecifiedTempDir) {
            tempDir = path.combine(modsDir, defaultTempDir);
        }
    }

    if (!modsDir) {
        throw new Error(`Mods folder unspecified. Use "." to point to current folder.`);
    }

    modsDir = path.absolutify(modsDir);
    tempDir = path.absolutify(tempDir);

    print.log(`Using mods folder "${modsDir}"`);
    print.log(`Using temp folder "${tempDir}"`);

    if (!(await pfs.accessibleDir(modsDir))) {
        throw new Error(`Mods folder "${modsDir}" doesn't exist`);
    }

    return { modsDir, tempDir };
}

// Validates source_dirs and makes the paths absolute
function _getSourceDirs(sourceDirs) {
    return sourceDirs.map(dir => {
        if (typeof dir !== 'string' || !dir) {
            throw new Error(
                `Invalid value in ${values.filename}: each entry of "source_dirs" must be a folder's path.`
            );
        }

        return path.absolutify(path.fix(dir));
    });
}

// Gets absolute template path from cl/config data
async function _getTemplateDir(templateDir) {
    // Overwrite template dir with value from cl params
    const templateClDir = cl.get('template') || '';
    if (templateClDir) {
        templateDir = path.fix(String(templateClDir));
    }

    // If template path is absolute, no need to search for it
    if (path.isAbsolute(templateDir)) {
        return path.fix(templateDir);
    }

    const homedir = path.fix(os.homedir());
    const templateCwdPath = path.combine(process.cwd(), templateDir);
    const templateHomePath = homedir && path.combine(homedir, templateDir);
    const templateExePath = path.combine(values.exeDir, templateDir);
    const templateModsDir = path.combine(values.modsDir, templateDir);
    const templateModsDirAccessible = await pfs.accessibleDir(templateModsDir);
    const clModsDir = cl.get('folder') || '';

    if (clModsDir && templateModsDirAccessible) {
        // Use template from modsDir set via cl param
        return templateModsDir;
    } else if (await pfs.accessibleDir(templateCwdPath)) {
        // Use template from current working directory
        return templateCwdPath;
    } else if (!clModsDir && templateModsDirAccessible) {
        // Use template from modsDir set via .vmbrc
        return templateModsDir;
    } else if (templateHomePath && (await pfs.accessibleDir(templateHomePath))) {
        // Use template from %userprofile%
        return templateHomePath;
    } else {
        // Use template from the folder with exe
        return templateExePath;
    }
}
