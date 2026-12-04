const fs = require('fs');

const path = require('../lib/path');

// Adds a level to a mod and sets the Modding Tools Content's level editor up to work on it (vmb add level), or sets
// the Content up again for the levels a mod has (vmb sync). A mod's levels are listed in its config.json.
//
// The level's files stay in the mod, in levels/<mod_name>/<level_name>, and the Content gets a junction,
// levels/<mod_name>, to the mod's levels/<mod_name> folder, so the editor opens and saves the mod's own files.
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
	Replays = [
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
replays = [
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
        `-- Added by vmb add level`,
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
        `\t-- Its terror events are scripts/settings/terror_events/terror_events_${levelKey}.lua`,
        `\tno_terror_events = false,`,
        `}`,
        '',
        `-- The level's own settings, from its level_settings.lua in the mod`,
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

    return done;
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
            `-- ${title}: its definition for the Custom Missions mod's mod.levels:add, which the mod's levels.lua calls`,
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
            `-- ${title}'s LevelSettings fields besides the ones Custom Missions fills in, such as locations. Editor test runs`,
            `-- add them to the Content's LevelSettings.${levelName} too.`,
            'return {',
            '}'
        ],
        missions: [
            `-- ${title}'s missions, by name, as the game's scripts/settings/missions.lua has its own`,
            'return {',
            '}'
        ],
        terror_events: [
            `-- ${title}'s terror events, and its random chunks of them, as a game level's terror_events_<level>.lua has them`,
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
                '-- The mod\'s levels, which levels.lua adds to the game through the Custom Missions mod, by name',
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

// Writes levels.lua again and sets the Content up again for every level in the mod's config.json. Only adds what is
// missing in the Content, and changes none of the mod's own files. Returns the levels' names and what was done, line
// by line.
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

    for (let levelName of levelNames) {
        _registerLevel(contentDir, modName, levelName, done);
    }

    return { levelNames, done };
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
        `-- Made by vmb from config.json, and made again by vmb add level and vmb sync, so changes here are lost. Each level's`,
        `-- definition is the level.lua in its folder.`,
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

// Links the Content's levels/<modName> to the mod's levels/<modName>, unless it is linked there already
function _linkLevels(contentDir, modDir, modName, done) {
    let modLevelsDir = path.combine(modDir, 'levels', modName);
    let link = path.combine(contentDir, 'levels', modName);

    if (_linkTarget(link) === null) {
        fs.symlinkSync(modLevelsDir, link, 'junction');
        done.push(`Linked "${link}" to "${modLevelsDir}"`);
    }
    else if (path.fix(_linkTarget(link)).toLowerCase() !== modLevelsDir.toLowerCase()) {
        throw new Error(`"${link}" already exists and doesn't link to "${modLevelsDir}"`);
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
            `-- ${levelName}'s terror events for editor test runs, from the mod's level folder, which the Content links to.`,
            '-- Its missions are added here too, as Custom Missions does in the game. Made by vmb.',
            '',
            `for name, mission in pairs(local_require("${levelDir}/missions")) do`,
            '\tmission.name = name',
            '\tMissions[name] = mission',
            'end',
            '',
            '-- The game unpacks what this file returns into the terror events and the random chunks',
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

// Adds an entry to one of a .package file's lists, such as package = [ ... ], unless the file has it. A list the file
// doesn't have is added at its end. Returns whether the entry was added.
function _addToList(packageFile, listName, entry) {
    let text = fs.readFileSync(packageFile, 'utf8');

    if (text.includes(`"${entry}"`)) {
        return false;
    }

    let newline = _newlineOf(text);
    let match = new RegExp(`(^|\\n)${listName}\\s*=\\s*\\[[^\\]]*`).exec(text);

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

module.exports = { addLevel, syncLevels, readConfig };
