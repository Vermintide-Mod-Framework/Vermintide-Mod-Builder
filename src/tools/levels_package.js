// The levels package is resource_packages/<mod>/levels.package. vmb generate writes it whole for every mod with levels.
//
// The mod's own package loads when the game starts. The levels package loads later, with any of the mod's levels.
// levels.lua gives each level the package. Custom Missions Support loads it after the game's packages for the level.
//
// It lists every .level under levels/<mod>/ and their tomes. With externalize_dependencies on, it also lists what they
// use that the game hasn't loaded yet. IGNORE_DEPENDENCIES then makes the compiler bundle only what it lists. This only
// works in a package that loads late. The game crashes when a package uses a resource that isn't loaded.

import fs from 'node:fs';

import * as path from '../lib/path.js';
import * as bundles from '../lib/bundles.js';
import * as sjson from '../lib/sjson.js';

import * as config from '../modules/config.js';

import * as modPaths from './mod_paths.js';
import * as modConfig from './mod_config.js';
import * as modTools from './mod_tools.js';
import * as sources from './sources.js';

// The game packages that stay loaded the whole time the game runs. They come from GlobalResources in boot_init.lua and
// from the DLC packages that boot.lua loads. A package missing from the game is skipped.
// dialogues/auto_load_files is in GlobalResources but not here, because the game unloads it again.
const ALWAYS_LOADED = [
    'resource_packages/menu_assets_common',
    'resource_packages/ingame_sounds_one',
    'resource_packages/ingame_sounds_two',
    'resource_packages/ingame_sounds_three',
    'resource_packages/ingame_sounds_weapon_general',
    'resource_packages/ingame_sounds_enemy_clan_rat_vce',
    'resource_packages/ingame_sounds_player_foley_common',
    'resource_packages/ingame_sounds_hud_dice_game',
    'resource_packages/ingame_sounds_general_props',
    'resource_packages/ingame_sounds_honduras',
    'resource_packages/inventory',
    'resource_packages/careers',
    'resource_packages/decals',
    'resource_packages/levels/ui_loot_preview',
    'resource_packages/ingame',
    'resource_packages/pickups',
    'resource_packages/projection_decals',
    'resource_packages/slug_core_materials',
    'resource_packages/breeds',
    'resource_packages/breeds_common_resources',
    ...[
        'anniversary_2025',
        'anniversary_2026',
        'anvil',
        'balance_2026',
        'belakor',
        'belladonna',
        'bless',
        'bogenhafen',
        'carousel',
        'celebrate',
        'cog',
        'cosmetics_2022_q1',
        'cosmetics_2022_q2',
        'cosmetics_2022_q3',
        'cosmetics_2023_q1',
        'cosmetics_2023_q2',
        'cosmetics_2023_q4',
        'cosmetics_2024_q2',
        'cosmetics_2024_q3',
        'divine',
        'dwarf_fest',
        'eight_ball',
        'fall_collection_2021',
        'gecko',
        'geheimnisnacht_2021',
        'geheimnisnacht_2025',
        'geheimnisnacht_2026',
        'gotwf',
        'gotwf_2024',
        'gotwf_2025',
        'gotwf_2026',
        'grudge_marks',
        'holly',
        'karak_azgaraz_part_1',
        'karak_azgaraz_part_2',
        'karak_azgaraz_part_3',
        'karak_azgaraz_part_4',
        'lake',
        'legacy_bundle',
        'morris',
        'morris_platform_specific',
        'mutators_batch_01',
        'mutators_batch_02',
        'mutators_batch_04',
        'paperweight',
        'penny_part_1',
        'penny_part_2',
        'penny_part_3',
        'premium_career_bundle',
        'scorpion',
        'shovel',
        'skulls_2023',
        'skulls_2025',
        'skulls_2026',
        'steak',
        'store',
        'termite_part_1',
        'termite_part_2',
        'termite_part_3',
        'ultimate_bundle',
        'versus_rewards',
        'wizards_part_1',
        'wizards_part_2',
        'woods'
    ].map(dlc => `resource_packages/dlcs/${dlc}`)
];

const HEADER = '// Written by vmb generate. To change it, edit config.json and run vmb generate.';

// Types in the mod's own package that use no other resources
const NO_DEPENDENCIES = ['lua', 'mod', 'package'];

// Only a mod with levels in config.json gets a levels package
export function hasLevels(modName) {
    return Object.keys(modConfig.read(modName).levels).length > 0;
}

