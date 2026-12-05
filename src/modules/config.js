import os from 'node:os';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';

import * as cl from './cl.js';

const defaultTempDir = '.temp';

// Data that's written to default .vmbrc
// Also used as a fallback for missing values
const defaultData = {
    mods_dir: 'mods',
    temp_dir: '',

    game_id: '552500',

    tools_id: '866060',

    fallback_tools_dir: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools/',

    // The Modding Tools Content, the game's source content that the level editor works in
    content_id: '2448250',

    fallback_content_dir: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools Content/',

    fallback_steamapps_dir: 'C:/Program Files (x86)/Steam/steamapps/',

    use_fallback: false,

    copy_source_code: false,

    template_dir: '.template-vmf',

    template_preview_image: 'item_preview.png',

    template_core_files: [
        'core/**'
    ],

    include_dot_files: false,

    ignored_dirs: [],

    ignored_dirs_per_mod: [],

    // Folders mods can take resources from besides the Modding Tools Content, for vmb resolve:
    // the folders that resource paths start from, like the Content's "content" folder
    source_dirs: [],

    // What vmb watch does when a mod changes: sync, resolve, build, refresh. They always run in that order.
    watch_actions: ['sync', 'resolve', 'build', 'refresh'],

    ignore_build_errors: false
};

// Data from external file/object that's been merged with defaultData
let data = {};

// Actual config values
const values = {
    dir: undefined,     // Folder with config file
    filename: '.vmbrc', // Name of config file
    exeDir: undefined,  // Folder with vmb executable

    modsDir: undefined,    // Folder with mods
    tempDir: undefined,    // Folder for temp files created by stingray.exe
    gameId: undefined,     // Steam app id of Vermintide 2
    toolsId: undefined,    // Steam app id of Vermintide 2 SDK

    fallbackToolsDir: undefined,     // Fallback Vermintide SDK folder
    contentId: undefined,            // Steam app id of the Modding Tools Content
    fallbackContentDir: undefined,   // Fallback Modding Tools Content folder
    fallbackSteamAppsDir: undefined, // Fallback steamapps folder
    includeDotFiles: undefined,      // Whether to ignore files & folders starting with .
    ignoredDirs: undefined,          // Folders that are ignored when scanning for mods
    ignoredDirsPerMod: undefined,    // Folders that are ignored when watching a mod or copying its sourse code
    sourceDirs: undefined,           // Folders mods can take resources from besides the Modding Tools Content
    watchActions: undefined,         // What vmb watch does when a mod changes

    templateDir: undefined,  // Folder with template for creating new mods
    itemPreview: undefined,  // Name of item preview image file

    // These will be replaced in the template
    templateName: '%%name',
    templateTitle: '%%title',
    templateDescription: '%%description',

    // Files in template
    coreSrc: undefined,  // Blob of files to copy without changes
    modSrc: undefined,   // Blob of files to copy and replace

    defaultBundleDir: 'bundleV2',     // Default folder in which the built bundle is gonna be stored
    bundleExtension: '.mod_bundle', // Extension of built bundle file
    modFileExtension: '.mod',       // Extension of .mod file
    streamFileExtension: '.stream', // Extension of .stream file

    ignoreBuildErrors: undefined, // Determines whether stingray.exe exit code should be ignored
    useFallback: undefined,       // Determines whether config paths should be used instead of looking them up
    copySource: undefined,        // Should source be copied when building mods

    // Paths to mod tools relative to the mod tools folder
    uploaderDir: 'ugc_uploader/',
    uploaderExe: 'ugc_tool.exe',
    uploaderGameConfig: 'steam_appid.txt',
    stingrayDir: 'sdk/engine/win64/dev/',
    stingrayExe: 'stingray_win64_dev_x64.exe'
};

// Returns key value, throws if it's undefined
export function get(key) {

    if (values[key] === undefined) {
        throw new Error(`Config key "${key}" is undefined`);
    }

    return values[key];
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
    const filename = optionalData ? optionalData.toString() : values.filename;

    const execDir = path.fix(path.dirname(process.execPath));
    const cwd = path.fix(process.cwd());

    // Set exe location as current working directory if --cwd flag is set
    const exeDir = cl.get('cwd') ? cwd : execDir;

    // Set directory with .vmbrc
    const dir = await _getConfigDir(filename, cwd, exeDir);

    console.log(`Using ${filename} in "${dir}"`);

    // Save values
    values.dir = dir;
    values.filename = filename;
    values.exeDir = exeDir;

    // Read data from file or object
    const shouldReset = cl.get('reset');
    data = optionalData || await _readData(path.combine(dir, filename), shouldReset);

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

    values.includeDotFiles = cl.get('dot', 'include-dot-files') ?? data.include_dot_files;

    // Other config params
    values.fallbackToolsDir = path.absolutify(data.fallback_tools_dir);
    values.fallbackSteamAppsDir = path.absolutify(data.fallback_steamapps_dir);
    values.contentId = data.content_id;
    values.fallbackContentDir = path.absolutify(data.fallback_content_dir);
    values.ignoredDirs = data.ignored_dirs;
    values.ignoredDirsPerMod = data.ignored_dirs_per_mod;
    values.sourceDirs = _getSourceDirs(data.source_dirs);
    values.watchActions = data.watch_actions;

    values.templateDir = await _getTemplateDir(data.template_dir);
    values.itemPreview = data.template_preview_image;

    // Files in template
    const { coreSrc, modSrc } = _getTemplateSrc(data.template_core_files, values.templateDir);
    values.coreSrc = coreSrc;
    values.modSrc = modSrc;

    values.ignoreBuildErrors = data.ignore_build_errors;
    values.useFallback = cl.get('use-fallback') ?? data.use_fallback;
    values.copySource = cl.get('source', 'copy-source-code') ?? data.copy_source_code;
}

