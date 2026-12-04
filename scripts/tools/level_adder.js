const fs = require('fs');

const path = require('../lib/path');

// Adds a level to a mod and sets the Modding Tools Content's level editor up to work on it (vmb add level), takes it
// out again (vmb remove level), or sets the Content up again for the levels a mod has (vmb sync). A mod's levels are
// listed in its config.json.
//
// The level's files stay in the mod, in levels/<mod_name>/<level_name>, and the Content gets a junction,
// levels/<mod_name>, to the mod's levels/<mod_name> folder, so the editor opens and saves the mod's own files. A mod
// with its own sound banks in wwise/<mod_name> gets a junction for that folder too.
// The level is registered with the Content's mod_tools DLC, which the Content has for this:
//   resource_packages/levels/<mod_name>/<level_name>.package, the level's package
//   resource_packages/dlcs/mod_tools.package, which lists it
//   scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua, its LevelSettings entry, named <level_name>
// The package is not in resource_packages/levels/debug: the game leaves levels with a package there out of its
// list of levels, and then fails when one of them ends, looking for statistics it keeps only for that list.

const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const MOD_TOOLS_LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';

// The mod's list of its levels
const CONFIG_FILE = 'config.json';

// The Lua files of a level besides level.lua, which editor test runs load too, so they are plain tables
const LEVEL_DATA_FILES = ['level_settings', 'missions', 'terror_events'];

// A new level: the editor's empty level, with the game's skydome and an environment of the game.
// The environment has to be one of the game's: an end zone blends the level's environment to its
// waystone_environment_01 setting when it opens, and the SDK's default environments don't have it.
// The editor reads a level from editor_metadata, and writes the rest of the file from it when it saves.
// It refuses a level without editor_metadata's Flow, takes the skydome and environment from its Settings,
// and the camera it starts with from its Transients.
const LEVEL_TEXT =
`editor_metadata = {
	Flow = {
		Connections = [
		]
		Groups = [
		]
		Nodes = [
		]
	}
	Groups = [
	]
	GwNavGenSettings = {
		altitudeTolerance = 0.5
		cellSize = 3
		consumeAllPrototypes = true
		consumeGwNavGenExclusiveObjectSets = true
		consumeGwNavGenObjectSets = true
		consumeLevelReferenceSeedPoints = true
		consumePhysicsMesh = true
		consumeStingrayNavMeshTriangles = false
		consumeTerrain = true
		consumeUnitsMode = "All units without gwnavgenexcluded script data"
		entityHeight = 1.60000002384186
		entityRadius = 0.379999995231628
		generatedNavDataPath = ""
		minNavigableSurface = 0.5
		rasterPrecision = 0.100000001490116
		slopeMax = 60
		stepMax = 0.5
		terrainSamplingInMeters = 1
	}
	Layers = [
		"Default"
	]
	LevelObjectSets = {
		NestedSetNamesBySetName = {
		}
		ObjectIdsBySetName = {
		}
		VisibleSetNames = [
		]
	}
	LevelReferences = [
	]
	LightBakeSettings = {
		ExcludedObjectSets = [
		]
		Layers = [
		]
	}
	LuaPluginObjects = [
	]
	Notes = [
	]
	Overrides = [
	]
	ParticleEffects = [
	]
	PositionMarkers = [
	]
	Prototypes = [
	]
	Scatter = {
		Dirty = false
		PoolSettings = {
		}
		ScatterData = {
		}
	}
	Settings = {
		FrozenLayers = [
		]
		HiddenLayers = [
		]
		HiddenObjects = [
		]
		LastHiddenObjects = [
		]
		ShadingEnvironment = "environment/default_honduras_02"
		SkydomeUnit = "units/skydome/skydome_hdr"
	}
	Sounds = [
	]
	Splines = [
	]
	Stories = [
	]
	Transients = {
		Camera = {
			FarRange = 1000
			InterestPointDistance = 10
			OrthographicPlane = {
				W = 1
				X = 0
				Y = 0
				Z = 0
			}
			OrthographicZoom = 10
			Pos = {
				X = 0
				Y = -10
				Z = 3
			}
			ProjectionType = 1
			Rot = {
				W = 1
				X = 0
				Y = 0
				Z = 0
			}
			RotationSpeed = 0.003
			TranslationSpeed = 1
		}
	}
	Triggers = [
	]
	Units = [
	]
	Volumes = [
	]
}
flow = {
	nodes = [
	]
}
level_references = [
]
level_settings = {
	num_background_units = 1
	shading_environment = "environment/default_honduras_02"
}
object_sets = {
}
overrides = [
]
particle_effects = [
]
prototypes = [
]
scatter = [
]
sounds = [
]
splines = [
]
stories = [
]
triggers = [
]
units = [
	{
		cameras = {
		}
		data = {
		}
		id = "skydome-unit"
		lights = {
		}
		material = "units/skydome/skydome_hdr"
		materials = {
		}
		name = ""
		pos = [
			0
			0
			0
		]
		rot = [
			0
			0
			0
			1
		]
		scl = [
			1
			1
			1
		]
		type = "units/skydome/skydome_hdr"
	}
]
volumes = [
]
`;

