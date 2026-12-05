const fs = require('fs');

const path = require('../lib/path');

const config = require('../modules/config');

const modTools = require('./mod_tools');
const modConfig = require('./mod_config');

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
    '.dds', '.png', '.jpg', '.tga', '.wav', '.ogg', '.wem', '.bnk', '.ivf', '.navdata', '.tome',
    '.umbrascene', '.mod_bundle', '.dmp', '.bsiz', '.ttf', '.otf'
];
const MAX_TEXT_FILE_SIZE = 8 * 1024 * 1024;

// A resource path in quotes, as text resources write them: "units/props/barrel_01"
const REFERENCE_PATTERN = /"([A-Za-z0-9_\-]+(?:\/[A-Za-z0-9_.\-]+)+)"/g;

// The source folders, once found
let _roots = null;

// The folders mods take sources from: the Modding Tools Content, then the folders in source_dirs
async function _getRoots() {

    if (!_roots) {
        _roots = [await modTools.getContentDir()].concat(config.get('sourceDirs'));
    }

    return _roots;
}

// Whether the mod has a list of the files it uses from the source folders
function hasList(modDir) {
    return fs.existsSync(path.combine(modDir, LIST_FILE));
}

// Finds the files the mod in modDir uses from the source folders and writes them to its list, if the list changed:
// vmb watch would see an unchanged list written as a change of the mod.
// Returns the list's path, how many files it has, and whether it changed.
// skippedDirs are the absolute paths of the mod's folders that are not compiled, such as its bundle folders.
// roots are the source folders, the Content and source_dirs by default.
async function resolve(modDir, skippedDirs, roots) {
    roots = roots || await _getRoots();
    let settings = _resolveSettings(modDir);

    let topLevelFiles = TOP_LEVEL_FILES.filter(name => roots.some(root => fs.existsSync(path.combine(root, name))));
    let used = _filesUsed(_modFiles(modDir, skippedDirs), roots, new Map(), modDir, settings);

    let lines = topLevelFiles.concat(Array.from(used.keys()).sort());
    let listFile = path.combine(modDir, LIST_FILE);
    let text = lines.join('\n') + '\n';
    let changed = !fs.existsSync(listFile) || fs.readFileSync(listFile, 'utf8') !== text;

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
    let resolveSettings = modConfig.read(modDir).resolve;
    let settings = {};

    for (let name of ['ignore', 'include']) {
        let patterns = resolveSettings[name] || [];

        if (!Array.isArray(patterns) || patterns.some(pattern => typeof pattern !== 'string' || !pattern)) {
            throw new Error(`"resolve.${name}" in "${modConfig.filePath(modDir)}" must be a list of resource paths`);
        }

        settings[name] = patterns;
    }

    let ignorePatterns = settings.ignore.map(_patternRegExp);
    settings.isIgnored = relative => ignorePatterns.some(pattern => _matches(pattern, relative));

    return settings;
}

// A pattern as a regular expression for a whole path: * is any part of one name, ** any number of folders
function _patternRegExp(pattern) {
    let parts = pattern.split('**').map(part => part.split('*').map(_escapeRegExp).join('[^/]*'));
    return new RegExp('^' + parts.join('.*') + '$');
}

