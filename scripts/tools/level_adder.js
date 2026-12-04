const fs = require('fs');

const path = require('../lib/path');

// Adds a level to a mod and sets the Modding Tools Content's level editor up to work on it (vmb add level), or sets
// the Content up again for the levels a mod has (vmb sync).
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
        `\tno_terror_events = true,`,
        `}`,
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

    _linkLevels(contentDir, modDir, modName, done);
    _registerLevel(contentDir, modName, levelName, done);
    _addToMod(modDir, modName, levelName, done);

    return done;
}

// Sets the level up in the mod, so the game has it: the level in the mod's package, the mod.levels:add call that adds
// it to the game through the Custom Missions mod, and the texts of its name and description. Each is added only if
// the mod doesn't have it, and a file the mod doesn't have is left out with a note.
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

    // The mod's script: mod.levels:add, after a check that Custom Missions gives the mod mod.levels
    let scriptFile = path.combine(modDir, `scripts/mods/${modName}/${modName}.lua`);
    if (!fs.existsSync(scriptFile)) {
        done.push(`Left out mod.levels:add: there is no "${scriptFile}"`);
    }
    else {
        let text = fs.readFileSync(scriptFile, 'utf8');

        if (!text.includes(`mod.levels:add("${levelName}"`)) {
            let lines = [];

            if (!text.includes('mod.levels')) {
                lines.push(
                    '-- The levels are added to the game through the Custom Missions mod, which gives every mod mod.levels.',
                    'if not mod.levels then',
                    `\tmod:error("${_readableName(modDir, modName)} needs the Custom Missions mod, loaded before it.")`,
                    '\treturn',
                    'end',
                    ''
                );
            }

            lines.push(
                `mod.levels:add("${levelName}", {`,
                `\tdisplay_name = "${displayName}",`,
                `\tdescription_text = "${descriptionText}",`,
                `\tlevel_name = "${levelResource}",`,
                '})'
            );

            let newline = _newlineOf(text);
            fs.writeFileSync(scriptFile, text.replace(/\s*$/, '') + newline + newline + lines.join(newline) + newline);
            done.push(`Added mod.levels:add("${levelName}") to "${scriptFile}"`);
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

// Sets the Content up again for every level of the mod in modDir: the folders of its levels/<modName> with a
// world.level. Only adds what is missing, and never changes the mod's files. Returns the levels' names and what was
// done, line by line.
function syncLevels(contentDir, modDir, modName) {
    let done = [];
    let levelNames = levelsOf(modDir, modName);

    for (let levelName of levelNames) {
        _checkLevelKeyFree(contentDir, levelName, _levelResource(modName, levelName));
    }

    if (levelNames.length > 0) {
        _linkLevels(contentDir, modDir, modName, done);
    }

    for (let levelName of levelNames) {
        _registerLevel(contentDir, modName, levelName, done);
    }

    return { levelNames, done };
}

// The names of the mod's levels: the folders of its levels/<modName> that have a world.level
function levelsOf(modDir, modName) {
    let levelsDir = path.combine(modDir, 'levels', modName);

    if (!fs.existsSync(levelsDir)) {
        return [];
    }

    return fs.readdirSync(levelsDir).filter(name => fs.existsSync(_levelFile(modDir, modName, name)));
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

module.exports = { addLevel, syncLevels, levelsOf };