// The name of the mod's levels package
export function packageName(modName) {
    return `resource_packages/${modName}/levels`;
}

// Writes levels.package only if it changed, so vmb watch doesn't see a change that isn't there. With externalize, it
// also returns the packages in config.json that the game doesn't have.
// What the mod's own package lists is left out. That's how a modder keeps a level out of levels.package, or adds a
// resource the scan missed.
export async function write(modName, externalize, cache = sources.newScanCache()) {
    const levels = _levels(modName);
    const entries = modConfig.levelsPackageEntries(modName);
    const file = modPaths.levelsPackage(modName);
    let lists;
    let result = {};

    if (externalize) {
        ({ lists, ...result } = await _externalized(modName, levels, entries, cache));
    } else {
        lists = await _withDependencies(modName, levels, entries, cache);
    }

    const text = _text(modName, externalize, lists);
    const changed = !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text;

    if (changed) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
    }

    return { file, changed, count: Object.values(lists).flat().length, ...result };
}

// Deletes levels.package, for a mod with no levels left. Returns false if there was none.
export function remove(modName) {
    const file = modPaths.levelsPackage(modName);

    if (!fs.existsSync(file)) {
        return false;
    }

    fs.unlinkSync(file);
    return true;
}

// The levels and their tomes, the banks they play sounds from, and levels_package's entries. Each brings what it uses.
// Banks are listed because a level names its sounds' events, not their banks.
async function _withDependencies(modName, levels, entries, cache) {
    const modDir = config.modDir(modName);
    const modPackage = _readLists(modPaths.modPackage(modName));
    const roots = await sources.availableRoots();
    const lists = {
        level: levels.filter(level => !modPackage.level?.includes(level)),
        tome: levels.filter(
            level => fs.existsSync(path.combine(modDir, `${level}.tome`)) && !modPackage.tome?.includes(level)
        ),
        wwise_dep: [...sources.resourcesUsed(modName, levels, roots, cache).values()]
            .filter(({ type, name }) => type === 'wwise_dep' && !modPackage.wwise_dep?.includes(name))
            .map(({ name }) => name)
    };

    for (const { type, name } of sources.resourcesNamed(modName, entries, roots, cache).values()) {
        if (!modPackage[type]?.includes(name) && !lists[type]?.includes(name)) {
            (lists[type] ??= []).push(name);
        }
    }

    return lists;
}

// The resources the levels and levels_package's entries use that the game hasn't loaded when they load, by type
async function _externalized(modName, levels, entries, cache) {
    const roots = [...(await sources.sourceRoots()), path.combine(await modTools.getModToolsDir(), 'sdk')];

    // Throws for an entry that names nothing
    sources.resourcesNamed(modName, entries, roots, cache);

    const used = sources.resourcesUsed(modName, [...levels, ...entries], roots, cache);

    // The mod's own package is loaded too
    const modPackage = _readLists(modPaths.modPackage(modName));
    const modNames = Object.entries(modPackage)
        .filter(([type]) => !NO_DEPENDENCIES.includes(type))
        .flatMap(([, names]) => names);
    const inModPackage = sources.resourcesUsed(modName, modNames, roots, cache);

    // The game packages config.json lists load with the levels package
    const modPackages = modConfig.packages(modName);

    const gameBundleDir = await modTools.getGameBundleDir();
    const dictionary = fs.readFileSync(path.combine(gameBundleDir, 'compression.dictionary'));
    const loaded = new Set();
    const missingPackages = [];

    for (const name of [...ALWAYS_LOADED, ...modPackages]) {
        const bundle = path.combine(gameBundleDir, bundles.nameHash(name));

        if (fs.existsSync(bundle)) {
            bundles.readTable(bundle, dictionary).forEach(resource => loaded.add(`${resource.type}:${resource.name}`));
        } else if (modPackages.includes(name)) {
            missingPackages.push(name);
        }
    }

    const lists = {};

    for (const [key, { type, name }] of used) {
        if (!inModPackage.has(key) && !loaded.has(`${bundles.nameHash(type)}:${bundles.nameHash(name)}`)) {
            (lists[type] ??= []).push(name);
        }
    }

    return { lists, missingPackages };
}

