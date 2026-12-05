import fs from 'node:fs';

import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

import * as modTools from './mod_tools.js';
import * as modConfig from './mod_config.js';

// Lets mods use game resources from the Modding Tools Content and the folders in source_dirs.
//
// vmb resolve scans the mod's files for resource paths like "units/props/barrel_01", finds them in the source
// folders, scans those in turn, and writes the result to sources.txt. We can't use the compiler's
// dependency_database.db for this: it lists what the game loads, not what the compiler reads (texture categories,
// shader nodes, units that use another unit's mesh, etc).
//
// vmb build copies the mod and everything in sources.txt to a staging folder and compiles that. The compiler builds
// everything in its source folder, so we can't point it at the whole Content. Mods without sources.txt build from
// their own folder.

const LIST_FILE = 'sources.txt';

// The compiler only reads top-level files from its source folder, and game units' flow won't compile without these
const TOP_LEVEL_FILES = ['global.script_flow_nodes'];

// Game code and packages, not resources. Without this, a mod's requires of game scripts would pull them into its bundle.
const SKIPPED_EXTENSIONS = ['.lua', '.package'];

// Not scanned for references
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

// A quoted resource path, e.g. "units/props/barrel_01"
const REFERENCE_PATTERN = /"([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)+)"/g;

let roots = null;

// The Content first, then source_dirs
async function _getRoots() {
    roots ??= [await modTools.getContentDir(), ...config.get('sourceDirs')];
    return roots;
}

export function hasList(modDir) {
    return fs.existsSync(path.combine(modDir, LIST_FILE));
}

// Returns null if the mod has no sources.txt
export function listedCount(modDir) {
    if (!hasList(modDir)) {
        return null;
    }

    return fs
        .readFileSync(path.combine(modDir, LIST_FILE), 'utf8')
        .split(/\r?\n/)
        .filter(line => line).length;
}

// Writes sources.txt, but only if it changed, so vmb watch doesn't see a change that isn't there.
// skippedDirs: absolute paths of mod folders that aren't compiled, like the bundle folder.
// sourceRoots defaults to the Content and source_dirs.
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

// "resolve": { "ignore": [...], "include": [...] } in config.json.
// ignore: files to skip, along with everything they reference. For resources the mod loads from game packages.
// include: files to add even though nothing references them, like a path the mod's Lua builds at runtime.
// Patterns are resource paths with an optional extension. * matches within a name, ** matches any number of
// folders. ignore beats include.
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

function _patternRegExp(pattern) {
    const parts = pattern.split('**').map(part => part.split('*').map(_escapeRegExp).join('[^/]*'));
    return new RegExp(`^${parts.join('.*')}$`);
}