function _escapeRegExp(text) {
    return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

// Whether a file's path matches a pattern, with or without its extension
function _matches(regExp, relative) {
    let withoutExtension = relative.slice(0, relative.length - path.extname(relative).length);
    return regExp.test(relative) || regExp.test(withoutExtension);
}

// The files in the source folders that the include patterns name, as _filesFor returns them
function _includedFiles(patterns, roots, listings) {
    let files = [];

    for (let pattern of patterns) {

        // A pattern without wildcards is a resource path, as a reference is
        if (!pattern.includes('*')) {
            files.push(..._filesFor(pattern, roots, listings));
            continue;
        }

        // The folders before the first wildcard are searched
        let fixedDirs = pattern.slice(0, pattern.indexOf('*')).split('/').slice(0, -1).join('/');
        let regExp = _patternRegExp(pattern);
        let found = new Set();

        for (let root of roots) {
            let searchDir = path.combine(root, fixedDirs);

            if (!fs.existsSync(searchDir)) {
                continue;
            }

            for (let file of _allFilesIn(searchDir, [])) {
                let relative = _relative(root, file);

                if (_matches(regExp, relative) && !found.has(relative) &&
                    !SKIPPED_EXTENSIONS.includes(path.extname(file).toLowerCase())) {
                    found.add(relative);
                    files.push({ relative, file });
                }
            }
        }
    }

    return files;
}

// Copies the mod in modDir and the files in its list into stagingDir, and removes staged files it no longer uses
async function stage(modDir, stagingDir, skippedDirs) {
    let roots = await _getRoots();
    let needed = new Map(); // staged relative path -> source file

    for (let file of _modFiles(modDir, skippedDirs)) {
        needed.set(_relative(modDir, file), file);
    }

    for (let [relative, file] of _filesListed(path.combine(modDir, LIST_FILE), roots)) {
        needed.set(relative, file);
    }

    _copyNeeded(needed, stagingDir);
    _removeUnneeded(needed, stagingDir);
}

// The mod's files, without its list and the skipped folders
function _modFiles(modDir, skippedDirs) {
    let listFile = path.combine(modDir, LIST_FILE);
    return _allFilesIn(modDir, skippedDirs.map(dir => path.fix(dir))).filter(file => file !== listFile);
}

// The files the mod's files refer to in the source folders, the files those refer to, and so on: relative path -> source file.
// Files that are the mod's own are left out: the build takes them from the mod's folder. A source folder can reach them
// through a link, as the Content does through the junction vmb add level makes to the mod's levels.
function _filesUsed(modFiles, roots, listings, modDir, settings) {
    let used = new Map();
    let queue = modFiles.filter(_isText);
    let modRealDir = _realPath(modDir);
    let realDirs = new Map();

    let use = source => {
        if (used.has(source.relative) || settings.isIgnored(source.relative) ||
            _isInside(_realDir(source.file, realDirs), modRealDir)) {
            return;
        }

        used.set(source.relative, source.file);

        if (_isText(source.file)) {
            queue.push(source.file);
        }
    };

    _includedFiles(settings.include, roots, listings).forEach(use);

    while (queue.length > 0) {
        let file = queue.pop();

        for (let reference of _referencesIn(file)) {
            _filesFor(reference, roots, listings).forEach(use);
        }
    }

    return used;
}

// The files in the mod's list, from the first source folder that has each: relative path -> source file
function _filesListed(listFile, roots) {
    let listed = new Map();

    for (let relative of fs.readFileSync(listFile, 'utf8').split(/\r?\n/)) {
        if (!relative) {
            continue;
        }

        let root = roots.find(root => fs.existsSync(path.combine(root, relative)));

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
    let dir = path.dirname(file);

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

// The resource paths a text file refers to
function _referencesIn(file) {
    let text;

    try {
        text = fs.readFileSync(file, 'latin1');
    }
    catch (error) {
        return [];
    }

    let references = new Set();
    let match;
    REFERENCE_PATTERN.lastIndex = 0;

    while ((match = REFERENCE_PATTERN.exec(text)) !== null) {
        references.add(match[1]);
    }

    return references;
}

// The files a resource path names in the source folders: every file in its folder with that name,
// whatever the extension, as a unit's .unit, .bsi and .physics or a texture's .texture and .dds.
// A file in more than one source folder is taken from the first.
function _filesFor(reference, roots, listings) {
    let relativeDir = path.dirname(reference);
    let wantedName = path.basename(reference);

    let files = [];
    let found = new Set();

    for (let root of roots) {
        let sourceDir = path.combine(root, relativeDir);

        for (let fileName of _listing(sourceDir, listings)) {
            let stem = path.basename(fileName, path.extname(fileName));

            // A reference names a resource without its extension, or one file with it
            let named = stem === wantedName || fileName === wantedName;

            if (named && !found.has(fileName) && !SKIPPED_EXTENSIONS.includes(path.extname(fileName).toLowerCase())) {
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
            for (let entry of _entries(dir)) {
                if (entry.isFile) {
                    fileNames.push(entry.name);
                }
            }
        }
        catch (error) {
            // A reference to a folder that doesn't exist names no files
        }

        listings.set(dir, fileNames);
    }

    return listings.get(dir);
}

function _isText(file) {

    let extension = path.extname(file).toLowerCase();

    if (BINARY_EXTENSIONS.includes(extension)) {
        return false;
    }

    // A level names every unit, material and effect it places, however big it is
    if (extension === '.level') {
        return true;
    }

    try {
        return fs.statSync(file).size <= MAX_TEXT_FILE_SIZE;
    }
    catch (error) {
        return false;
    }
}

// Copies each needed file that is missing or changed, with its modification time,
// so that the compiler only recompiles what changed
function _copyNeeded(needed, stagingDir) {

    for (let [relative, source] of needed) {
        let staged = path.combine(stagingDir, relative);
        let sourceStats = fs.statSync(source);

        if (fs.existsSync(staged)) {
            let stagedStats = fs.statSync(staged);

            // Times are compared in whole seconds, since setting a file's time can round it
            let sameTime = Math.floor(stagedStats.mtimeMs / 1000) === Math.floor(sourceStats.mtimeMs / 1000);

            if (stagedStats.size === sourceStats.size && sameTime) {
                continue;
            }
        }

        _makeDir(path.dirname(staged));
        fs.copyFileSync(source, staged);
        fs.utimesSync(staged, sourceStats.atime, sourceStats.mtime);
    }
}

// Deletes staged files the mod no longer uses
function _removeUnneeded(needed, stagingDir) {

    if (!fs.existsSync(stagingDir)) {
        return;
    }

    for (let file of _allFilesIn(stagingDir, [])) {
        if (!needed.has(_relative(stagingDir, file))) {
            fs.unlinkSync(file);
        }
    }

    _removeEmptyDirs(stagingDir);
}

// Deletes the empty folders inside dir. A folder left from a removed file still counts as a source folder to the
// compiler: an empty core folder takes the place of the SDK's.
function _removeEmptyDirs(dir) {

    for (let entry of _entries(dir)) {
        if (!entry.isDirectory) {
            continue;
        }

        let subDir = path.combine(dir, entry.name);
        _removeEmptyDirs(subDir);

        if (fs.readdirSync(subDir).length === 0) {
            fs.rmdirSync(subDir);
        }
    }
}

// All files in a folder and its subfolders, except in skippedDirs
// A folder's entries: their names, and whether each is a folder or a file. The packaged vmb.exe ignores readdirSync's
// withFileTypes and returns names only, so each entry is looked up.
function _entries(dir) {
    return fs.readdirSync(dir).map(name => {
        let stats = fs.statSync(path.combine(dir, name));
        return { name, isDirectory: stats.isDirectory(), isFile: stats.isFile() };
    });
}

function _allFilesIn(dir, skippedDirs) {
    let files = [];

    for (let entry of _entries(dir)) {
        let file = path.combine(dir, entry.name);

        if (entry.isDirectory) {
            if (!skippedDirs.includes(file)) {
                files.push(..._allFilesIn(file, skippedDirs));
            }
        }
        else {
            files.push(file);
        }
    }

    return files;
}

function _makeDir(dir) {

    if (fs.existsSync(dir)) {
        return;
    }

    _makeDir(path.dirname(dir));
    fs.mkdirSync(dir);
}

module.exports = { hasList, resolve, stage };