// The level's package: the level, and the files the editor's bake tools write next to it
// (world_nav_tag_volumes, world_smartobjects, world_spawn_zones)
function _packageText(levelResource) {
    let levelDir = path.dirname(levelResource);

    return `level = [\n\t"${levelResource}"\n]\nlua = [\n\t"${levelDir}/*"\n]\n`;
}

// The level's LevelSettings entry, with the settings the SDK's guide gives as the least a level needs
function _levelSettingsText(levelKey, levelResource, packageResource) {
    return [
        '',
        `-- Generated by vmb`,
        `LevelSettings.${levelKey} = {`,
        `\tdisplay_name = "${levelKey}",`,
        `\tlevel_name = "${levelResource}",`,
        `\tpackages = {`,
        `\t\t"${packageResource}",`,
        `\t},`,
        `\tlevel_particle_effects = {},`,
        `\tlevel_screen_effects = {},`,
        `\tknocked_down_setting = "knocked_down",`,
        `\tplayer_aux_bus_name = "environment_reverb_outside",`,
        `\tsource_aux_bus_name = "environment_reverb_outside_source",`,
        `\tenvironment_state = "exterior",`,
        `\tambient_sound_event = "silent_default_world_sound",`,
        `\tlocations = {},`,
        `\tlevel_image = "level_image_any",`,
        `\tloading_ui_package_name = "loading_screen_1",`,
        `\t-- Terror events are in scripts/settings/terror_events/terror_events_${levelKey}.lua`,
        `\tno_terror_events = false,`,
        `}`,
        '',
        `-- Extra settings from the level's level_settings.lua`,
        `for key, value in pairs(require("${path.dirname(levelResource)}/level_settings")) do`,
        `\tLevelSettings.${levelKey}[key] = value`,
        `end`,
        ''
    ];
}

// Adds levelName to the mod in modDir and registers it in the Content in contentDir. Returns what was done, line by line.
function addLevel(contentDir, modDir, modName, levelName) {
    let done = [];

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    // The level in the mod
    let levelFile = _levelFile(modDir, modName, levelName);

    if (fs.existsSync(levelFile)) {
        done.push(`Kept the level that is already in "${levelFile}"`);
    }
    else {
        _makeDir(path.dirname(levelFile));
        fs.writeFileSync(levelFile, LEVEL_TEXT);
        done.push(`Made "${levelFile}"`);
    }

    _makeLevelFiles(modDir, modName, levelName, done);

    let config = readConfig(modDir);
    if (!config.levels[levelName]) {
        config.levels[levelName] = {};
        _writeConfig(modDir, config);
        done.push(`Listed the level in "${path.combine(modDir, CONFIG_FILE)}"`);
    }

    _writeLevelsScript(modDir, modName, Object.keys(config.levels), done);
    _addToMod(modDir, modName, levelName, done);
    _linkLevels(contentDir, modDir, modName, done);
    _registerLevel(contentDir, modName, levelName, done);
    _addTome(contentDir, modDir, modName, levelName, done, []);

    return done;
}

// Lists the level's occlusion culling tome in the mod's package and the Content's level package, once the level
// editor has computed it. A package that lists a tome that doesn't exist won't build, and Umbra can't compute one for
// an empty level, so a level without one gets a warning instead.
function _addTome(contentDir, modDir, modName, levelName, done, warnings) {
    let levelResource = _levelResource(modName, levelName);

    if (!fs.existsSync(path.combine(modDir, levelResource + '.tome'))) {
        warnings.push(`${levelName} has no world.tome yet. Compute occlusion culling in the level editor, then run vmb sync ${modName}.`);
        return;
    }

    let packageFiles = [
        path.combine(modDir, `resource_packages/${modName}/${modName}.package`),
        path.combine(contentDir, `resource_packages/levels/${modName}/${levelName}.package`)
    ];

    for (let packageFile of packageFiles) {
        if (fs.existsSync(packageFile) && _addToList(packageFile, 'tome', levelResource)) {
            done.push(`Listed the level's tome in "${packageFile}"`);
        }
    }
}

