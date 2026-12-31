import fs from 'node:fs';

import * as path from '../lib/path.js';
import * as sjson from '../lib/sjson.js';

import * as config from '../modules/config.js';

import * as modTools from './mod_tools.js';
import * as modConfig from './mod_config.js';

// Lets mods use game resources from the Modding Tools Content and the folders in source_dirs.
//
// vmb generate scans the mod's files for resource paths like "units/props/barrel_01", finds them in the source
// folders, scans those in turn, and writes the result to sources.txt. We can't use the compiler's
// dependency_database.db for this: it lists what the game loads, not what the compiler reads (texture categories,
// shader nodes, units that use another unit's mesh, etc).
//
// vmb build copies the mod and everything in sources.txt to a staging folder and compiles that. The compiler builds
// everything in its source folder, so we can't point it at the whole Content. Mods without sources.txt are staged
// too, so every build skips the same files.

const LIST_FILE = 'sources.txt';

// What the compiler builds. vmb writes it in the staging folder.
const STRIPPING_FILE = 'bundle_stripping.sjson';

// The compiler only reads top-level files from its source folder, and game units' flow won't compile without these
const TOP_LEVEL_FILES = ['global.script_flow_nodes'];

// Files the level editor writes for itself: level backups, the culling scene and the navmesh generator's files.
// They aren't staged, and watch doesn't build when they change.
export const EDITOR_FILES = [
    '*.level.backup',
    '*.umbrascene',
    'Generator.DataIndex',
    'Generator.GenIO',
    '*.ClientInput'
];

// Game code and packages, not resources. Without this, a mod's requires of game scripts would pull them into its bundle.
const SKIPPED_EXTENSIONS = ['.lua', '.package'];

// The only files scanned for references: the engine's source types that name resources, and the mod's Lua. Anything
// else, like a script or a text file in the mod, could name a path that the mod doesn't use.
const SCANNED_EXTENSIONS = [
    '.animation',
    '.common_package',
    '.flow',
    '.flow_editor',
    '.level',
    '.lua',
    '.material',
    '.mouse_cursor',
    '.package',
    '.particle_editor',
    '.particles',
    '.script_flow_nodes',
    '.shader_node',
    '.shading_environment',
    '.state_machine',
    '.statemachine_editor',
    '.statemachine_settings',
    '.texture',
    '.unit',
    '.wwise_dep'
];

// The resource types a package can list, by file extension. Other files, like a unit's .bsi or a texture's .dds, are
// compiled into these.
const RESOURCE_TYPES = [
    'animation',
    'bones',
    'flow',
    'font',
    'ivf',
    'level',
    'material',
    'mouse_cursor',
    'navdata',
    'particles',
    'shading_environment',
    'state_machine',
    'texture',
    'tome',
    'unit',
    'vector_field',
    'wwise_bank',
    'wwise_dep',
    'wwise_metadata',
    'wwise_stream'
];

