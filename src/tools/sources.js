import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

import * as modTools from './mod_tools.js';
import * as modConfig from './mod_config.js';

// Lets a mod use the game's resources from the Modding Tools Content, and from any other folders in source_dirs.
//
// vmb resolve finds the files the mod uses there: the ones its files refer to, the ones those refer to, and so on,
// read from the files' text as the compiler reads them. A reference such as "units/props/barrel_01" is looked for under
// each of those folders. It writes them to LIST_FILE in the mod's folder, one per line.
// The compiler's dependency database (dependency_database.db) can't be used instead: it lists what the game loads,
// not what the compiler reads, such as texture categories, shader nodes, or a unit built from another unit's mesh.
//
// vmb build, for a mod with that list, copies the mod and the listed files to a staging folder in the mod's temp folder
// and compiles from there. The compiler compiles everything in its source folder, and the Content is the whole game,
// so it can't be given to the compiler as it is. A mod without the list builds from its own folder as before.

const LIST_FILE = 'sources.txt';

// Files in the top folder that are always listed when a source folder has them: the compiler only reads top-level files
// from its source folder, and the game's units' flow needs the game's flow nodes to compile
const TOP_LEVEL_FILES = ['global.script_flow_nodes'];

// Files that are never taken from the source folders: scripts and packages are the game's code and bundles, not resources.
// A mod's Lua names game scripts in its requires, and they would be compiled into its bundle.
const SKIPPED_EXTENSIONS = ['.lua', '.package'];

// Files that are never read for references: binary data, and big plain-text meshes
const BINARY_EXTENSIONS = [
    '.dds',
    '.png',
    '.jpg',
    '.tga',
    '.wav',
    '.ogg',
    '.wem',
    '.bnk',
    '.ivf',
    '.navdata',
    '.tome',
    '.umbrascene',
    '.mod_bundle',
    '.dmp',
    '.bsiz',
    '.ttf',
    '.otf'
];
const MAX_TEXT_FILE_SIZE = 8 * 1024 * 1024;

// A resource path in quotes, as text resources write them: "units/props/barrel_01"
const REFERENCE_PATTERN = /"([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)+)"/g;

// The source folders, once found
let roots = null;

// The folders mods take sources from: the Modding Tools Content, then the folders in source_dirs
async function _getRoots() {
    roots ??= [await modTools.getContentDir(), ...config.get('sourceDirs')];
    return roots;
}

// Whether the mod has a list of the files it uses from the source folders
export function hasList(modDir) {
    return fs.existsSync(path.combine(modDir, LIST_FILE));
}

// Finds the files the mod in modDir uses from the source folders and writes them to its list, if the list changed:
// vmb watch would see an unchanged list written as a change of the mod.
// Returns the list's path, how many files it has, and whether it changed.
// skippedDirs are the absolute paths of the mod's folders that are not compiled, such as its bundle folders.
// sourceRoots are the source folders, the Content and source_dirs by default.
export async function resolve(modDir, skippedDirs, sourceRoots) {
    sourceRoots ??= await _getRoots();
    const settings = _resolveSettings(modDir);

    const topLevelFiles = TOP_LEVEL_FILES.filter(name =>
        sourceRoots.some(root => fs.existsSync(path.combine(root, name)))
    );
    const used = _filesUsed(_modFiles(modDir, skippedDirs), sourceRoots, new Map(), modDir, settings);

    const lines = [...topLevelFiles, ...[...used.keys()].sort()];
    const listFile = path.combine(modDir, LIST_FILE);
    const text = lines.join('\n') + '\n';
    const changed = !fs.existsSync(listFile) || fs.readFileSync(listFile, 'utf8') !== text;

    if (changed) {
        fs.writeFileSync(listFile, text);
    }

    return { listFile, count: lines.length, changed };
}

// The mod's resolve settings in its config.json, as patterns:
//   "resolve": { "ignore": [...], "include": [...] }
// ignore: game files that aren't taken, and whose references aren't followed, such as resources the mod uses from the
// game's own packages at runtime.
// include: game files that are taken, and followed, even though none of the mod's files names them, such as a
// resource whose path the mod's Lua puts together.
// A pattern is a resource path, with or without its file's extension. * stands for any part of a folder or file name,
// and ** for any number of folders. ignore wins over include.
function _resolveSettings(modDir) {
    const resolveSettings = modConfig.read(modDir).resolve;
    const settings = {};

    for (const name of ['ignore', 'include']) {
        const patterns = resolveSettings[name] ?? [];

        if (!Array.isArray(patterns) || patterns.some(pattern => typeof pattern !== 'string' || !pattern)) {
            throw new Error(`"resolve.${name}" in "${modConfig.filePath(modDir)}" must be a list of resource paths`);
        }

        settings[name] = patterns;
    }

    const ignorePatterns = settings.ignore.map(_patternRegExp);
    settings.isIgnored = relative => ignorePatterns.some(pattern => _matches(pattern, relative));

    return settings;
}