// Makes the level's Lua files in its folder, those that are missing: level.lua, its definition for mod.levels:add,
// and the plain tables it reads, which editor test runs load too
function _makeLevelFiles(modDir, modName, levelName, done) {
    let levelDir = _levelDir(modName, levelName);
    let title = _titleOf(levelName);
    let files = {
        level: [
            `local mod = get_mod("${modName}")`,
            '',
            `-- ${title} level definition, passed to mod.levels:add in levels.lua`,
            `local terror_events = mod:dofile("${levelDir}/terror_events")`,
            '',
            'return {',
            `\tdisplay_name = "level_${levelName}",`,
            `\tdescription_text = "level_${levelName}_description",`,
            `\tlevel_name = "${_levelResource(modName, levelName)}",`,
            `\tlevel_settings = mod:dofile("${levelDir}/level_settings"),`,
            `\tmissions = mod:dofile("${levelDir}/missions"),`,
            '\tterror_events = terror_events.terror_events,',
            '\tweighted_random_terror_events = terror_events.weighted_random_terror_events,',
            '}'
        ],
        level_settings: [
            `-- Extra LevelSettings fields for ${title}, like locations. Also used in editor test runs.`,
            'return {',
            '}'
        ],
        missions: [
            `-- ${title} missions, keyed by name`,
            'return {',
            '}'
        ],
        terror_events: [
            `-- ${title} terror events`,
            'return {',
            '\tterror_events = {',
            '\t},',
            '\tweighted_random_terror_events = {',
            '\t},',
            '}'
        ]
    };

    for (let name in files) {
        let file = path.combine(modDir, `${levelDir}/${name}.lua`);

        if (!fs.existsSync(file)) {
            fs.writeFileSync(file, files[name].join('\n') + '\n');
            done.push(`Made "${file}"`);
        }
    }
}

// Adds the level to the mod's own files, once: the level in the mod's package, the line in the mod's script that runs
// levels.lua, and the texts of the level's name and description. Each is added only if the file doesn't have it, and
// a file the mod doesn't have is left out with a note.
function _addToMod(modDir, modName, levelName, done) {
    let levelResource = _levelResource(modName, levelName);
    let displayName = `level_${levelName}`;
    let descriptionText = `level_${levelName}_description`;

    // The mod's package: the level, and the files the editor's bake tools write next to it
    let packageFile = path.combine(modDir, `resource_packages/${modName}/${modName}.package`);
    if (!fs.existsSync(packageFile)) {
        done.push(`Left out the mod's package: there is no "${packageFile}"`);
    }
    else {
        let added = _addToList(packageFile, 'level', levelResource);
        added = _addToList(packageFile, 'lua', `${path.dirname(levelResource)}/*`) || added;

        if (added) {
            done.push(`Listed the level in "${packageFile}"`);
        }
    }

    // The mod's script: the line that runs levels.lua
    let scriptFile = path.combine(modDir, `scripts/mods/${modName}/${modName}.lua`);
    let dofileLine = `local levels = mod:dofile("${_levelsScript(modName)}")`;
    if (!fs.existsSync(scriptFile)) {
        done.push(`Left out "${dofileLine}": there is no "${scriptFile}"`);
    }
    else {
        let text = fs.readFileSync(scriptFile, 'utf8');

        if (!text.includes(`mod:dofile("${_levelsScript(modName)}")`)) {
            let newline = _newlineOf(text);
            let lines = [
                '-- Adds the mod\'s levels',
                dofileLine
            ];

            fs.writeFileSync(scriptFile, text.replace(/\s*$/, '') + newline + newline + lines.join(newline) + newline);
            done.push(`Added "${dofileLine}" to "${scriptFile}"`);
        }
    }

    // The mod's localization: the level's name and an empty description, which the map shows as none
    let localizationFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (!fs.existsSync(localizationFile)) {
        done.push(`Left out the level's texts: there is no "${localizationFile}"`);
    }
    else {
        let text = fs.readFileSync(localizationFile, 'utf8');
        let end = text.lastIndexOf('}');

        if (new RegExp(`(^|\\s)${displayName}\\s*=`).test(text)) {
            // Already there
        }
        else if (end === -1) {
            done.push(`Left out the level's texts: "${localizationFile}" doesn't end with a table`);
        }
        else {
            let newline = _newlineOf(text);
            let entries = [
                `\t${displayName} = {`,
                `\t\ten = "${_titleOf(levelName)}",`,
                '\t},',
                `\t${descriptionText} = {`,
                '\t\ten = "",',
                '\t},'
            ];
            let before = text.slice(0, end).replace(/\s*$/, '');

            if (before && !before.endsWith(',') && !before.endsWith('{')) {
                before += ',';
            }

            fs.writeFileSync(localizationFile, before + newline + entries.join(newline) + newline + text.slice(end));
            done.push(`Added the texts ${displayName} and ${descriptionText} to "${localizationFile}"`);
        }
    }
}