// A name in quotes without a slash, like the sound event "Play_ambience_magnus_exterior_blend"
const WORD_PATTERN = /(["'])([A-Za-z_][A-Za-z0-9_]*)\1/g;

// The ambient sound of a "Register Sound Environment" flow node, which the game plays with "Play_" before its name.
// The level editor writes the node's settings in two forms, and a level can have either one or both.
const AMBIENT_SOUND_PATTERNS = [
    /\bambient_sound_event\s*=\s*"([A-Za-z0-9_]+)"/g,
    /"AmbientSoundEvent"[^\]]*?\bValue\s*=\s*"([A-Za-z0-9_]+)"/g
];

// Each .wwise_metadata file's sound events, by file, and the time the file was changed
const metadataCache = new Map();

// What one generate learns about the files, shared by its scans so each file is read and each folder listed once:
// the names in each file, each folder's file names, and the sound events' banks
export function newScanCache() {
    return { strings: new Map(), listings: new Map(), eventBanks: null };
}

// A resource path in double or single quotes, e.g. "units/props/barrel_01" or 'units/props/inn/*'
const REFERENCE_PATTERN = /(["'])([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.*-]+)+)\1/g;

// The Content first, if it's installed, then source_dirs
async function _getRoots() {
    const contentDir = await modTools.findContentDir();
    const sourceDirs = config.get('sourceDirs');

    return { hasContent: !!contentDir, sourceRoots: contentDir ? [contentDir, ...sourceDirs] : sourceDirs };
}

function _listFile(modName) {
    return path.combine(config.modDir(modName), LIST_FILE);
}

export { _listFile as listFile };

export function hasList(modName) {
    return fs.existsSync(_listFile(modName));
}

// Returns null if the mod has no sources.txt
export function listedCount(modName) {
    if (!hasList(modName)) {
        return null;
    }

    return _readList(_listFile(modName)).length;
}

// Writes sources.txt, but only if it changed, so vmb watch doesn't see a change that isn't there
export async function write(modName, cache = newScanCache()) {
    const modDir = config.modDir(modName);
    const listFile = _listFile(modName);
    const { hasContent, sourceRoots } = await _getRoots();
    const settings = _generateSettings(modName);

    // A misspelled name would otherwise be skipped without a word. Without the Content, it can't be checked.
    if (hasContent) {
        for (const pattern of settings.include) {
            if (_filesNamed(pattern, sourceRoots, cache.listings).length === 0) {
                throw new Error(
                    `Nothing in the game is named "${pattern}". Fix it in "${modConfig.filePath(modName)}".`
                );
            }
        }
    }

    // Without the Content, the files sources.txt lists from it can't be checked, so they stay listed
    const unchecked = hasContent || !hasList(modName) ? [] : _listedNowhere(listFile, sourceRoots);

    const topLevelFiles = TOP_LEVEL_FILES.filter(
        name => unchecked.includes(name) || sourceRoots.some(root => fs.existsSync(path.combine(root, name)))
    );
    // The mod's ignored_dirs aren't compiled, so what they reference isn't needed
    const skippedDirs = [...(await modTools.getBundleDirs(modName)), ...modConfig.ignoredDirs(modName)];
    const used = _filesUsed(modName, _modFiles(modDir, skippedDirs), sourceRoots, cache, settings);

    // Lower-case relative path -> relative path
    const otherFiles = new Map([...used.values()].map(source => [source.relative.toLowerCase(), source.relative]));
    for (const relative of unchecked.filter(relative => !TOP_LEVEL_FILES.includes(relative))) {
        if (!otherFiles.has(relative.toLowerCase())) {
            otherFiles.set(relative.toLowerCase(), relative);
        }
    }

    const lines = [...topLevelFiles, ...[...otherFiles.values()].sort()];
    const text = lines.join('\n') + '\n';
    const changed = !fs.existsSync(listFile) || fs.readFileSync(listFile, 'utf8') !== text;

    if (changed) {
        fs.writeFileSync(listFile, text);
    }

    return { listFile, count: lines.length, changed, unchecked: unchecked.length };
}

// The resources with the given names, and every resource they use, as a map of "type:name" -> { type, name }. Follows
// references the way sources.txt is made, but looks in the mod's own folder first, then in sourceRoots. Stops at the
// files that "exclude" in config.json names. A sound event name leads to the banks that have the event.
// Some files aren't followed. The editors' own files, like .particle_editor, name preview files the game never loads.
// A .texture names its source image, which can share its name with another texture.
export function resourcesUsed(modName, names, sourceRoots, cache = newScanCache()) {
    const roots = [config.modDir(modName), ...sourceRoots];
    const settings = _generateSettings(modName);
    const { listings } = cache;
    const found = new Map();
    const queue = [];
    const eventBanks = _eventBanks(modName, sourceRoots, cache);

    const use = source => {
        const key = source.relative.toLowerCase();

        if (found.has(key) || settings.isExcluded(source.relative)) {
            return;
        }

        found.set(key, source);

        const extension = path.extname(source.file).toLowerCase();

        if (_isScanned(source.file) && extension !== '.texture' && !extension.endsWith('_editor')) {
            queue.push(source.file);
        }
    };

    for (const name of names) {
        _filesNamed(name, roots, listings).forEach(use);
    }

    while (queue.length > 0) {
        const { references, words } = _stringsIn(queue.pop(), cache);

        for (const reference of [...references, ..._banksFor(words, eventBanks)]) {
            _filesNamed(reference, roots, listings).forEach(use);
        }
    }

    return _resources(found);
}

// The resources with these names alone, without what they use. Throws for a name that matches no resource.
export function resourcesNamed(modName, names, sourceRoots, cache = newScanCache()) {
    const roots = [config.modDir(modName), ...sourceRoots];
    const { listings } = cache;
    const resources = new Map();

    for (const name of names) {
        const found = new Map(
            _filesNamed(name, roots, listings).map(source => [source.relative.toLowerCase(), source])
        );
        const named = _resources(found);

        if (named.size === 0) {
            throw new Error(
                `Nothing in the mod or the game is named "${name}". Fix it in "${modConfig.filePath(modName)}".`
            );
        }

        named.forEach((resource, key) => resources.set(key, resource));
    }

    return resources;
}

// The resources among found files, as a map of "type:name" -> { type, name }
function _resources(found) {
    const resources = new Map();

    for (const { relative } of found.values()) {
        const extension = path.extname(relative);
        const type = extension.slice(1).toLowerCase();
        const name = relative.slice(0, -extension.length);

        // A unit's .flow is compiled into the unit
        const isUnitFlow = type === 'flow' && found.has(`${name.toLowerCase()}.unit`);

        if (RESOURCE_TYPES.includes(type) && !isUnitFlow) {
            resources.set(`${type}:${name}`, { type, name });
        }
    }

    return resources;
}

// The Content, if it's installed, and source_dirs
export async function availableRoots() {
    return (await _getRoots()).sourceRoots;
}

// The Content and source_dirs, for resourcesUsed. Throws without the Content.
export async function sourceRoots() {
    const { hasContent, sourceRoots: roots } = await _getRoots();

    if (!hasContent) {
        throw new Error('Install the Modding Tools Content. dependencies.externalize looks up resources there.');
    }

    return roots;
}

// "exclude" and "include" in config.json's dependencies section.
// exclude: files to skip, along with everything they reference. For resources the mod loads from game packages.
// include: files to add even though nothing references them, like a path the mod's Lua builds at runtime.
// Patterns are resource paths with an optional extension. * matches within a name, ** matches any number of
// folders. exclude beats include.
function _generateSettings(modName) {
    const settings = {
        exclude: modConfig.dependencyList(modName, 'exclude', 'resource paths'),
        include: modConfig.dependencyList(modName, 'include', 'resource paths')
    };

    settings.includeWithLevels = modConfig.includeWithLevels(modName);

    const excludePatterns = settings.exclude.map(_patternRegExp);
    settings.isExcluded = relative => excludePatterns.some(pattern => _matches(pattern, relative));

    return settings;
}

// Case-insensitive, like Windows paths
function _patternRegExp(pattern) {
    const parts = pattern.split('**').map(part => part.split('*').map(RegExp.escape).join('[^/]*'));
    return new RegExp(`^${parts.join('.*')}$`, 'i');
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

// Copies the mod's files and everything in sources.txt to stagingDir, and deletes the rest there
export async function stage(modName, stagingDir) {
    const modDir = config.modDir(modName);
    // generate doesn't list what the ignored_dirs use, so they can't be compiled
    const skippedDirs = [...(await modTools.getBundleDirs(modName)), ...modConfig.ignoredDirs(modName)];
    const gameFiles = hasList(modName) ? _filesListed(_listFile(modName), await _getRoots()) : [];

    // Lower-case relative path -> { relative, file }. Windows paths ignore case, so neither does this.
    // The mod's files come last, so they win over game files with the same path.
    const modFiles = _modFiles(modDir, skippedDirs)
        .filter(file => !_isEditorFile(file))
        .map(file => ({ relative: _relative(modDir, file), file }));
    const needed = new Map([...gameFiles, ...modFiles].map(source => [source.relative.toLowerCase(), source]));

    // vmb writes its own, so a copy in the mod isn't staged
    needed.delete(STRIPPING_FILE);

    _removeUnneeded(needed, stagingDir);
    _copyNeeded(needed, stagingDir);
    _writeStrippingFile(modName, modFiles, stagingDir);
}

// The compiler reads root_packages from bundle_stripping.sjson and builds only those packages and what they use.
// With false it builds every package it sees, which includes the Modding Tools' core packages, about 1 MB in every
// mod. So the roots are the mod's own packages, unless config.json sets root_packages.
function _writeStrippingFile(modName, modFiles, stagingDir) {
    let roots = modConfig.rootPackages(modName);

    roots ??= modFiles
        .map(source => source.relative)
        .filter(relative => path.extname(relative).toLowerCase() === '.package')
        .map(relative => relative.slice(0, -'.package'.length))
        .sort();

    const value = roots === false ? 'false' : `[\n${roots.map(root => `\t${JSON.stringify(root)}\n`).join('')}]`;
    const text =
        `// Written by vmb. The compiler builds these packages and what they use, or every package if false.\n` +
        `// Set "root_packages" in the mod's config.json to change them.\n` +
        `root_packages = ${value}\n`;
    const file = path.combine(stagingDir, STRIPPING_FILE);

    // Written only when it changes, so the compiler doesn't see a change that isn't there
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
        fs.mkdirSync(stagingDir, { recursive: true });
        fs.writeFileSync(file, text);
    }
}

// Without sources.txt, skippedDirs, and names starting with a dot unless include_dot_files is set
function _modFiles(modDir, skippedDirs) {
    const listFile = path.combine(modDir, LIST_FILE);
    const includeDotFiles = config.get('includeDotFiles');

    return _allFilesIn(
        modDir,
        skippedDirs.map(dir => path.fix(dir).toLowerCase())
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
// Skips the mod's own files, by their real path, so files the Content reaches through a link to the mod count too. Also
// skips game files the mod has its own copy of.
function _filesUsed(modName, modFiles, sourceRoots, cache, settings) {
    const modDir = config.modDir(modName);
    const { listings } = cache;
    const used = new Map();
    const queue = modFiles.filter(_isScanned);
    const modRealDir = _realPath(modDir);
    const realDirs = new Map();

    const use = source => {
        const key = source.relative.toLowerCase();

        if (
            used.has(key) ||
            settings.isExcluded(source.relative) ||
            _isInside(_realDir(source.file, realDirs), modRealDir) ||
            fs.existsSync(path.combine(modDir, source.relative))
        ) {
            return;
        }

        used.set(key, source);

        if (_isScanned(source.file)) {
            queue.push(source.file);
        }
    };

    for (const pattern of [...settings.include, ...settings.includeWithLevels]) {
        _filesNamed(pattern, sourceRoots, listings).forEach(use);
    }

    // The mod's own banks are the mod's files, but their events can lead to it
    const eventBanks = _eventBanks(modName, sourceRoots, cache);

    while (queue.length > 0) {
        const file = queue.pop();
        const { references, words } = _stringsIn(file, cache);

        // A Lua file can name an event it never plays, and its banks needn't be compiled
        const events = path.extname(file).toLowerCase() === '.lua' ? [] : words;

        for (const reference of [...references, ..._banksFor(events, eventBanks)]) {
            _filesNamed(reference, sourceRoots, listings).forEach(use);
        }
    }

    return used;
}

// Reads sources.txt into a list of { relative, file }. The first source folder that has the file wins.
function _filesListed(listFile, { hasContent, sourceRoots }) {
    const listed = [];

    for (const relative of _readList(listFile)) {
        const root = sourceRoots.find(sourceRoot => fs.existsSync(path.combine(sourceRoot, relative)));

        if (!root && !hasContent) {
            throw new Error(
                `"${relative}" in "${listFile}" isn't in source_dirs, and the Modding Tools Content wasn't found. ` +
                    `Install it from Steam client or specify a valid fallback path.`
            );
        }

        if (!root) {
            throw new Error(`"${relative}" in "${listFile}" is in none of the source folders. Run vmb generate again.`);
        }

        listed.push({ relative, file: path.combine(root, relative) });
    }

    return listed;
}

// The files in sources.txt that none of the source folders has
function _listedNowhere(listFile, sourceRoots) {
    return _readList(listFile).filter(
        relative => !sourceRoots.some(sourceRoot => fs.existsSync(path.combine(sourceRoot, relative)))
    );
}

function _readList(listFile) {
    return fs
        .readFileSync(listFile, 'utf8')
        .split(/\r?\n/)
        .filter(line => line);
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

// Whether a file's name matches one of EDITOR_FILES. A pattern is a whole name, or * and the end of one.
function _isEditorFile(file) {
    const name = path.basename(file).toLowerCase();

    return EDITOR_FILES.some(pattern => {
        const lowerPattern = pattern.toLowerCase();

        return lowerPattern.startsWith('*') ? name.endsWith(lowerPattern.slice(1)) : name === lowerPattern;
    });
}

// The resource paths and the other quoted names in a file, with the events of its ambient sounds. Read once per scan
// cache.
function _stringsIn(file, cache) {
    if (!cache.strings.has(file)) {
        let text = '';

        try {
            text = fs.readFileSync(file, 'latin1');
        } catch {
            // A file that can't be read names nothing
        }

        cache.strings.set(file, {
            references: new Set(Array.from(text.matchAll(REFERENCE_PATTERN), match => match[2])),
            words: new Set([
                ...Array.from(text.matchAll(WORD_PATTERN), match => match[2]),
                ...AMBIENT_SOUND_PATTERNS.flatMap(pattern =>
                    Array.from(text.matchAll(pattern), match => `Play_${match[1]}`)
                )
            ])
        });
    }

    return cache.strings.get(file);
}

// The banks that have these sound events
function _banksFor(words, eventBanks) {
    const banks = new Set();

    for (const word of words) {
        for (const bank of eventBanks.get(word) ?? []) {
            banks.add(bank);
        }
    }

    return banks;
}

// Sound event name -> the banks that have it, as resource paths. Read from the .wwise_metadata files, which list each
// bank's events: those at the top of each source folder's wwise folder, like the Content's
// wwise/project.wwise_metadata, and the mod's own in wwise/<mod>. Worked out once per scan cache.
function _eventBanks(modName, sourceRoots, cache) {
    if (cache.eventBanks) {
        return cache.eventBanks;
    }

    const eventBanks = new Map();
    const seen = new Set();
    const folders = [
        { root: config.modDir(modName), dir: `wwise/${modName}` },
        ...sourceRoots.map(root => ({ root, dir: 'wwise' }))
    ];

    for (const { root, dir } of folders) {
        for (const fileName of _listing(path.combine(root, dir), cache.listings)) {
            const relative = `${dir}/${fileName}`;

            if (path.extname(fileName).toLowerCase() !== '.wwise_metadata' || seen.has(relative.toLowerCase())) {
                continue;
            }

            seen.add(relative.toLowerCase());

            for (const [event, bank] of _metadataEvents(path.combine(root, relative), dir)) {
                if (!eventBanks.has(event)) {
                    eventBanks.set(event, new Set());
                }

                eventBanks.get(event).add(bank);
            }
        }
    }

    cache.eventBanks = eventBanks;
    return eventBanks;
}

// [event, bank resource path] for every event of every bank in a .wwise_metadata. Kept until the file changes.
function _metadataEvents(file, dir) {
    const time = fs.statSync(file).mtimeMs;
    const cached = metadataCache.get(file);

    if (cached?.time === time) {
        return cached.events;
    }

    let metadata;

    try {
        metadata = sjson.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        throw new Error(`Can't read "${file}": ${error.message}`, { cause: error });
    }

    const events = Object.entries(metadata.banks ?? {}).flatMap(([bankName, bank]) =>
        (bank?.events ?? []).map(event => [event, `${dir}/${bankName}`])
    );

    metadataCache.set(file, { time, events });
    return events;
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

function _isScanned(file) {
    return SCANNED_EXTENSIONS.includes(path.extname(file).toLowerCase());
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

// Deletes staged files that aren't needed, and ones whose name only differs in case from a needed one. Copying over
// a file on Windows keeps its old name, and the compiler names the resource after it.
function _removeUnneeded(needed, stagingDir) {
    if (!fs.existsSync(stagingDir)) {
        return;
    }

    for (const file of _allFilesIn(stagingDir, [])) {
        const relative = _relative(stagingDir, file);
        const key = relative.toLowerCase();

        if (key !== STRIPPING_FILE && needed.get(key)?.relative !== relative) {
            fs.unlinkSync(file);
        }
    }

    _removeEmptyDirs(stagingDir);
}

// The compiler still sees empty folders. An empty core folder would shadow the Modding Tools' one.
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

// skippedDirs are lower case, since Windows paths ignore case
function _allFilesIn(dir, skippedDirs) {
    return _entries(dir).flatMap(entry => {
        const file = path.combine(dir, entry.name);

        if (!entry.isDirectory) {
            return [file];
        }

        return skippedDirs.includes(file.toLowerCase()) ? [] : _allFilesIn(file, skippedDirs);
    });
}