// The game packages that have the most of what levels.package lists, with their size on disk. Returns null if the
// mod's levels.package isn't externalized.
export async function suggestPackages(modName, count = 3) {
    const file = modPaths.levelsPackage(modName);

    if (_readPackage(file).IGNORE_DEPENDENCIES !== true) {
        return null;
    }

    const listed = new Set(
        Object.entries(_readLists(file))
            .filter(([type]) => type !== 'package')
            .flatMap(([type, names]) => names.map(name => `${bundles.nameHash(type)}:${bundles.nameHash(name)}`))
    );
    const gameBundleDir = await modTools.getGameBundleDir();
    const dictionary = fs.readFileSync(path.combine(gameBundleDir, 'compression.dictionary'));
    const names = _gamePackageNames();
    const ranked = [];

    for (const fileName of fs.readdirSync(gameBundleDir)) {
        if (!/^[0-9a-f]{16}$/.test(fileName)) {
            continue;
        }

        const file = path.combine(gameBundleDir, fileName);
        const covered = bundles
            .readTable(file, dictionary)
            .filter(resource => listed.has(`${resource.type}:${resource.name}`)).length;

        if (covered > 0) {
            const stream = `${file}.stream`;
            const size = fs.statSync(file).size + (fs.existsSync(stream) ? fs.statSync(stream).size : 0);
            ranked.push({ name: names.get(fileName) ?? fileName, count: covered, size });
        }
    }

    ranked.sort((a, b) => b.count - a.count);
    return { listed: listed.size, packages: ranked.slice(0, count) };
}

// Every .level under levels/<mod>/, without the extension. Skips folders that start with a dot and the mod's
// ignored_dirs.
function _levels(modName) {
    const modDir = config.modDir(modName);
    const levelsDir = path.combine(modDir, `levels/${modName}`);
    const ignoredDirs = modConfig.ignoredDirs(modName).map(dir => path.fix(dir).toLowerCase());

    if (!fs.existsSync(levelsDir)) {
        return [];
    }

    return fs
        .readdirSync(levelsDir, { recursive: true })
        .map(relative => `levels/${modName}/${relative.split(path.sep).join('/')}`)
        .filter(
            relative =>
                relative.toLowerCase().endsWith('.level') &&
                !relative.split('/').some(part => part.startsWith('.')) &&
                !ignoredDirs.some(dir =>
                    path
                        .fix(path.combine(modDir, relative))
                        .toLowerCase()
                        .startsWith(dir + '/')
                )
        )
        .map(relative => relative.slice(0, -'.level'.length))
        .sort();
}

function _text(modName, externalize, lists) {
    let text = `${HEADER}\n`;

    if (externalize) {
        text += `// The bundle has only what this file lists, since externalize_dependencies is on.\n\nIGNORE_DEPENDENCIES = true\n`;
    }

    text += `\npackage = [\n\t"${packageName(modName)}"\n]\n`;

    for (const type of Object.keys(lists).sort()) {
        if (lists[type].length > 0) {
            text += `\n${type} = [\n${[...lists[type]]
                .sort()
                .map(entry => `\t"${entry}"\n`)
                .join('')}]\n`;
        }
    }

    return text;
}

// The lists in a .package file, like { lua: ["scripts/mods/my_mod/*"] }. Empty if the file doesn't exist.
function _readLists(file) {
    return Object.fromEntries(
        Object.entries(_readPackage(file))
            .filter(([, value]) => Array.isArray(value))
            .map(([type, entries]) => [type, entries.filter(entry => typeof entry === 'string')])
    );
}

// Empty if the file doesn't exist
function _readPackage(file) {
    if (!fs.existsSync(file)) {
        return {};
    }

    try {
        return sjson.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        throw new Error(`Can't read "${file}": ${error.message}`, { cause: error });
    }
}

// The package name of each game bundle file, from the Content's package files. Without the Content, vmb info shows the
// bundle file names.
function _gamePackageNames() {
    const names = new Map();

    const packagesDir = config.has('contentDir') && path.combine(config.get('contentDir'), 'resource_packages');

    if (!packagesDir || !fs.existsSync(packagesDir)) {
        return names;
    }

    for (const relative of fs.readdirSync(packagesDir, { recursive: true })) {
        const name = `resource_packages/${relative.split(path.sep).join('/')}`;

        if (name.endsWith('.package')) {
            names.set(bundles.nameHash(name.slice(0, -'.package'.length)), name.slice(0, -'.package'.length));
        }
    }

    return names;
}