// Returns a shallow copy of data
export function getData() {
    return { ...data };
}

// Sets local config data based on cl args
export function setData() {

    for (const key of Object.keys(defaultData)) {

        let value = cl.get(key);

        if (value === undefined) {
            continue;
        }

        const defaultValue = defaultData[key];

        if (value === 'null') {
            value = defaultValue;
        }
        else if (typeof defaultValue === 'string') {
            value = String(value);
        }
        else if (typeof defaultValue === 'number') {
            value = Number(value);
        }
        else if (typeof defaultValue === 'boolean') {
            value = value === 'false' ? false : Boolean(value);
        }
        else {
            print.error(`Cannot set key "${key}" because it is an object. Modify ${values.filename} directly.`);
            continue;
        }

        console.log(`Set "${key}" to "${value}"`);
        data[key] = value;
    }
}

// Wrties data to file if it wasn't taken from an object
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

    let clModsDir = cl.get('f', 'folder') || '';
    if (clModsDir) {
        clModsDir = path.absolutify(String(clModsDir));
        rcClModsDirPath = path.combine(clModsDir, filename);
    }

    if (rcClPath) {
        // Use .vmbrc folder from cl params
        return path.absolutify(String(rcClPath));
    }
    else if (rcClModsDirPath && await pfs.accessibleFile(rcClModsDirPath)) {
        // Use .vmbrc from modsDir set via cl param
        return clModsDir;
    }
    else if (await pfs.accessibleFile(rcCwdPath)) {
        // Use .vmbrc from current working directory
        return cwd;
    }
    else if (rcHomePath && await pfs.accessibleFile(rcHomePath)) {
        // Use .vmbrc from %userprofile%
        return homedir;
    }
    else {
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
                `Invalid value in ${values.filename}: ` +
                `"${key}" must be of type array, was ${typeof value} instead.`
            );
        }

        if (typeof value !== typeof defaultValue) {
            throw new Error(
                `Invalid value in ${values.filename}: ` +
                `"${key}" must be of type ${typeof defaultValue}, was ${typeof value} instead.`
            );
        }
    }
}

// Reads and parses json data from file, writes default data to it if shouldReset is true
async function _readData(filepath, shouldReset) {

    // Reset config file if it exists
    if (shouldReset && await pfs.accessibleFile(filepath)) {

        try {
            console.log(`Deleting ${path.basename(filepath)}`);
            await pfs.unlink(filepath);
        }
        catch (error) {
            error.message += `\nCouldn't delete ${values.filename}`;
            throw error;
        }
    }

    // Create default config if it doesn't exist
    if (!await pfs.accessibleFile(filepath)) {

        try {
            console.log(`Creating default ${path.basename(filepath)}`);
            await pfs.writeFile(filepath, JSON.stringify(defaultData, null, '\t'));
        }
        catch (error) {
            error.message += `\nCouldn't create ${values.filename}`;
            throw error;
        }
    }

    // Read and parse config file
    try {
        return JSON.parse(await pfs.readFile(filepath, 'utf8'));
    }
    catch (error) {
        error.message += `\nCouldn't read ${values.filename}`;
        throw error;
    }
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
    const newModsDir = cl.get('f', 'folder') || '';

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

    console.log(`Using mods folder "${modsDir}"`);
    console.log(`Using temp folder "${tempDir}"`);

    if (!await pfs.accessibleDir(modsDir)) {
        throw new Error(`Mods folder "${modsDir}" doesn't exist`);
    }

    return { modsDir, tempDir };
}

// Checks the extra source folders and makes their paths absolute
function _getSourceDirs(sourceDirs) {

    return sourceDirs.map(dir => {

        if (typeof dir !== 'string' || !dir) {
            throw new Error(`Invalid value in ${values.filename}: each entry of "source_dirs" must be a folder's path.`);
        }

        return path.absolutify(path.fix(dir));
    });
}

// Gets absolute template path from cl/config data
async function _getTemplateDir(templateDir) {

    // Owerwrite template dir with value from cl params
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
    const clModsDir = cl.get('f', 'folder') || '';

    if (clModsDir && templateModsDirAccessible) {
        // Use template from modsDir set via cl param
        return templateModsDir;
    }
    else if (await pfs.accessibleDir(templateCwdPath)) {
        // Use template from current working directory
        return templateCwdPath;
    }
    else if (!clModsDir && templateModsDirAccessible) {
        // Use template from modsDir set via .vmbrc
        return templateModsDir;
    }
    else if (templateHomePath && await pfs.accessibleDir(templateHomePath)) {
        // Use template from %userprofile%
        return templateHomePath;
    }
    else {
        // Use template from the folder with exe
        return templateExePath;
    }
}

function _getTemplateSrc(configCoreSrc, templateDir) {

    // Static files from config
    const coreSrc = [
        path.combine(templateDir, values.itemPreview),
        ...configCoreSrc.map(src => path.combine(templateDir, src))
    ];

    // Folders with mod specific files, without the core files, which aren't altered
    const modSrc = [
        templateDir + '/**',
        ...coreSrc.map(src => '!' + src)
    ];

    return { coreSrc, modSrc };
}