function _escapeRegExp(text) {
    return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

// Matches with or without the extension
function _matches(regExp, relative) {
    const withoutExtension = relative.slice(0, relative.length - path.extname(relative).length);
    return regExp.test(relative) || regExp.test(withoutExtension);
}

function _includedFiles(patterns, sourceRoots, listings) {
    const files = [];

    for (const pattern of patterns) {
        if (!pattern.includes('*')) {
            files.push(..._filesFor(pattern, sourceRoots, listings));
            continue;
        }

        // Only search below the part before the first wildcard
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

// Syncs stagingDir with the mod's files plus everything in sources.txt.
// sourceRoots defaults to the Content and source_dirs.
export async function stage(modDir, stagingDir, skippedDirs, sourceRoots) {
    sourceRoots ??= await _getRoots();

    // relative path -> source file. The mod's files come last, so they win over game files with the same path.
    const needed = new Map([
        ..._filesListed(path.combine(modDir, LIST_FILE), sourceRoots),
        ..._modFiles(modDir, skippedDirs).map(file => [_relative(modDir, file), file])
    ]);

    _copyNeeded(needed, stagingDir);
    _removeUnneeded(needed, stagingDir);
}

function _modFiles(modDir, skippedDirs) {
    const listFile = path.combine(modDir, LIST_FILE);
    return _allFilesIn(
        modDir,
        skippedDirs.map(dir => path.fix(dir))
    ).filter(file => file !== listFile);
}

// Follows references recursively. Returns a map of relative path -> source file.
// Skips the mod's own files, which the Content can reach through the levels junction, and game files the mod has
// its own copy of.
function _filesUsed(modFiles, sourceRoots, listings, modDir, settings) {
    const used = new Map();
    const queue = modFiles.filter(_isText);
    const modRealDir = _realPath(modDir);
    const realDirs = new Map();

    const use = source => {
        if (
            used.has(source.relative) ||
            settings.isIgnored(source.relative) ||
            _isInside(_realDir(source.file, realDirs), modRealDir) ||
            fs.existsSync(path.combine(modDir, source.relative))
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

// Reads sources.txt into a map of relative path -> source file. The first source folder that has the file wins.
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

// Lower case for comparing Windows paths
function _realPath(pth) {
    return path.fix(fs.realpathSync(pth)).toLowerCase();
}

// Cached per folder
function _realDir(file, realDirs) {
    const dir = path.dirname(file);

    if (!realDirs.has(dir)) {
        realDirs.set(dir, _realPath(dir));
    }

    return realDirs.get(dir);
}

function _isInside(realPath, realDir) {
    return realPath === realDir || realPath.startsWith(realDir + '/');
}

// With forward slashes
function _relative(dir, file) {
    return path.relative(dir, file).split(path.sep).join('/');
}

function _isSkipped(file) {
    return SKIPPED_EXTENSIONS.includes(path.extname(file).toLowerCase());
}

function _referencesIn(file) {
    let text;

    try {
        text = fs.readFileSync(file, 'latin1');
    } catch {
        return [];
    }

    return new Set(Array.from(text.matchAll(REFERENCE_PATTERN), match => match[1]));
}

// Returns every file with the resource's name, whatever the extension: a unit's .unit, .bsi and .physics, a texture's
// .texture and .dds, etc. The first source folder that has a file wins.
function _filesFor(reference, sourceRoots, listings) {
    const relativeDir = path.dirname(reference);
    const wantedName = path.basename(reference);

    const files = [];
    const found = new Set();

    for (const root of sourceRoots) {
        const sourceDir = path.combine(root, relativeDir);

        for (const fileName of _listing(sourceDir, listings)) {
            const stem = path.basename(fileName, path.extname(fileName));

            // The reference may or may not have an extension
            const named = stem === wantedName || fileName === wantedName;

            if (named && !found.has(fileName) && !_isSkipped(fileName)) {
                found.add(fileName);
                files.push({ relative: path.combine(relativeDir, fileName), file: path.combine(sourceDir, fileName) });
            }
        }
    }

    return files;
}

// Cached file names in a folder
function _listing(dir, listings) {
    if (!listings.has(dir)) {
        let fileNames = [];

        try {
            fileNames = _entries(dir)
                .filter(entry => entry.isFile)
                .map(entry => entry.name);
        } catch {
            // Folder doesn't exist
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

    // Always scan levels, however big, since they reference everything placed in them
    if (extension === '.level') {
        return true;
    }

    try {
        return fs.statSync(file).size <= MAX_TEXT_FILE_SIZE;
    } catch {
        return false;
    }
}

// Copies new and changed files and keeps their mtime, so the compiler only recompiles what changed
function _copyNeeded(needed, stagingDir) {
    for (const [relative, source] of needed) {
        const staged = path.combine(stagingDir, relative);
        const sourceStats = fs.statSync(source);

        if (fs.existsSync(staged)) {
            const stagedStats = fs.statSync(staged);

            // Compare whole seconds, since utimes can round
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

// The compiler still sees empty folders. An empty core folder would shadow the SDK's.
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

// Uses stat rather than lstat so junctions count as folders
function _entries(dir) {
    return fs.readdirSync(dir).map(name => {
        const stats = fs.statSync(path.combine(dir, name));
        return { name, isDirectory: stats.isDirectory(), isFile: stats.isFile() };
    });
}

function _allFilesIn(dir, skippedDirs) {
    return _entries(dir).flatMap(entry => {
        const file = path.combine(dir, entry.name);

        if (!entry.isDirectory) {
            return [file];
        }

        return skippedDirs.includes(file) ? [] : _allFilesIn(file, skippedDirs);
    });
}
