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
    '.bsi',
    '.bsiz',
    '.ttf',
    '.otf'
];
const MAX_TEXT_FILE_SIZE = 8 * 1024 * 1024;

// In the temp folder: what each scanned file references, see _referencesIn
const REFERENCES_CACHE = 'resolve_references.json';

// A resource path in double or single quotes, e.g. "units/props/barrel_01" or 'units/props/inn/*'
const REFERENCE_PATTERN = /(["'])([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.*-]+)+)\1/g;

// The Content first, then source_dirs
async function _getRoots() {
    return [await modTools.getContentDir(), ...config.get('sourceDirs')];
}

function _listFile(modName) {
    return path.combine(config.modDir(modName), LIST_FILE);
}

export function hasList(modName) {
    return fs.existsSync(_listFile(modName));
}

// Returns null if the mod has no sources.txt
export function listedCount(modName) {
    if (!hasList(modName)) {
        return null;
    }

    return fs
        .readFileSync(_listFile(modName), 'utf8')
        .split(/\r?\n/)
        .filter(line => line).length;
}

// Writes sources.txt, but only if it changed, so vmb watch doesn't see a change that isn't there
export async function resolve(modName) {
    const modDir = config.modDir(modName);
    const sourceRoots = await _getRoots();
    const settings = _resolveSettings(modName);

    const topLevelFiles = TOP_LEVEL_FILES.filter(name =>
        sourceRoots.some(root => fs.existsSync(path.combine(root, name)))
    );
    // The mod's ignored_dirs aren't compiled, so what they reference isn't needed
    const skippedDirs = [...(await modTools.getBundleDirs(modName)), ...modConfig.ignoredDirs(modName)];
    const cache = _loadReferencesCache();
    const used = _filesUsed(_modFiles(modDir, skippedDirs), sourceRoots, new Map(), modDir, settings, cache);
    _saveReferencesCache(cache);

    const lines = [...topLevelFiles, ...[...used.values()].map(source => source.relative).sort()];
    const listFile = _listFile(modName);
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
function _resolveSettings(modName) {
    const resolveSettings = modConfig.read(modName).resolve;
    const settings = {};

    for (const name of ['ignore', 'include']) {
        const patterns = resolveSettings[name] ?? [];

        if (!Array.isArray(patterns) || patterns.some(pattern => typeof pattern !== 'string' || !pattern)) {
            throw new Error(`"resolve.${name}" in "${modConfig.filePath(modName)}" must be a list of resource paths`);
        }

        settings[name] = patterns;
    }

    const ignorePatterns = settings.ignore.map(_patternRegExp);
    settings.isIgnored = relative => ignorePatterns.some(pattern => _matches(pattern, relative));

    return settings;
}

// Case-insensitive, like Windows paths
function _patternRegExp(pattern) {
    const parts = pattern.split('**').map(part => part.split('*').map(_escapeRegExp).join('[^/]*'));
    return new RegExp(`^${parts.join('.*')}$`, 'i');
}

function _escapeRegExp(text) {
    return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

// Matches with or without the extension
function _matches(regExp, relative) {
    const withoutExtension = relative.slice(0, relative.length - path.extname(relative).length);
    return regExp.test(relative) || regExp.test(withoutExtension);
}

// The files a resource path or pattern names in the source folders. The first source folder that has a file wins.
function _filesNamed(reference, sourceRoots, listings) {
    if (!reference.includes('*')) {
        return _filesFor(reference, sourceRoots, listings);
    }

    // Only search below the part before the first wildcard
    const fixedDirs = reference.slice(0, reference.indexOf('*')).split('/').slice(0, -1).join('/');
    const regExp = _patternRegExp(reference);
    const files = [];
    const found = new Set();

    for (const root of sourceRoots) {
        const searchDir = path.combine(root, fixedDirs);

        if (!fs.existsSync(searchDir)) {
            continue;
        }

        for (const file of _allFilesIn(searchDir, [])) {
            const relative = _relative(root, file);

            if (_matches(regExp, relative) && !found.has(relative.toLowerCase()) && !_isSkipped(file)) {
                found.add(relative.toLowerCase());
                files.push({ relative, file });
            }
        }
    }

    return files;
}

// Syncs stagingDir with the mod's files plus everything in sources.txt
export async function stage(modName, stagingDir) {
    const modDir = config.modDir(modName);
    const sourceRoots = await _getRoots();
    const skippedDirs = await modTools.getBundleDirs(modName);

    // Lower-case relative path -> { relative, file }. Windows paths ignore case, so neither does this.
    // The mod's files come last, so they win over game files with the same path.
    const needed = new Map(
        [
            ..._filesListed(_listFile(modName), sourceRoots),
            ..._modFiles(modDir, skippedDirs).map(file => ({ relative: _relative(modDir, file), file }))
        ].map(source => [source.relative.toLowerCase(), source])
    );

    _copyNeeded(needed, stagingDir);
    _removeUnneeded(needed, stagingDir);
}

// Without sources.txt, skippedDirs, and names starting with a dot unless include_dot_files is set
function _modFiles(modDir, skippedDirs) {
    const listFile = path.combine(modDir, LIST_FILE);
    const includeDotFiles = config.get('includeDotFiles');

    return _allFilesIn(
        modDir,
        skippedDirs.map(dir => path.fix(dir))
    ).filter(
        file =>
            file !== listFile &&
            (includeDotFiles ||
                !_relative(modDir, file)
                    .split('/')
                    .some(name => name.startsWith('.')))
    );
}

// Follows references recursively. Returns a map of lower-case relative path -> { relative, file }.
// Skips the mod's own files, which the Content can reach through the levels junction, and game files the mod has
// its own copy of.
function _filesUsed(modFiles, sourceRoots, listings, modDir, settings, cache) {
    const used = new Map();
    const queue = modFiles.filter(_isText);
    const modRealDir = _realPath(modDir);
    const realDirs = new Map();

    const use = source => {
        const key = source.relative.toLowerCase();

        if (
            used.has(key) ||
            settings.isIgnored(source.relative) ||
            _isInside(_realDir(source.file, realDirs), modRealDir) ||
            fs.existsSync(path.combine(modDir, source.relative))
        ) {
            return;
        }

        used.set(key, source);

        if (_isText(source.file)) {
            queue.push(source.file);
        }
    };

    for (const pattern of settings.include) {
        _filesNamed(pattern, sourceRoots, listings).forEach(use);
    }

    while (queue.length > 0) {
        for (const reference of _referencesIn(queue.pop(), cache)) {
            _filesNamed(reference, sourceRoots, listings).forEach(use);
        }
    }

    return used;
}

// Reads sources.txt into a list of { relative, file }. The first source folder that has the file wins.
function _filesListed(listFile, sourceRoots) {
    const listed = [];

    for (const relative of fs.readFileSync(listFile, 'utf8').split(/\r?\n/)) {
        if (!relative) {
            continue;
        }

        const root = sourceRoots.find(sourceRoot => fs.existsSync(path.combine(sourceRoot, relative)));

        if (!root) {
            throw new Error(`"${relative}" in "${listFile}" is in none of the source folders. Run vmb resolve again.`);
        }

        listed.push({ relative, file: path.combine(root, relative) });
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

// The resource paths a file references. Uses the cache when the file's size and modification time match.
function _referencesIn(file, cache) {
    let stats;

    try {
        stats = fs.statSync(file);
    } catch {
        return [];
    }

    const stamp = `${stats.size}|${stats.mtimeMs}`;
    const cached = cache.entries[file];

    if (cached?.stamp === stamp) {
        return cached.references;
    }

    const text = fs.readFileSync(file, 'latin1');
    const references = [...new Set(Array.from(text.matchAll(REFERENCE_PATTERN), match => match[2]))];

    cache.entries[file] = { stamp, references };
    cache.changed = true;
    return references;
}

// File -> { stamp, references } from earlier resolves, kept in the temp folder. Most of what a mod uses is game files,
// which rarely change, so a repeat resolve reads little more than the mod's own changed files.
function _loadReferencesCache() {
    const file = config.has('tempDir') ? path.combine(config.get('tempDir'), REFERENCES_CACHE) : null;
    let entries = {};

    try {
        entries = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    } catch {
        // No cache yet, or one that can't be read
    }

    return { file, entries, changed: false };
}

function _saveReferencesCache(cache) {
    if (cache.file && cache.changed) {
        fs.mkdirSync(path.dirname(cache.file), { recursive: true });
        fs.writeFileSync(cache.file, JSON.stringify(cache.entries));
    }
}

// Returns every file with the resource's name, whatever the extension and case: a unit's .unit, .bsi and .physics, a
// texture's .texture and .dds, etc. The first source folder that has a file wins.
function _filesFor(reference, sourceRoots, listings) {
    const relativeDir = path.dirname(reference);
    const wantedName = path.basename(reference).toLowerCase();

    const files = [];
    const found = new Set();

    for (const root of sourceRoots) {
        const sourceDir = path.combine(root, relativeDir);

        for (const fileName of _listing(sourceDir, listings)) {
            const lowerName = fileName.toLowerCase();
            const stem = path.basename(lowerName, path.extname(lowerName));

            // The reference may or may not have an extension
            const named = stem === wantedName || lowerName === wantedName;

            if (named && !found.has(lowerName) && !_isSkipped(fileName)) {
                found.add(lowerName);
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

        // The entries' types come with the listing, so no file needs a stat of its own
        try {
            fileNames = fs
                .readdirSync(dir, { withFileTypes: true })
                .filter(entry => entry.isFile())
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
    for (const { relative, file: source } of needed.values()) {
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
        if (!needed.has(_relative(stagingDir, file).toLowerCase())) {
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