// The name the mod gives itself in its _data.lua, or its folder name
function _readableName(modDir, modName) {
    let dataFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_data.lua`);

    if (fs.existsSync(dataFile)) {
        let match = /\bname\s*=\s*"([^"]*)"/.exec(fs.readFileSync(dataFile, 'utf8'));

        if (match) {
            return match[1];
        }
    }

    return modName;
}

// my_level -> My Level
function _titleOf(levelName) {
    return levelName.split('_').filter(word => word).map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
}

// Writes levels.lua again and sets the Content up again for every level in the mod's config.json, and lists each
// level's tome once it has one. Only adds what is missing. Returns the levels' names, what was done, and the levels
// that have no tome yet, line by line.
function syncLevels(contentDir, modDir, modName) {
    let done = [];
    let levelNames = Object.keys(readConfig(modDir).levels);

    for (let levelName of levelNames) {
        _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));
    }

    if (levelNames.length > 0) {
        _writeLevelsScript(modDir, modName, levelNames, done);
        _linkLevels(contentDir, modDir, modName, done);
    }

    let warnings = [];

    for (let levelName of levelNames) {
        _registerLevel(contentDir, modName, levelName, done);
        _addTome(contentDir, modDir, modName, levelName, done, warnings);
    }

    return { levelNames, done, warnings };
}

// Takes a level out of the mod and the Content, undoing addLevel except for the level's folder, which stays.
// Returns what was done, line by line.
function removeLevel(contentDir, modDir, modName, levelName) {
    let done = [];
    let config = readConfig(modDir);

    if (!config.levels[levelName]) {
        throw new Error(`${modName} has no level "${levelName}" in its ${CONFIG_FILE}`);
    }

    _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));

    delete config.levels[levelName];
    _writeConfig(modDir, config);
    done.push(`Removed the level from "${path.combine(modDir, CONFIG_FILE)}"`);

    _writeLevelsScript(modDir, modName, Object.keys(config.levels), done);
    _removeFromMod(modDir, modName, levelName, done);
    _unregisterLevel(contentDir, modName, levelName, done);

    done.push(`Kept the level's folder "${path.combine(modDir, _levelDir(modName, levelName))}". Delete it if you don't need it.`);
    return done;
}

// Removes the level from the mod's package and localization
function _removeFromMod(modDir, modName, levelName, done) {
    let levelResource = _levelResource(modName, levelName);

    let packageFile = path.combine(modDir, `resource_packages/${modName}/${modName}.package`);
    if (fs.existsSync(packageFile)) {
        let removed = false;

        // The level is under level and, once it has a tome, under tome
        while (_removeFromList(packageFile, levelResource)) {
            removed = true;
        }

        removed = _removeFromList(packageFile, `${path.dirname(levelResource)}/*`) || removed;

        if (removed) {
            done.push(`Removed the level from "${packageFile}"`);
        }
    }

    let localizationFile = path.combine(modDir, `scripts/mods/${modName}/${modName}_localization.lua`);
    if (fs.existsSync(localizationFile)) {
        let text = fs.readFileSync(localizationFile, 'utf8');
        let removed = [];

        for (let key of [`level_${levelName}`, `level_${levelName}_description`]) {
            let entry = new RegExp(`\\r?\\n[ \\t]*${key}[ \\t]*=[ \\t]*\\{[^{}]*\\}[ \\t]*,?`);

            if (entry.test(text)) {
                text = text.replace(entry, '');
                removed.push(key);
            }
        }

        if (removed.length > 0) {
            fs.writeFileSync(localizationFile, text);
            done.push(`Removed the texts ${removed.join(' and ')} from "${localizationFile}"`);
        }
    }
}

// Removes the level from the Content's mod_tools DLC and deletes its package and terror events file
function _unregisterLevel(contentDir, modName, levelName, done) {
    let levelDir = _levelDir(modName, levelName);
    let packageResource = `resource_packages/levels/${modName}/${levelName}`;
    let terrorEventsResource = `scripts/settings/terror_events/terror_events_${levelName}`;

    for (let file of [packageResource + '.package', terrorEventsResource + '.lua']) {
        let fullPath = path.combine(contentDir, file);

        if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
            done.push(`Deleted "${fullPath}"`);
        }
    }

    let modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    let entries = [packageResource, terrorEventsResource, ...LEVEL_DATA_FILES.map(name => `${levelDir}/${name}`)];
    if (entries.map(entry => _removeFromList(modToolsPackage, entry)).some(removed => removed)) {
        done.push(`Removed the level from "${modToolsPackage}"`);
    }

    let levelSettingsFile = path.combine(contentDir, MOD_TOOLS_LEVEL_SETTINGS);
    let text = fs.readFileSync(levelSettingsFile, 'utf8');
    let newline = _newlineOf(text);
    let lines = text.split(/\r?\n/);
    let removedEntry = _removeBlock(lines, new RegExp(`^LevelSettings\\.${levelName}\\s*=`), '}');
    let removedLoop = _removeBlock(lines, new RegExp(`^for .* in pairs\\(require\\("${levelDir}/level_settings"\\)\\)`), 'end');

    if (removedEntry || removedLoop) {
        fs.writeFileSync(levelSettingsFile, lines.join(newline));
        done.push(`Removed LevelSettings.${levelName} from "${levelSettingsFile}"`);
    }
}

// Removes the lines from the one matching start to the first line that is exactly end, with the comment lines right
// above them and the blank line before those. Returns whether start was found.
function _removeBlock(lines, start, end) {
    let first = lines.findIndex(line => start.test(line));

    if (first === -1) {
        return false;
    }

    let last = lines.indexOf(end, first);
    if (last === -1) {
        throw new Error(`No "${end}" after "${lines[first]}"`);
    }

    while (first > 0 && lines[first - 1].startsWith('--')) {
        first--;
    }

    if (first > 0 && lines[first - 1].trim() === '') {
        first--;
    }

    lines.splice(first, last - first + 1);
    return true;
}

// The mod's config.json, which lists its levels by name. A mod without one has none.
function readConfig(modDir) {
    let file = path.combine(modDir, CONFIG_FILE);
    let config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    config.levels = config.levels || {};
    return config;
}

function _writeConfig(modDir, config) {
    fs.writeFileSync(path.combine(modDir, CONFIG_FILE), JSON.stringify(config, null, '\t') + '\n');
}

// Writes the mod's levels.lua, which vmb owns: it adds each level to the game through the Custom Missions mod, with
// the level's level.lua, and returns the levels by name
function _writeLevelsScript(modDir, modName, levelNames, done) {
    let file = path.combine(modDir, _levelsScript(modName) + '.lua');
    let lines = [
        `-- GENERATED BY VMB FROM config.json. DO NOT EDIT.`,
        `local mod = get_mod("${modName}")`,
        '',
        'if not mod.levels then',
        `\tmod:error("\`${_readableName(modDir, modName)}\` mod must be lower than Custom Missions Support in your launcher's load order.")`,
        '\treturn {}',
        'end',
        '',
        'return {',
        ...levelNames.map(levelName =>
            `\t${levelName} = mod.levels:add("${levelName}", mod:dofile("${_levelDir(modName, levelName)}/level")),`),
        '}',
        ''
    ];
    let text = lines.join('\n');

    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
        _makeDir(path.dirname(file));
        fs.writeFileSync(file, text);
        done.push(`Wrote "${file}"`);
    }
}

function _levelsScript(modName) {
    return `scripts/mods/${modName}/levels`;
}

function _levelDir(modName, levelName) {
    return `levels/${modName}/${levelName}`;
}

function _levelResource(modName, levelName) {
    return `levels/${modName}/${levelName}/world`;
}

function _levelFile(modDir, modName, levelName) {
    return path.combine(modDir, _levelResource(modName, levelName) + '.level');
}

// Links the Content's levels/<modName> to the mod's, and wwise/<modName> too if the mod has one: the game only loads
// sound banks from wwise, so editor test runs need the mod's own banks there
function _linkLevels(contentDir, modDir, modName, done) {
    _linkFolder(contentDir, modDir, `levels/${modName}`, done);

    if (fs.existsSync(path.combine(modDir, `wwise/${modName}`))) {
        _linkFolder(contentDir, modDir, `wwise/${modName}`, done);
    }
}

// Makes the Content's compiler pick up changes in the mod's linked folders. The compiler only recompiles what its
// directory watcher reports, and the watcher doesn't see changes inside a junction, but it does see a junction being
// made. So each junction to the mod is made again, and the compiler checks the folder on its next compile.
// With onlyLinked, folders the Content doesn't link to yet are left alone. Returns what was done, line by line.
function refreshLinks(contentDir, modDir, modName, onlyLinked) {
    let done = [];

    for (let folder of _linkableFolders(modName)) {
        let modFolder = path.combine(modDir, folder);
        let link = path.combine(contentDir, folder);

        if (!fs.existsSync(modFolder) || (onlyLinked && _linkTarget(link) === null)) {
            continue;
        }

        if (_linkTarget(link) !== null) {
            if (path.fix(_linkTarget(link)).toLowerCase() !== modFolder.toLowerCase()) {
                throw new Error(`"${link}" already exists and doesn't link to "${modFolder}"`);
            }

            fs.rmdirSync(link);
        }

        fs.symlinkSync(modFolder, link, 'junction');
        done.push(`Linked "${link}" to "${modFolder}" again`);
    }

    return done;
}

// The mod's folders that the Content can link to
function _linkableFolders(modName) {
    return [`levels/${modName}`, `wwise/${modName}`];
}

// Links the Content's folder to the mod's folder of the same name, unless it is linked there already
function _linkFolder(contentDir, modDir, folder, done) {
    let modFolder = path.combine(modDir, folder);
    let link = path.combine(contentDir, folder);

    if (_linkTarget(link) === null) {
        fs.symlinkSync(modFolder, link, 'junction');
        done.push(`Linked "${link}" to "${modFolder}"`);
    }
    else if (path.fix(_linkTarget(link)).toLowerCase() !== modFolder.toLowerCase()) {
        throw new Error(`"${link}" already exists and doesn't link to "${modFolder}"`);
    }
}

// Registers the level with the Content's mod_tools DLC: its package, the package in the DLC's list, and its
// LevelSettings entry. Each is added only if it is missing.
function _registerLevel(contentDir, modName, levelName, done) {
    let levelResource = _levelResource(modName, levelName);
    let packageResource = `resource_packages/levels/${modName}/${levelName}`;

    // The level's package
    let packageFile = path.combine(contentDir, packageResource + '.package');
    if (!fs.existsSync(packageFile)) {
        _makeDir(path.dirname(packageFile));
        fs.writeFileSync(packageFile, _packageText(levelResource));
        done.push(`Made "${packageFile}"`);
    }

    // The package in the mod_tools DLC's list
    let modToolsPackage = path.combine(contentDir, MOD_TOOLS_PACKAGE);
    if (_addToList(modToolsPackage, 'package', packageResource)) {
        done.push(`Listed the package in "${modToolsPackage}"`);
    }

    // The terror events file the game loads at boot for the level: it adds the level's missions, as Custom Missions
    // does in the game, and returns the level's terror events as the game unpacks them
    let levelDir = _levelDir(modName, levelName);
    let terrorEventsResource = `scripts/settings/terror_events/terror_events_${levelName}`;
    let terrorEventsFile = path.combine(contentDir, terrorEventsResource + '.lua');
    if (!fs.existsSync(terrorEventsFile)) {
        _makeDir(path.dirname(terrorEventsFile));
        fs.writeFileSync(terrorEventsFile, [
            `-- Generated by vmb. Loads ${levelName}'s missions and terror events from the mod for editor test runs.`,
            '',
            `for name, mission in pairs(local_require("${levelDir}/missions")) do`,
            '\tmission.name = name',
            '\tMissions[name] = mission',
            'end',
            '',
            '-- The game expects { terror_events, weighted_random_terror_events }',
            `local events = local_require("${levelDir}/terror_events")`,
            '',
            'return { events.terror_events, events.weighted_random_terror_events }',
            ''
        ].join('\n'));
        done.push(`Made "${terrorEventsFile}"`);
    }

    // The Lua files the game loads at boot, before any level's package
    let bootFiles = [terrorEventsResource, ...LEVEL_DATA_FILES.map(name => `${levelDir}/${name}`)];
    if (bootFiles.map(file => _addToList(modToolsPackage, 'lua', file)).some(added => added)) {
        done.push(`Listed the level's Lua files in "${modToolsPackage}"`);
    }

    // The LevelSettings entry
    let levelSettingsFile = path.combine(contentDir, MOD_TOOLS_LEVEL_SETTINGS);
    let levelSettings = fs.readFileSync(levelSettingsFile, 'utf8');
    if (!_definesLevelKey(levelSettings, levelName)) {
        let newline = levelSettings.includes('\r\n') ? '\r\n' : '\n';
        fs.appendFileSync(levelSettingsFile, _levelSettingsText(levelName, levelResource, packageResource).join(newline));
        done.push(`Added LevelSettings.${levelName} to "${levelSettingsFile}"`);
    }
}

// Stops if a level of the game already uses the name, or the editor's entry for it is for another level
function _checkLevelKeyFree(contentDir, levelKey, levelResource) {

    for (let file of _luaFilesIn(path.combine(contentDir, 'scripts'))) {
        let text = fs.readFileSync(file, 'utf8');

        if (!_definesLevelKey(text, levelKey)) {
            continue;
        }

        let isOurs = file.endsWith(MOD_TOOLS_LEVEL_SETTINGS) && text.includes(`level_name = "${levelResource}"`);
        if (!isOurs) {
            throw new Error(`The game already has a level named "${levelKey}" (${file}). Choose another name.`);
        }
    }
}

function _definesLevelKey(text, levelKey) {
    return new RegExp(`LevelSettings\\.${levelKey}\\s*=|LevelSettings\\[\\s*"${levelKey}"\\s*\\]\\s*=`).test(text);
}

// The folder a junction or link points to, or null if there's nothing at link
function _linkTarget(link) {
    let stats;

    try {
        stats = fs.lstatSync(link);
    }
    catch (error) {
        return null;
    }

    if (!stats.isSymbolicLink()) {
        throw new Error(`"${link}" already exists and is a folder, not a link`);
    }

    return fs.readlinkSync(link);
}

// Adds an entry to one of a .package file's lists, such as package = [ ... ], unless the list has it. A list the file
// doesn't have is added at its end. Returns whether the entry was added.
function _addToList(packageFile, listName, entry) {
    let text = fs.readFileSync(packageFile, 'utf8');
    let newline = _newlineOf(text);
    let match = new RegExp(`(^|\\n)${listName}\\s*=\\s*\\[[^\\]]*`).exec(text);

    if (match && match[0].includes(`"${entry}"`)) {
        return false;
    }

    if (!match) {
        let before = text.replace(/\s*$/, '');
        let gap = before ? newline + newline : '';
        fs.writeFileSync(packageFile, `${before}${gap}${listName} = [${newline}\t"${entry}"${newline}]${newline}`);
        return true;
    }

    let end = match.index + match[0].length;
    let before = text.slice(0, end).replace(/\s*$/, '');

    fs.writeFileSync(packageFile, `${before}${newline}\t"${entry}"${newline}${text.slice(end)}`);
    return true;
}

// Removes an entry's first line from a .package file. Returns whether it was there.
function _removeFromList(packageFile, entry) {
    let text = fs.readFileSync(packageFile, 'utf8');
    let escaped = entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let line = new RegExp(`^[ \\t]*"${escaped}"[ \\t]*,?[ \\t]*\\r?\\n`, 'm');

    if (!line.test(text)) {
        return false;
    }

    fs.writeFileSync(packageFile, text.replace(line, ''));
    return true;
}

function _newlineOf(text) {
    return text.includes('\r\n') ? '\r\n' : '\n';
}

function _luaFilesIn(dir) {
    let files = [];

    // Names only, each looked up: the packaged vmb.exe ignores readdirSync's withFileTypes
    for (let name of fs.readdirSync(dir)) {
        let file = path.combine(dir, name);

        if (fs.statSync(file).isDirectory()) {
            files.push(..._luaFilesIn(file));
        }
        else if (name.endsWith('.lua')) {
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

module.exports = { addLevel, removeLevel, syncLevels, refreshLinks, readConfig };