// A pattern as a regular expression for a whole path: * is any part of one name, ** any number of folders
function _patternRegExp(pattern) {
    const parts = pattern.split('**').map(part => part.split('*').map(_escapeRegExp).join('[^/]*'));
    return new RegExp(`^${parts.join('.*')}$`);
}

function _escapeRegExp(text) {
    return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

// Whether a file's path matches a pattern, with or without its extension
function _matches(regExp, relative) {
    const withoutExtension = relative.slice(0, relative.length - path.extname(relative).length);
    return regExp.test(relative) || regExp.test(withoutExtension);
}

// The files in the source folders that the include patterns name, as _filesFor returns them
function _includedFiles(patterns, sourceRoots, listings) {
    const files = [];

    for (const pattern of patterns) {
        // A pattern without wildcards is a resource path, as a reference is
        if (!pattern.includes('*')) {
            files.push(..._filesFor(pattern, sourceRoots, listings));
            continue;
        }

        // The folders before the first wildcard are searched
        const fixedDirs = pattern.slice(0, pattern.indexOf('*')).split('/').slice(0, -1).join('/');
        const regExp = _patternRegExp(pattern);
        const found = new Set();

        for (const root of sourceRoots) {
            const searchDir = path.combine(root, fixedDirs);

            if (!fs.existsSync(searchDir)) {
                continue;
            }

            for (const file of _allFilesIn(searchDir, [])) {
                const relative = _relative(root, file);

                if (_matches(regExp, relative) && !found.has(relative) && !_isSkipped(file)) {
                    found.add(relative);
                    files.push({ relative, file });
                }
            }
        }
    }

    return files;
}

// Copies the mod in modDir and the files in its list into stagingDir, and removes staged files it no longer uses
export async function stage(modDir, stagingDir, skippedDirs) {
    const sourceRoots = await _getRoots();

    // Staged relative path -> source file
    const needed = new Map([
        ..._modFiles(modDir, skippedDirs).map(file => [_relative(modDir, file), file]),
        ..._filesListed(path.combine(modDir, LIST_FILE), sourceRoots)
    ]);

    _copyNeeded(needed, stagingDir);
    _removeUnneeded(needed, stagingDir);
}

// The mod's files, without its list and the skipped folders
function _modFiles(modDir, skippedDirs) {
    const listFile = path.combine(modDir, LIST_FILE);
    return _allFilesIn(
        modDir,
        skippedDirs.map(dir => path.fix(dir))
    ).filter(file => file !== listFile);
}

// The files the mod's files refer to in the source folders, the files those refer to, and so on: relative path -> source file.
// Files that are the mod's own are left out: the build takes them from the mod's folder. A source folder can reach them
// through a link, as the Content does through the junction vmb add level makes to the mod's levels.
function _filesUsed(modFiles, sourceRoots, listings, modDir, settings) {
    const used = new Map();
    const queue = modFiles.filter(_isText);
    const modRealDir = _realPath(modDir);
    const realDirs = new Map();

    const use = source => {
        if (
            used.has(source.relative) ||
            settings.isIgnored(source.relative) ||
            _isInside(_realDir(source.file, realDirs), modRealDir)
        ) {
            return;
        }

        used.set(source.relative, source.file);

        if (_isText(source.file)) {
            queue.push(source.file);
        }
    };

    _includedFiles(settings.include, sourceRoots, listings).forEach(use);

    while (queue.length > 0) {
        for (const reference of _referencesIn(queue.pop())) {
            _filesFor(reference, sourceRoots, listings).forEach(use);
        }
    }

    return used;
}

// The files in the mod's list, from the first source folder that has each: relative path -> source file
function _filesListed(listFile, sourceRoots) {
    const listed = new Map();

    for (const relative of fs.readFileSync(listFile, 'utf8').split(/\r?\n/)) {
        if (!relative) {
            continue;
        }

        const root = sourceRoots.find(sourceRoot => fs.existsSync(path.combine(sourceRoot, relative)));

        if (!root) {
            throw new Error(`"${relative}" in "${listFile}" is in none of the source folders. Run vmb resolve again.`);
        }

        listed.set(relative, path.combine(root, relative));
    }

    return listed;
}

// A path with its links followed, in lower case, to compare paths on Windows
function _realPath(pth) {
    return path.fix(fs.realpathSync(pth)).toLowerCase();
}

// The real path of a file's folder, found once for each folder
function _realDir(file, realDirs) {
    const dir = path.dirname(file);

    if (!realDirs.has(dir)) {
        realDirs.set(dir, _realPath(dir));
    }

    return realDirs.get(dir);
}

// Whether a real path is dir or inside it
function _isInside(realPath, realDir) {
    return realPath === realDir || realPath.startsWith(realDir + '/');
}

// A file's path relative to dir, with forward slashes
function _relative(dir, file) {
    return path.relative(dir, file).split(path.sep).join('/');
}

// Whether a file is one of the kinds never taken from the source folders
function _isSkipped(file) {
    return SKIPPED_EXTENSIONS.includes(path.extname(file).toLowerCase());
}

// The resource paths a text file refers to
function _referencesIn(file) {
    let text;

    try {
        text = fs.readFileSync(file, 'latin1');
    } catch {
        return [];
    }

    return new Set(Array.from(text.matchAll(REFERENCE_PATTERN), match => match[1]));
}

// The files a resource path names in the source folders: every file in its folder with that name,
// whatever the extension, as a unit's .unit, .bsi and .physics or a texture's .texture and .dds.
// A file in more than one source folder is taken from the first.
function _filesFor(reference, sourceRoots, listings) {
    const relativeDir = path.dirname(reference);
    const wantedName = path.basename(reference);

    const files = [];
    const found = new Set();

    for (const root of sourceRoots) {
        const sourceDir = path.combine(root, relativeDir);

        for (const fileName of _listing(sourceDir, listings)) {
            const stem = path.basename(fileName, path.extname(fileName));

            // A reference names a resource without its extension, or one file with it
            const named = stem === wantedName || fileName === wantedName;

            if (named && !found.has(fileName) && !_isSkipped(fileName)) {
                found.add(fileName);
                files.push({ relative: path.combine(relativeDir, fileName), file: path.combine(sourceDir, fileName) });
            }
        }
    }

    return files;
}

// The file names in a folder, read once
function _listing(dir, listings) {
    if (!listings.has(dir)) {
        let fileNames = [];

        try {
            fileNames = _entries(dir)
                .filter(entry => entry.isFile)
                .map(entry => entry.name);
        } catch {
            // A reference to a folder that doesn't exist names no files
        }

        listings.set(dir, fileNames);
    }

    return listings.get(dir);
}

function _isText(file) {
    const extension = path.extname(file).toLowerCase();

    if (BINARY_EXTENSIONS.includes(extension)) {
        return false;
    }

    // A level names every unit, material and effect it places, however big it is
    if (extension === '.level') {
        return true;
    }

    try {
        return fs.statSync(file).size <= MAX_TEXT_FILE_SIZE;
    } catch {
        return false;
    }
}

// Copies each needed file that is missing or changed, with its modification time,
// so that the compiler only recompiles what changed
function _copyNeeded(needed, stagingDir) {
    for (const [relative, source] of needed) {
        const staged = path.combine(stagingDir, relative);
        const sourceStats = fs.statSync(source);

        if (fs.existsSync(staged)) {
            const stagedStats = fs.statSync(staged);

            // Times are compared in whole seconds, since setting a file's time can round it
            const sameTime = Math.floor(stagedStats.mtimeMs / 1000) === Math.floor(sourceStats.mtimeMs / 1000);

            if (stagedStats.size === sourceStats.size && sameTime) {
                continue;
            }
        }

        fs.mkdirSync(path.dirname(staged), { recursive: true });
        fs.copyFileSync(source, staged);
        fs.utimesSync(staged, sourceStats.atime, sourceStats.mtime);
    }
}

// Deletes staged files the mod no longer uses
function _removeUnneeded(needed, stagingDir) {
    if (!fs.existsSync(stagingDir)) {
        return;
    }

    for (const file of _allFilesIn(stagingDir, [])) {
        if (!needed.has(_relative(stagingDir, file))) {
            fs.unlinkSync(file);
        }
    }

    _removeEmptyDirs(stagingDir);
}

// Deletes the empty folders inside dir. A folder left from a removed file still counts as a source folder to the
// compiler: an empty core folder takes the place of the SDK's.
function _removeEmptyDirs(dir) {
    for (const entry of _entries(dir)) {
        if (!entry.isDirectory) {
            continue;
        }

        const subDir = path.combine(dir, entry.name);
        _removeEmptyDirs(subDir);

        if (fs.readdirSync(subDir).length === 0) {
            fs.rmdirSync(subDir);
        }
    }
}

// A folder's entries: their names, and whether each is a folder or a file. Each is looked up with stat, which follows
// links, so a junction in the Content counts as the folder it points to.
function _entries(dir) {
    return fs.readdirSync(dir).map(name => {
        const stats = fs.statSync(path.combine(dir, name));
        return { name, isDirectory: stats.isDirectory(), isFile: stats.isFile() };
    });
}

// All files in a folder and its subfolders, except in skippedDirs
function _allFilesIn(dir, skippedDirs) {
    return _entries(dir).flatMap(entry => {
        const file = path.combine(dir, entry.name);

        if (!entry.isDirectory) {
            return [file];
        }

        return skippedDirs.includes(file) ? [] : _allFilesIn(file, skippedDirs);
    });
}
